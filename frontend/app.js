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

async function fetchBrief(query) {
  if (!cfg.API_URL) {
    $("#src").textContent = "mock";
    const r = await fetch("mock-brief.json");
    if (!r.ok) throw new Error("Request failed: " + r.status);
    return r.json();
  }
  $("#src").textContent = "live";
  const app = cfg.APP_NAME || "first_milestones", user = "web";
  if (!session) {
    session = "s-" + Math.random().toString(36).slice(2, 10);
    await adk(`/apps/${app}/users/${user}/sessions/${session}`);
  }
  const events = await adk("/run", { appName: app, userId: user, sessionId: session,
    newMessage: { role: "user", parts: [{ text: query }] } });
  const texts = events.filter(e => e.content && e.content.parts)
    .flatMap(e => e.content.parts.filter(p => p.text).map(p => p.text));
  if (!texts.length) throw new Error("Agent returned no text.");
  return parseBrief(texts[texts.length - 1]);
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
  const h = b.bounce_hub;
  $("#out").className = "";
  $("#out").innerHTML = `<div style="display:grid;gap:16px">
    ${pathHtml("Observed path (current routing)", b.observed_path, b.ceiling_days)}
    ${pathHtml("Recommended ≤45-day path", b.recommended_path, b.ceiling_days)}
    <section><h2>Top bounce hub</h2><b>${esc(h.provider)}</b> — internal wait ${h.internal_wait_days}d, <b>${h.breached_cases}</b> breached cases.
      <p class="mute">${esc(h.why_flat_sort_missed_it)}</p></section>
    <section><h2>Equity audit</h2><table><tr><th>Tract</th><th>Under-5</th><th>Breach rate</th></tr>
      ${b.equity_audit.map(r => `<tr><td>${esc(r.tract)}</td><td>${r.under5}</td><td><div class="meter"><i style="width:${frac(r.breach_rate) * 100}%"></i></div>${Math.round(frac(r.breach_rate) * 100)}%</td></tr>`).join("")}</table></section>
    <section class="note"><h2>Note for the caregiver</h2>${esc(b.caregiver_note)}</section></div>`;
}

$("#f").addEventListener("submit", async e => {
  e.preventDefault();
  const t0 = Date.now();
  const tick = () => { $("#out").textContent = `Analyzing referral network with Gemini… ${Math.round((Date.now() - t0) / 1000)}s (this can take up to a minute)`; };
  tick(); const timer = setInterval(tick, 1000);
  try { render(await fetchBrief($("#q").value)); }
  catch (err) { $("#out").innerHTML = `<span class="bad">${esc(err.message)}</span>`; }
  finally { clearInterval(timer); }
});
