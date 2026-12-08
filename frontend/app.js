const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

// Backend: with API_URL unset, uses mock-brief.json. With API_URL set, talks to an
// ADK `api_server` (Cloud Run): create a session, POST /run, parse the final text as brief JSON.
const cfg = window.APP_CONFIG || {};
let session = null;

async function adk(path, body) {
  const r = await fetch(cfg.API_URL.replace(/\/$/, "") + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  if (!r.ok) throw new Error(`Agent request failed (${r.status}) on ${path}`);
  return r.json();
}

function parseBrief(text) {
  const t = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try { return JSON.parse(t); } catch { throw new Error("Agent did not return brief JSON. Raw reply: " + text.slice(0, 300)); }
}

const TOOL_LABELS = {
  analyze_state: "Querying the BigQuery property graph (multi-hop ISO GQL) and checking the 45-day clock",
  find_breached_chains: "Tracing breached referral chains across 2–4 hops",
  get_chain_hops: "Reading hop-by-hop detail for the worst chain",
  find_bounce_hubs: "Ranking bounce hubs by breached cases",
  recommend_pathway: "Finding eligible evaluation hubs (Medicaid, bilingual, distance)",
  equity_audit: "Auditing breach rates by neighborhood",
};

// Reads ADK's /run_sse stream and reports each event as a step.
async function runStreaming(body, onStep) {
  const r = await fetch(cfg.API_URL.replace(/\/$/, "") + "/run_sse", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, streaming: false }) });
  if (!r.ok || !r.body) throw new Error(`Agent request failed (${r.status})`);
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = "", lastText = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let k;
    while ((k = buf.indexOf("\n\n")) >= 0) {
      const chunk = buf.slice(0, k); buf = buf.slice(k + 2);
      const line = chunk.split("\n").find(l => l.startsWith("data:"));
      if (!line) continue;
      let ev; try { ev = JSON.parse(line.slice(5)); } catch { continue; }
      if (ev.error || ev.errorMessage) throw new Error(ev.errorMessage || ev.error);
      for (const p of (ev.content && ev.content.parts) || []) {
        if (p.functionCall) onStep(TOOL_LABELS[p.functionCall.name] || `Calling tool ${p.functionCall.name}`);
        else if (p.functionResponse) onStep(null, "tool");
        else if (p.text) {
          lastText = p.text;
          onStep(ev.author === "formatter" ? "Assembling the structured brief" : "Writing findings and caregiver note");
        }
      }
    }
  }
  if (!lastText) throw new Error("Agent returned no text.");
  return parseBrief(lastText);
}

async function fetchBrief(query, onStep = () => {}) {
  if (!cfg.API_URL) {
    $("#src").textContent = "mock";
    onStep("Loading mock brief");
    const r = await fetch("mock-brief.json");
    if (!r.ok) throw new Error("Request failed: " + r.status);
    return r.json();
  }
  $("#src").textContent = "live";
  const app = cfg.APP_NAME || "first_milestones", user = "web";
  if (!session) {
    onStep("Starting a session with the agent");
    session = "s-" + Math.random().toString(36).slice(2, 10);
    await adk(`/apps/${app}/users/${user}/sessions/${session}`);
  }
  onStep("Agent received the referral");
  return runStreaming({ appName: app, userId: user, sessionId: session,
    newMessage: { role: "user", parts: [{ text: query }] } }, onStep);
}

function pathHtml(title, hops, ceiling) {
  const total = hops.reduce((n, h) => n + h.wait_days, 0), max = Math.max(total, ceiling);
  let run = 0;
  const segs = hops.map(h => {
    run += h.wait_days;
    return `<div class="seg ${run > ceiling ? "over" : ""}" style="width:${h.wait_days / max * 100}%">H${h.hop}: ${h.wait_days}d</div>`;
  }).join("");
  const steps = hops.map(h => `<li>${esc(h.from)} → ${esc(h.to)}<span class="tag ${h.channel === "paper_fax" ? "fax" : ""}">${esc(h.channel)}</span> ${h.wait_days}d</li>`).join("");
  const ok = total <= ceiling;
  return `<section><h2>${title}</h2><div class="bar">${segs}</div>
    <div class="total ${ok ? "ok" : "bad"}">${total} / ${ceiling} days — ${ok ? "within" : "breaches"} the 45-day limit</div><ol>${steps}</ol></section>`;
}

const frac = r => (r > 1 ? r / 100 : r); // accept 0-1 or percent

function render(b) {
  const h = b.bounce_hub, C = window.Charts;
  const steps = (title, hops, ceiling) => { const t = hops.reduce((n, x) => n + x.wait_days, 0);
    return `<details><summary>${title} (${t} / ${ceiling} days)</summary><ol>${hops.map(x =>
      `<li>${esc(x.from)} → ${esc(x.to)}<span class="tag ${x.channel === "paper_fax" ? "fax" : ""}">${esc(x.channel)}</span> ${x.wait_days}d</li>`).join("")}</ol></details>`; };
  $("#out").className = "";
  $("#out").innerHTML = `<div style="display:grid;gap:16px">
    ${b.assumptions ? `<div class="assume">🔎 <b>Interpreted as:</b> ${esc(b.assumptions)}</div>` : ""}
    ${C.kpis(b)}
    <section><h2>Referral network: where the clock is lost</h2>${C.network(b)}
      <p class="mute">Edge width = days waited. Pulsing ring = top bounce hub. Shared nodes sit between the two routes.</p></section>
    <section><h2>Cumulative days vs. the 45-day limit</h2>${C.timeline(b)}
      ${steps("Observed hops", b.observed_path, b.ceiling_days)}${steps("Recommended hops", b.recommended_path, b.ceiling_days)}</section>
    <section><h2>Top bounce hub</h2><b>${esc(h.provider)}</b> — internal wait ${h.internal_wait_days}d, <b>${h.breached_cases}</b> breached cases.
      <p class="mute">${esc(h.why_flat_sort_missed_it)}</p></section>
    <section><h2>Equity audit: breach rate by tract</h2>${C.equity(b)}</section>
    <section class="note"><h2>Note for the caregiver</h2>${esc(b.caregiver_note)}</section></div>`;
}

$("#f").addEventListener("submit", async e => {
  e.preventDefault();
  const t0 = Date.now(), steps = []; // {label, done}
  const draw = () => {
    const secs = Math.round((Date.now() - t0) / 1000);
    $("#out").innerHTML = `<section><h2>Working… ${secs}s</h2><ul class="steps">${steps.map((st, i) =>
      `<li class="${st.done ? "done" : "now"}">${st.done ? "✓" : "◌"} ${esc(st.label)}</li>`).join("")}</ul></section>`;
  };
  const onStep = (label, kind) => {
    if (kind === "tool" && steps.length) { steps[steps.length - 1].done = true; steps.push({ label: "Graph results received", done: true }); }
    else if (label) { if (steps.length) steps[steps.length - 1].done = true; steps.push({ label, done: false }); }
    draw();
  };
  draw(); const timer = setInterval(draw, 1000);
  try { render(await fetchBrief($("#q").value, onStep)); }
  catch (err) { $("#out").innerHTML = `<span class="bad">${esc(err.message)}</span>`; }
  finally { clearInterval(timer); }
});

const EXAMPLES = [
  "Toddler in Texas, needs Spanish evaluation, Medicaid",
  "24-month-old in New York, English-speaking, Medicaid",
  "20-month-old in tract 28133950200, needs Spanish speech evaluation, Medicaid",
  "Toddler in tract 28011950500, English-speaking, Medicaid",
  "18-month-old in tract 28027950700, private insurance, Spanish-speaking family",
  "Child in tract 28133950401, no Medicaid, English only",
];
$("#chips").innerHTML = EXAMPLES.map(t => `<button type="button">${esc(t)}</button>`).join("");
$("#chips").addEventListener("click", e => { if (e.target.tagName === "BUTTON") { $("#q").value = e.target.textContent; $("#f").requestSubmit(); } });
