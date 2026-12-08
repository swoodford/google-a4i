import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  approveAndDispatchPathwayOnStore,
  computeLiveClarificationChat,
  computeLiveManualWhatIf,
  computeLiveRegionalFixes,
  computeLiveRouting,
  getHealthSnapshot,
  getLiveProvidersForState,
  getObservatorySnapshot,
  mutateMsProviderCapacity,
  parseRawMsIntakeText,
  processForm1037Submission,
  installLiveBaseline,
  tryForwardToUpstreamAdk,
} from './server/msPipelineStore.ts';
import { ensureLiveData, getLiveDataset, getLiveStatus } from './server/liveData.ts';
import {
  adkAgentHost,
  adkCaregiverNote,
  adkClarifyChat,
  adkRoutingInsight,
  isAdkAgentConfigured,
} from './server/adkAgent.ts';
import type {
  CanonicalIntakeCase,
  ChatClarifyRequest,
  ManualWhatIfRequest,
  MsdhForm1037SubmissionPayload,
  PathwayRoute,
  ProviderCapacityMutationRequest,
  RegionalFixConfig,
  StateCode,
} from './src/types/domain.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  // Load the real BigQuery tables in the background; the app serves mock data until they arrive.
  ensureLiveData().then(() => {
    if (installLiveBaseline()) console.log('[live-data] store switched to BigQuery providers');
  });

  // 0. Live dataset bootstrap for the browser (real ACS tracts + provenance); mock when not loaded.
  app.get('/api/dataset/:stateCode', async (req, res) => {
    const stateCode = (req.params.stateCode?.toUpperCase() || 'MS') as StateCode;
    await ensureLiveData();
    const ds = getLiveDataset();
    if (ds && ds.state === stateCode) {
      res.json({ source: 'bigquery', state_code: stateCode, loaded_at: ds.loadedAt, tracts: ds.tracts, status: getLiveStatus() });
      return;
    }
    res.json({ source: 'mock', state_code: stateCode, tracts: [], status: getLiveStatus() });
  });

  // 1. Health & Pipeline Configuration Check
  app.get('/api/health', async (_req, res) => {
    const upstream = await tryForwardToUpstreamAdk<Record<string, unknown>>(
      '/api/health',
      'GET'
    );
    if (upstream) {
      res.json({ ...getHealthSnapshot(), upstream_adk: upstream });
      return;
    }
    res.json({ ...getHealthSnapshot(), adk_agent: { configured: isAdkAgentConfigured(), host: adkAgentHost() } });
  });

  // 2. Live Mississippi Provider Directory & Waitlist State
  app.get('/api/providers/:stateCode', (req, res) => {
    const stateCode = (req.params.stateCode?.toUpperCase() || 'MS') as StateCode;
    res.json({
      state_code: stateCode,
      providers: getLiveProvidersForState(stateCode),
    });
  });

  // 3. Live Provider Capacity & Surge Stress-Test Mutation
  app.post('/api/providers/mutate-capacity', (req, res) => {
    try {
      const mutation = req.body as ProviderCapacityMutationRequest;
      const result = mutateMsProviderCapacity(mutation);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid capacity mutation payload.',
      });
    }
  });

  // 4. Official MSDH Form 1037 Submission Endpoint
  app.post('/api/intake/submit-msdh-1037', async (req, res) => {
    try {
      const payload = req.body as MsdhForm1037SubmissionPayload;
      const upstream = await tryForwardToUpstreamAdk(
        '/api/intake/submit-msdh-1037',
        'POST',
        payload
      );
      if (upstream) {
        res.json(upstream);
        return;
      }
      const receipt = processForm1037Submission(payload);
      res.json(receipt);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'MSDH Form 1037 submission validation failed.',
      });
    }
  });

  // 5. Inbound Paper Fax / Packet Text Extraction
  app.post('/api/intake/parse', async (req, res) => {
    try {
      const payload = req.body as {
        raw_text: string;
        state_code: StateCode;
        coordinator_hub_id: string;
      };
      const upstream = await tryForwardToUpstreamAdk(
        '/api/intake/parse',
        'POST',
        payload
      );
      if (upstream) {
        res.json(upstream);
        return;
      }
      const parsed = parseRawMsIntakeText(payload);
      res.json(parsed);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to parse intake packet.',
      });
    }
  });

  // 6. Dynamic Multi-Hop ReferralGraph Pathway Recommendation
  app.post('/api/routing/recommend', async (req, res) => {
    try {
      const body = req.body as { intake_case?: CanonicalIntakeCase } | CanonicalIntakeCase;
      const intakeCase =
        'intake_case' in body && body.intake_case
          ? body.intake_case
          : (body as CanonicalIntakeCase);

      const upstream = await tryForwardToUpstreamAdk(
        '/api/routing/recommend',
        'POST',
        { intake_case: intakeCase }
      );
      if (upstream) {
        res.json(upstream);
        return;
      }

      const recommendation = computeLiveRouting(intakeCase);
      res.json(recommendation);
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to compute ReferralGraph pathways.',
      });
    }
  });

  // 7. Approve & Dispatch Pathway (Reserves Live Provider Slots + Advances Watchlist)
  app.post('/api/dispatch/approve-pathway', async (req, res) => {
    try {
      const { intake_case, pathway } = req.body as {
        intake_case: CanonicalIntakeCase;
        pathway: PathwayRoute;
      };
      if (!intake_case || !pathway) {
        res.status(400).json({ error: 'intake_case and pathway are required.' });
        return;
      }
      const upstream = await tryForwardToUpstreamAdk(
        '/api/dispatch/approve-pathway',
        'POST',
        { intake_case, pathway }
      );
      if (upstream) {
        res.json(upstream);
        return;
      }
      const dispatchResult = approveAndDispatchPathwayOnStore(
        intake_case,
        pathway
      );
      res.json(dispatchResult);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to dispatch pathway.',
      });
    }
  });

  // 8. What-If Simulation Studio (Case Override & Regional Bottleneck Fixes)
  app.post('/api/simulate/what-if', async (req, res) => {
    try {
      const upstream = await tryForwardToUpstreamAdk(
        '/api/simulate/what-if',
        'POST',
        req.body
      );
      if (upstream) {
        res.json(upstream);
        return;
      }

      if (req.body?.mode === 'REGIONAL_FIX') {
        const result = computeLiveRegionalFixes(
          req.body as {
            state_code: StateCode;
            coordinator_hub_id: string;
            fixes: RegionalFixConfig;
          }
        );
        res.json(result);
        return;
      }

      const result = computeLiveManualWhatIf(req.body as ManualWhatIfRequest);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Simulation failed.',
      });
    }
  });

  // 8b. ADK agent cross-check for the active case (slow: Gemini + graph tools); the UI loads it in the background.
  app.post('/api/routing/agent-insight', async (req, res) => {
    const intake = (req.body as { intake_case?: CanonicalIntakeCase })?.intake_case;
    if (!intake) {
      res.status(400).json({ error: 'intake_case is required.' });
      return;
    }
    if (!isAdkAgentConfigured()) {
      res.json({ status: 'unavailable', source: 'adk' });
      return;
    }
    const insight = await adkRoutingInsight(intake);
    res.json(
      insight
        ? { status: 'ready', source: 'adk', hub_warning: insight.hub_warning, route_summary: insight.route_summary, tool_calls: insight.tool_calls }
        : { status: 'unavailable', source: 'adk' }
    );
  });

  // 8c. Agent-written bilingual caregiver note for the approved route.
  app.post('/api/routing/agent-caregiver-note', async (req, res) => {
    const { intake_case, pathway, due_date } = (req.body ?? {}) as {
      intake_case?: CanonicalIntakeCase;
      pathway?: PathwayRoute;
      due_date?: string;
    };
    if (!intake_case || !pathway) {
      res.status(400).json({ error: 'intake_case and pathway are required.' });
      return;
    }
    const note = isAdkAgentConfigured() ? await adkCaregiverNote(intake_case, pathway, due_date ?? '') : null;
    res.json(note ? { status: 'ready', source: 'adk', note } : { status: 'unavailable', source: 'adk' });
  });

  // 9. Case Observatory & Post-Output Equity Audit Dataset
  app.get('/api/observatory/:stateCode', async (req, res) => {
    const stateCode = (req.params.stateCode?.toUpperCase() || 'MS') as StateCode;
    const upstream = await tryForwardToUpstreamAdk(
      `/api/observatory/${encodeURIComponent(stateCode)}`,
      'GET'
    );
    if (upstream) {
      res.json(upstream);
      return;
    }
    res.json(getObservatorySnapshot(stateCode));
  });

  // 10. Coordinator Clarification Co-Pilot
  app.post('/api/chat/clarify', async (req, res) => {
    try {
      const payload = req.body as ChatClarifyRequest;
      const upstream = await tryForwardToUpstreamAdk(
        '/api/chat/clarify',
        'POST',
        payload
      );
      if (upstream) {
        res.json(upstream);
        return;
      }
      if (isAdkAgentConfigured()) {
        const viaAgent = await adkClarifyChat(payload);
        if (viaAgent) {
          res.json(viaAgent);
          return;
        }
        const fallback = computeLiveClarificationChat(payload);
        res.json({
          ...fallback,
          reply_markdown: `${fallback.reply_markdown}\n\n_The ADK agent did not respond in time, so this answer came from the built-in engine._`,
          source: 'engine',
        });
        return;
      }
      res.json({ ...computeLiveClarificationChat(payload), source: 'engine' });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Clarification failed.',
      });
    }
  });

  // Mount Vite Dev Middleware in development or Static dist/ in production
  const distDir = path.resolve(__dirname, 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' &&
      fs.existsSync(path.join(distDir, 'index.html')));

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `First Milestones Mississippi Part C Command Center listening on http://0.0.0.0:${PORT}`
    );
  });
}

startServer();
