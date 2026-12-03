// ---------------------------------------------------------------- prefecture borders (현 경계선) for tabs 4 and 5
// Natural Earth 1:10m admin-1 boundary lines, Japan only; downloaded once and kept in this browser.
(function (RS) {
  const NAME = "ne_10m_admin_1_states_provinces_lines";
  const URLS = [`https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/geojson/${NAME}.geojson`,
                `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/${NAME}.geojson`];
  const isJapan = pr => Object.keys(pr || {}).some(k => /^(adm0_a3|adm0_name|admin|sov_a3)$/i.test(k) && /^(JPN|Japan)$/i.test(String(pr[k])));
  let mem = null;
  // [[lon, lat], ...] lines
  async function load(log = () => {}) {
    if (mem) return mem;
    const ck = "ne2:prefs", hit = RS.cacheGet ? await RS.cacheGet(ck) : null;
    if (hit) return (mem = hit);
    let last = null;
    for (const url of URLS) {
      try {
        log("현 경계선 데이터 받는 중 (처음 한 번만)…");
        const r = await fetch(url);
        if (!r.ok) throw new Error("HTTP " + r.status);
        const gj = await r.json(), out = [];
        for (const f of gj.features || []) {
          const g = f.geometry; if (!g || !isJapan(f.properties)) continue;
          const parts = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
          for (const q of parts) if (q.length > 1) out.push(q.map(([lo, la]) => [+lo.toFixed(4), +la.toFixed(4)]));
        }
        if (!out.length) throw new Error("일본 현 경계선을 찾지 못했습니다");
        if (RS.cacheSet) await RS.cacheSet(ck, out);
        log("");
        return (mem = out);
      } catch (e) { last = e; }
    }
    throw new Error(`현 경계선 데이터를 받지 못했습니다: ${last && last.message}`);
  }
  // full: the whole-map lines (projected with X/Y); fin: the zoomed view (T applied, cut at the frame), or []
  function build(lines, X, Y, smooth, T, inside) {
    const proj = lines.map(q => q.map(([lo, la]) => [X(lo), Y(la)]));
    const full = proj.map(q => smooth(q, false)).filter(Boolean);
    const fin = [];
    if (T) for (const q0 of proj) {
      let run = [];
      const flush = () => { if (run.length > 1) { const c = smooth(run, false); if (c) fin.push(c); } run = []; };
      for (const p of q0.map(T)) { if (inside(p)) run.push(p); else flush(); }
      flush();
    }
    return {full, fin};
  }
  // thin dashed lines drawn on with the coast (frac 0..1); width and dash are in the current drawing units
  function draw(ctx, lines, frac, width, dash) {
    if (!lines || !lines.length || frac <= 0) return;
    ctx.save();
    ctx.globalAlpha *= 0.6; ctx.lineWidth = width; ctx.setLineDash([dash, dash * 0.9]); ctx.lineCap = "round";
    for (const L of lines) {
      const upto = frac * L.len; if (upto <= 0 || L.p.length < 2) continue;
      ctx.beginPath(); ctx.moveTo(L.p[0][0], L.p[0][1]);
      for (let i = 1; i < L.p.length; i++) {
        if (L.c[i] >= upto) { const f = (upto - L.c[i - 1]) / ((L.c[i] - L.c[i - 1]) || 1); ctx.lineTo(L.p[i - 1][0] + f * (L.p[i][0] - L.p[i - 1][0]), L.p[i - 1][1] + f * (L.p[i][1] - L.p[i - 1][1])); break; }
        ctx.lineTo(L.p[i][0], L.p[i][1]);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  RS.prefs = {load, build, draw};
})(RS);
