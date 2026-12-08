// Adapter between the Command Center's REST contract and the deployed ADK agent (Cloud Run `api_server`).
// The agent (`copilot` app) uses Gemini plus the ReferralGraph tools; this module turns its events into the
// app's response shapes. Every function returns null on failure so callers can fall back to the built-in engine.
import type {
  AgentToolCallBadge,
  CanonicalIntakeCase,
  CaregiverBilingualNote,
  ChatClarifyRequest,
  ChatClarifyResponse,
  PathwayRoute,
} from '../src/types/domain.ts';

const APP = (process.env.ADK_AGENT_APP || 'copilot').trim();
const USER = 'command-center';

const baseUrl = () => (process.env.ADK_AGENT_URL || '').trim().replace(/\/+$/, '');
export const isAdkAgentConfigured = (): boolean => baseUrl() !== '';
export function adkAgentHost(): string | null {
  try {
    return baseUrl() ? new URL(baseUrl()).host : null;
  } catch {
    return null;
  }
}

interface ToolCall {
  name: string;
  args: Record<string, unknown>;
  response?: Record<string, unknown>;
}
interface AgentRun {
  text: string;
  calls: ToolCall[];
}

async function post(path: string, body: unknown, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(`${baseUrl()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(`ADK agent ${path} -> HTTP ${res.status}`);
  return res.json();
}

/** One conversation turn against the agent in a fresh session (stateless from the app's point of view). */
export async function runAgent(message: string, timeoutMs = 75_000): Promise<AgentRun | null> {
  if (!isAdkAgentConfigured()) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const session = `cc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await post(`/apps/${APP}/users/${USER}/sessions/${session}`, {}, ctrl.signal);
    const events = (await post(
      '/run',
      { appName: APP, userId: USER, sessionId: session, newMessage: { role: 'user', parts: [{ text: message }] } },
      ctrl.signal
    )) as Array<{ content?: { parts?: Array<Record<string, any>> } }>;
    const calls: ToolCall[] = [];
    let text = '';
    for (const ev of Array.isArray(events) ? events : []) {
      for (const part of ev.content?.parts ?? []) {
        if (part.functionCall) {
          calls.push({ name: part.functionCall.name, args: part.functionCall.args ?? {} });
        } else if (part.functionResponse) {
          const c = [...calls].reverse().find((x) => x.name === part.functionResponse.name && !x.response);
          if (c) c.response = part.functionResponse.response;
        } else if (typeof part.text === 'string' && part.text.trim()) {
          text = part.text;
        }
      }
    }
    return text ? { text, calls } : null;
  } catch (err) {
    console.warn('[adk-agent] call failed:', err instanceof Error ? err.message : err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// --- tool-call badges ------------------------------------------------------------------------------

const GQL_PREVIEW = `GRAPH a4i_early_intervention.ReferralGraph
MATCH (clinic:CareNode {node_role: 'Screening_Pediatric_Clinic'})
      -[e1:ReferralHandoff]->(coord:CareNode {node_role: 'Part_C_Intake_Coordinator'})
      -[rest:ReferralHandoff]->{1,3}(dest:CareNode)
WHERE <case_chain_id correlated across every hop>
LET chain_wait = e1.handoff_wait_days + SUM(rest.handoff_wait_days)
FILTER chain_wait > 45
RETURN coord.provider_id, COUNT(DISTINCT e1.case_chain_id) AS breached`;
const SPATIAL_PREVIEW = `SELECT provider_id, ST_DISTANCE(ST_CENTROID(tract_geom), provider_geom)/1000 AS distance_km
FROM pediatric_and_ei_provider_directory
WHERE node_role = 'Multidisciplinary_Eval_Hub' AND accepts_medicaid AND bilingual_services_listed
ORDER BY distance_km LIMIT 5`;

const GQL_TOOLS = new Set(['analyze_state', 'find_breached_chains', 'get_chain_hops', 'find_bounce_hubs', 'equity_audit']);

function summarize(c: ToolCall): string {
  const r = c.response as Record<string, any> | undefined;
  if (c.name === 'analyze_state' && r) {
    const hub = r.bounce_hub?.synthetic_organization_name ?? 'n/a';
    return `analyze_state: observed ${r.observed_total_days}d vs recommended ${r.recommended_total_days}d; top bounce hub ${hub} (${r.bounce_hub?.breached_episodes ?? '?'} breached chains); tract ${r.tract_used}.`;
  }
  const args = Object.entries(c.args)
    .map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join(', ');
  return `${c.name}(${args})`;
}

export function toBadges(calls: ToolCall[]): AgentToolCallBadge[] {
  return calls.map((c): AgentToolCallBadge => {
    const gql = GQL_TOOLS.has(c.name);
    const spatial = c.name === 'recommend_pathway';
    return {
      tool_name: gql ? 'ISO GQL ReferralGraph -{2,4}->' : spatial ? 'Spatial ST_DISTANCE' : 'BigQuery MCP Server',
      summary: summarize(c),
      gql_or_sql_preview: gql ? GQL_PREVIEW : spatial ? SPATIAL_PREVIEW : `${c.name}(${JSON.stringify(c.args)})`,
    };
  });
}

// --- prompts ---------------------------------------------------------------------------------------

function caseLine(c: CanonicalIntakeCase): string {
  return `Active case: ${c.child_age_months}-month-old, home language ${c.primary_home_language}, Medicaid ${c.medicaid_required ? 'required' : 'not required'}, census tract ${c.child_home_tract_geoid}, concern "${c.concern_domain}", intake coordinator ${c.coordinator_hub_id}, referral arrived by ${c.inbound_channel}, state ${c.state_code}.`;
}

function toolArgsHint(c: CanonicalIntakeCase): string {
  return `When you call analyze_state use state_code="${c.state_code}", tract_geoid="${c.child_home_tract_geoid}", needs_medicaid=${c.medicaid_required}, needs_bilingual=${c.primary_home_language !== 'English'}.`;
}

function pathLine(p: PathwayRoute): string {
  return `${p.title}: ${p.nodes.map((n) => n.synthetic_organization_name.replace(' [Synthetic]', '')).join(' -> ')} (${p.total_expected_days} days, ${p.days_vs_45_limit <= 0 ? 'inside' : 'over'} the 45-day limit)`;
}

// --- co-pilot chat ---------------------------------------------------------------------------------

export async function adkClarifyChat(req: ChatClarifyRequest): Promise<ChatClarifyResponse | null> {
  const recs = req.routing_summary?.recommended_paths?.slice(0, 3).map(pathLine).join('\n- ');
  const prompt = [
    caseLine(req.active_case),
    toolArgsHint(req.active_case),
    recs ? `Routes currently on screen:\n- ${recs}` : '',
    req.routing_summary?.counterfactual_status_quo ? `Status-quo route: ${pathLine(req.routing_summary.counterfactual_status_quo)}` : '',
    req.what_if_summary ? `What-if on screen: manual route ${pathLine(req.what_if_summary.manual_pathway)}; delta vs recommended ${req.what_if_summary.days_delta_vs_recommended} days.` : '',
    req.inspected_historical_chain_id ? `Coordinator is inspecting historical chain ${req.inspected_historical_chain_id}.` : '',
    `Coordinator question: ${req.message}`,
  ]
    .filter(Boolean)
    .join('\n');
  const run = await runAgent(prompt);
  if (!run) return null;
  return { reply_markdown: run.text, tool_calls_executed: toBadges(run.calls), source: 'adk' };
}

// --- routing insight (bounce-hub warning + cross-check) --------------------------------------------

export interface RoutingInsight {
  hub_warning: string;
  route_summary: string;
  tool_calls: AgentToolCallBadge[];
}

function parseJson<T>(text: string): T | null {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(text.slice(a, b + 1)) as T;
  } catch {
    return null;
  }
}

const insightCache = new Map<string, { at: number; value: RoutingInsight }>();
const inflight = new Map<string, Promise<RoutingInsight | null>>();
const TTL_MS = 15 * 60_000;

export function insightKey(c: CanonicalIntakeCase): string {
  return [c.state_code, c.child_home_tract_geoid, c.primary_home_language, c.medicaid_required, c.coordinator_hub_id].join('|');
}

export function adkRoutingInsight(c: CanonicalIntakeCase): Promise<RoutingInsight | null> {
  const key = insightKey(c);
  const hit = insightCache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return Promise.resolve(hit.value);
  const running = inflight.get(key);
  if (running) return running;
  const p = (async () => {
    const prompt = [
      caseLine(c),
      toolArgsHint(c),
      'Call analyze_state once. Then reply ONLY with a JSON object (no code fences) with exactly these string keys:',
      '"hub_warning": 1-2 sentences naming the top bounce hub from the tool result, its own internal wait, how many chains breached through it, and why a flat waitlist sort misses it.',
      '"route_summary": 1-2 sentences comparing the observed breached path total (days) with the recommended path total (days) and naming the recommended evaluation hub, using only tool numbers.',
    ].join('\n');
    const run = await runAgent(prompt);
    const parsed = run ? parseJson<{ hub_warning?: string; route_summary?: string }>(run.text) : null;
    if (!run || !parsed?.hub_warning || !parsed.route_summary) return null;
    const value: RoutingInsight = { hub_warning: parsed.hub_warning, route_summary: parsed.route_summary, tool_calls: toBadges(run.calls) };
    insightCache.set(key, { at: Date.now(), value });
    return value;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

// --- bilingual caregiver note for the approved route -----------------------------------------------

export async function adkCaregiverNote(c: CanonicalIntakeCase, path: PathwayRoute, dueDate: string): Promise<CaregiverBilingualNote | null> {
  const prompt = [
    caseLine(c),
    `Approved route: ${pathLine(path)}. Federal 45-day deadline: ${dueDate}.${path.transport_action_required ? ' The family needs transport help (Medicaid NEMT or a mobile/tele-evaluation).' : ''}`,
    'Do NOT call any tools. Write a plain-language note for the child\'s caregiver (about 6th-grade reading level, no jargon, no diagnosis, no blame), in English and in Spanish, using only the facts above.',
    'Reply ONLY with a JSON object (no code fences) with exactly these keys: "english_title" (string), "english_steps" (array of 3 short strings), "english_reassurance" (string), "spanish_title" (string), "spanish_steps" (array of 3 short strings), "spanish_reassurance" (string).',
  ].join('\n');
  const run = await runAgent(prompt, 45_000);
  const n = run ? parseJson<Partial<CaregiverBilingualNote>>(run.text) : null;
  const okSteps = (s: unknown): s is string[] => Array.isArray(s) && s.length > 0 && s.every((x) => typeof x === 'string');
  if (!n || !n.english_title || !n.spanish_title || !okSteps(n.english_steps) || !okSteps(n.spanish_steps) || !n.english_reassurance || !n.spanish_reassurance) {
    return null;
  }
  return n as CaregiverBilingualNote;
}
