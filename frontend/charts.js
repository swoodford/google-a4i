// Dependency-free SVG charts for the brief. All data is synthetic.
(function () {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const SLOW = ch => ch === "paper_fax" || ch === "phone_voicemail";
  const chColor = ch => (ch === "paper_fax" ? "#c0392b" : ch === "phone_voicemail" ? "#e67e22" : "#1a7f4b");
  const frac = r => (r > 1 ? r / 100 : r);

  // "Cleveland Regional Part C Intake & Service Coordination Desk #09 [Synthetic]" -> ["Cleveland", "Intake #09"]
  function short(name) {
    const clean = name.replace(/\s*\[Synthetic\]/, "");
    const num = (clean.match(/#(\d+)/) || [])[1];
    const role = /Screening|Well-Child/i.test(clean) ? "Clinic" : /Intake/i.test(clean) ? "Intake"
      : /Evaluation|Eval/i.test(clean) ? "Eval hub" : /Therapy|Vendor/i.test(clean) ? "Therapy" : "";
    const kind = role === "Clinic" ? "clinic" : role === "Intake" ? "intake" : role === "Eval hub" ? "hub" : role === "Therapy" ? "vendor" : "other";
    if (num && role) return { l1: clean.split(" ")[0], l2: `${role} #${num}`, kind };
    return { l1: clean.length > 22 ? clean.slice(0, 21) + "…" : clean, l2: "", kind };
  }
  const KIND = { clinic: "#4f7cff", intake: "#8e5bd9", hub: "#f08a24", vendor: "#16a39a", other: "#7a869a" };

  function kpis(b) {
    const sum = p => p.reduce((n, h) => n + h.wait_days, 0);
    const obs = sum(b.observed_path), rec = sum(b.recommended_path), lim = b.ceiling_days || 45;
    const tile = (v, label, cls) => `<div class="kpi ${cls || ""}"><b>${v}</b><span>${label}</span></div>`;
    return `<div class="kpis">${tile(obs + "d", "observed path", obs > lim ? "bad" : "ok")}
      ${tile(rec + "d", "recommended path", rec <= lim ? "ok" : "bad")}
      ${tile(Math.max(obs - rec, 0) + "d", "days saved", "ok")}
      ${tile(b.bounce_hub.breached_cases, "breaches via top hub", "bad")}</div>`;
  }

  // Node-link diagram: observed (top) and recommended (bottom) routes, shared nodes merged.
  function network(b) {
    const W = 920, colW = 170, x0 = 80, H = 330, yObs = 85, yRec = 225, yMid = 155;
    const nodes = new Map(), edges = [];
    const add = (name, col, lane) => {
      const key = name + "@" + col;
      if (!nodes.has(key)) nodes.set(key, { name, col, lanes: new Set() });
      nodes.get(key).lanes.add(lane); return key;
    };
    const walk = (path, lane) => path.forEach((h, i) => {
      const a = add(h.from, i, lane), c = add(h.to, i + 1, lane);
      edges.push({ a, c, h, lane });
    });
    walk(b.observed_path, "obs"); walk(b.recommended_path, "rec");
    const hubName = (b.bounce_hub.provider || "").replace(/\s*\[Synthetic\]/, "");
    nodes.forEach(n => {
      n.x = x0 + n.col * colW;
      n.y = n.lanes.size > 1 ? yMid : n.lanes.has("obs") ? yObs : yRec;
      n.isHub = n.name.replace(/\s*\[Synthetic\]/, "") === hubName;
    });
    const maxW = Math.max(...edges.map(e => e.h.wait_days), 1);
    const edgeSvg = edges.map(e => {
      const A = nodes.get(e.a), C = nodes.get(e.c);
      const mx = (A.x + C.x) / 2, my = (A.y + C.y) / 2 + (e.lane === "obs" ? -18 : 18);
      const w = 2 + (e.h.wait_days / maxW) * 9, col = chColor(e.h.channel);
      const dx = C.x - mx, dy = C.y - my, dl = Math.hypot(dx, dy) || 1, ex = C.x - (dx / dl) * 22, ey = C.y - (dy / dl) * 22;
      return `<path d="M${A.x},${A.y} Q${mx},${my} ${ex.toFixed(1)},${ey.toFixed(1)}" fill="none" stroke="${col}" stroke-width="${w.toFixed(1)}" stroke-opacity=".55" stroke-linecap="round" marker-end="url(#ar-${SLOW(e.h.channel) ? "s" : "f"})"/>
        <text x="${mx}" y="${my + (e.lane === "obs" ? -8 : 20)}" text-anchor="middle" class="elabel" fill="${col}">${e.h.wait_days}d${e.h.channel === "paper_fax" ? " · fax" : ""}</text>`;
    }).join("");
    const nodeSvg = [...nodes.values()].map(n => {
      const s = short(n.name), r = 15;
      const ring = n.isHub ? `<circle cx="${n.x}" cy="${n.y}" r="${r + 8}" fill="none" stroke="#c0392b" stroke-width="2.5"><animate attributeName="r" values="${r + 5};${r + 11};${r + 5}" dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;.25;1" dur="2s" repeatCount="indefinite"/></circle>` : "";
      const below = n.y >= yMid && n.lanes.has("rec") && !n.lanes.has("obs");
      const ty = below ? n.y + r + 18 : n.y - r - 20;
      return `${ring}<circle cx="${n.x}" cy="${n.y}" r="${r}" fill="${KIND[s.kind]}" stroke="#fff" stroke-width="3"/>
        <text x="${n.x}" y="${ty}" text-anchor="middle" class="nlabel">${esc(s.l1)}</text>
        <text x="${n.x}" y="${ty + 13}" text-anchor="middle" class="nlabel2">${esc(s.l2)}</text>`;
    }).join("");
    const legend = [["e-referral / portal", "#1a7f4b"], ["phone / voicemail", "#e67e22"], ["paper fax", "#c0392b"]]
      .map(([t, c], i) => `<g transform="translate(${20 + i * 150},${H - 8})"><rect width="14" height="5" y="-3" rx="2" fill="${c}"/><text x="20" y="3" class="elabel">${t}</text></g>`).join("");
    const kinds = [["Clinic", "clinic"], ["Intake", "intake"], ["Eval hub", "hub"], ["Therapy", "vendor"]]
      .map(([t, k], i) => `<g transform="translate(${500 + i * 100},${H - 8})"><circle r="6" fill="${KIND[k]}"/><text x="12" y="3" class="elabel">${t}</text></g>`).join("");
    return `<svg viewBox="0 0 ${W} ${H + 10}" class="chart" role="img" aria-label="Referral network: observed vs recommended routes">
      <defs>
        <marker id="ar-s" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" refX="9" refY="5.5" orient="auto"><path d="M0,0 L11,5.5 L0,11z" fill="#c0392b" opacity=".7"/></marker>
        <marker id="ar-f" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" refX="9" refY="5.5" orient="auto"><path d="M0,0 L11,5.5 L0,11z" fill="#1a7f4b" opacity=".7"/></marker>
      </defs>
      <text x="${W - 8}" y="18" text-anchor="end" class="lane">Observed route</text><text x="${W - 8}" y="${yRec - 6}" text-anchor="end" class="lane">Recommended route</text>
      ${edgeSvg}${nodeSvg}${legend}${kinds}</svg>`;
  }

  // Two tracks on one day axis with the 45-day limit marked.
  function timeline(b) {
    const lim = b.ceiling_days || 45, W = 920, L = 120, R = 20, rowH = 40;
    const tot = p => p.reduce((n, h) => n + h.wait_days, 0);
    const maxD = Math.max(tot(b.observed_path), tot(b.recommended_path), lim) * 1.06;
    const sx = d => L + (d / maxD) * (W - L - R), H = 170;
    const track = (path, y, label) => {
      let d = 0;
      const segs = path.map(h => {
        const x = sx(d), w = sx(d + h.wait_days) - x; d += h.wait_days;
        return `<rect x="${x}" y="${y}" width="${Math.max(w - 2, 1)}" height="${rowH - 8}" rx="5" fill="${chColor(h.channel)}" opacity=".85"/>
          ${w > 30 ? `<text x="${x + w / 2 - 1}" y="${y + 21}" text-anchor="middle" class="seg">H${h.hop} · ${h.wait_days}d</text>` : ""}`;
      }).join("");
      return `<text x="8" y="${y + 20}" class="lane">${label}</text>${segs}
        <text x="${sx(d) + 6}" y="${y + 21}" class="total" fill="${d > lim ? "#c0392b" : "#1a7f4b"}">${d}d</text>`;
    };
    const ticks = [];
    for (let d = 0; d <= maxD; d += 15) ticks.push(`<line x1="${sx(d)}" x2="${sx(d)}" y1="30" y2="${H - 26}" stroke="#e3e6ee"/><text x="${sx(d)}" y="${H - 10}" text-anchor="middle" class="elabel">${d}</text>`);
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Cumulative wait days against the 45-day limit">
      <rect x="${sx(lim)}" y="30" width="${sx(maxD) - sx(lim)}" height="${H - 56}" fill="#c0392b" opacity=".07"/>
      ${ticks.join("")}
      <line x1="${sx(lim)}" x2="${sx(lim)}" y1="22" y2="${H - 26}" stroke="#c0392b" stroke-width="2" stroke-dasharray="5 4"/>
      <text x="${sx(lim)}" y="16" text-anchor="middle" class="total" fill="#c0392b">45-day limit</text>
      ${track(b.observed_path, 38, "Observed")}${track(b.recommended_path, 88, "Recommended")}
      <text x="${(L + W - R) / 2}" y="${H - 0}" text-anchor="middle" class="elabel" opacity="0">days</text></svg>`;
  }

  // Horizontal bars: breach rate by tract; label carries under-5 population.
  function equity(b) {
    const rows = [...b.equity_audit].sort((a, c) => frac(c.breach_rate) - frac(a.breach_rate));
    const W = 920, L = 150, R = 150, rh = 30, H = rows.length * rh + 20;
    const maxU = Math.max(...rows.map(r => r.under5), 1);
    const bars = rows.map((r, i) => {
      const y = 8 + i * rh, v = frac(r.breach_rate), w = v * (W - L - R);
      const shade = Math.round(255 - v * 120);
      return `<text x="${L - 8}" y="${y + 17}" text-anchor="end" class="nlabel2">…${esc(String(r.tract).slice(-6))}</text>
        <rect x="${L}" y="${y}" width="${W - L - R}" height="20" rx="5" fill="#eef0f5"/>
        <rect x="${L}" y="${y}" width="${w}" height="20" rx="5" fill="rgb(192,${57 + (255 - shade) / 3 | 0},43)"/>
        <text x="${L + w - 6}" y="${y + 15}" text-anchor="end" class="seg">${Math.round(v * 100)}%</text>
        <circle cx="${W - R + 30}" cy="${y + 10}" r="${4 + 9 * Math.sqrt(r.under5 / maxU)}" fill="#4f7cff" opacity=".35"/>
        <text x="${W - R + 50}" y="${y + 15}" class="elabel">${r.under5} kids &lt;5</text>`;
    }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Breach rate by census tract">${bars}</svg>`;
  }

  window.Charts = { kpis, network, timeline, equity };
})();
