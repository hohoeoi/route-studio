// ---------------------------------------------------------------- 6. transfer graphic (환승 그래픽): one still 1920x1080 picture
// in the Alpen Route style: stops spaced evenly left to right, height = elevation, a yellow box above each leg with
// its vehicle and minutes, names under each stop. Filled from tab 1's stops and legs; elevations are typed in here.
// Saved as two PNGs: dark background (#1d2b24) and transparent (to lay over video in Premiere).
(function (RS) {
  const $ = id => document.getElementById(id);
  const W = 1920, H = 1080, BG = "#1d2b24", YEL = "#ffcf4a";
  const KR = `"Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`;
  const JP = `"Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", "Hiragino Sans", "Meiryo", sans-serif`;
  const NOTE = "소요 시간은 대략적인 값이며 기다리는 시간 제외";
  const DEF = {elev: {}, ja: {}, label: {}, min: {}, title: "", sub: "", walkTail: true};
  const load = () => { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem("rs.transfer") || "{}")); } catch (e) { return Object.assign({}, DEF); } };
  const save = o => { try { localStorage.setItem("rs.transfer", JSON.stringify(o)); } catch (e) { /* private window */ } };
  let opt = load();
  const proj = () => (RS.app && RS.app.C && RS.app.C()) || null;
  const esc = v => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const segKey = g => g.from + ">" + g.to;
  const num = v => (v === "" || v == null || !isFinite(+v)) ? null : +v;

  // minutes of a leg: the table's number, else the number in its subtitle ("버스 · 32분", "1시간 5분")
  function minutesOf(g) {
    if (num(opt.min[segKey(g)]) != null) return +opt.min[segKey(g)];
    if (num(g.minutes) != null) return +g.minutes;
    const s = (g.sub && (g.sub.ko || g.sub.ja || g.sub.en)) || "";
    const h = /(\d+)\s*(시간|時間|h)/.exec(s), m = /(\d+)\s*(분|分|min)/.exec(s);
    return h || m ? (h ? 60 * +h[1] : 0) + (m ? +m[1] : 0) : null;
  }
  const fmt = m => m == null ? "" : "약 " + (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? " " + (m % 60) + "분" : ""}` : `${m}분`);
  const vword = g => (RS.VEHICLE_WORD && RS.VEHICLE_WORD.ko[g.vehicle]) || (g.title && g.title.ko) || "";

  // one leg per pair of neighbouring stops, in stop order; when a pair has more than one way (bus or walk),
  // the first one that is not walking is used
  function legsOf(C, st) {
    const all = (C && C.segments) || [], out = [];
    for (let i = 0; i + 1 < st.length; i++) {
      const c = all.filter(g => g.from === st[i].id && g.to === st[i + 1].id);
      out.push(c.find(x => x.vehicle !== "walk") || c[0] || {from: st[i].id, to: st[i + 1].id, vehicle: "", title: {}, sub: {}});
    }
    return out;
  }

  // the picture's content, from tab 1 + this tab's edits
  function model() {
    const C = proj(), st = (C && C.stations) || [];
    let segs = legsOf(C, st);
    let pts = st.slice(), walk = null;
    const last = segs[segs.length - 1];
    if (opt.walkTail && last && last.vehicle === "walk" && pts.length > 2) {
      const m = minutesOf(last), dest = pts[pts.length - 1];
      walk = [dest.ko || dest.en || "", m == null ? "도보" : "도보 " + fmt(m)];
      pts = pts.slice(0, -1); segs = segs.slice(0, -1);
    }
    const P = pts.map(s => ({id: s.id, ko: s.ko || s.en || s.id, ja: opt.ja[s.id] != null && opt.ja[s.id] !== "" ? opt.ja[s.id] : (s.ja || ""), e: num(opt.elev[s.id])}));
    const L = segs.map(g => ({key: segKey(g), label: opt.label[segKey(g)] || vword(g), min: minutesOf(g)}));
    const el = P.map(p => p.e).filter(v => v != null), top = el.length ? Math.max(...el) : null;
    const auto = L.length ? `탈것 ${L.length}가지 · ${Math.max(0, L.length - 1)}번 환승` + (top != null ? ` · 최고 지점 해발 ${top.toLocaleString()}m` : "") : "";
    const title = opt.title || (P.length ? `${P[0].ko} → ${walk ? walk[0] : P[P.length - 1].ko}` : "");
    return {P, L, walk, title, sub: opt.sub || auto, autoTitle: P.length ? `${P[0].ko} → ${walk ? walk[0] : P[P.length - 1].ko}` : "", autoSub: auto};
  }

  // ---------------------------------------------------------------- drawing (canvas, 1920x1080 units)
  function fitFont(ctx, text, size, weight, fam, maxW, min = 16) {
    let s = size;
    for (; s > min; s -= 1) { ctx.font = `${weight} ${s}px ${fam}`; if (ctx.measureText(text).width <= maxW) break; }
    ctx.font = `${weight} ${s}px ${fam}`;
    return s;
  }
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function draw(ctx, M, bg) {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (bg) { ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H); }
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#fff"; fitFont(ctx, M.title, 64, 900, KR, W - 160); ctx.fillText(M.title, W / 2, 120);
    ctx.globalAlpha = 0.75; fitFont(ctx, M.sub, 34, 500, KR, W - 160); ctx.fillText(M.sub, W / 2, 185); ctx.globalAlpha = 1;
    const P = M.P;
    if (P.length >= 2) {
      const x0 = 150, x1 = M.walk ? 1530 : 1650, yTop = 330, yBot = 760, n = P.length - 1;
      const X = i => x0 + (x1 - x0) * i / n, gap = (x1 - x0) / n;
      const el = P.map(p => p.e).filter(v => v != null), eMax = el.length ? Math.max(...el, 1) * 1.06 : 1;
      // heights follow elevation only when every stop after the first has one (the first may be the 'departure'
      // station with none, drawn near the bottom); otherwise the line stays flat, in order, as the format says
      const byElev = el.length > 0 && P.slice(1).every(p => p.e != null);
      const ev = P.map(p => !byElev ? eMax * 0.5 : p.e == null ? eMax * 0.023 : p.e);
      const Y = e => yBot - (yBot - yTop) * e / eMax, pts = P.map((p, i) => [X(i), Y(ev[i])]);
      // area under the line
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => ctx.lineTo(p[0], p[1]));
      ctx.lineTo(x1, yBot + 40); ctx.lineTo(x0, yBot + 40); ctx.closePath();
      ctx.fillStyle = "rgba(255,255,255,0.08)"; ctx.fill();
      // guide lines down to the names
      ctx.save(); ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
      pts.forEach(p => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], yBot + 60); ctx.stroke(); });
      ctx.restore();
      // legs
      ctx.strokeStyle = YEL; ctx.lineWidth = 9; ctx.lineCap = "round";
      for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[i + 1][0], pts[i + 1][1]); ctx.stroke(); }
      // walking tail
      if (M.walk) {
        const e = pts[n];
        ctx.save(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 5; ctx.setLineDash([2, 14]); ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(e[0] + 30, e[1]); ctx.lineTo(e[0] + 150, e[1]); ctx.stroke(); ctx.restore();
        ctx.textAlign = "left"; ctx.fillStyle = "#fff";
        fitFont(ctx, M.walk[0], 30, 900, KR, W - (e[0] + 165) - 20); ctx.fillText(M.walk[0], e[0] + 165, e[1] - 10);
        ctx.globalAlpha = 0.75; fitFont(ctx, M.walk[1], 26, 400, KR, W - (e[0] + 165) - 20); ctx.fillText(M.walk[1], e[0] + 165, e[1] + 30); ctx.globalAlpha = 1;
        ctx.textAlign = "center";
      }
      // dots
      pts.forEach(p => {
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(p[0], p[1], 16, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = BG; ctx.beginPath(); ctx.arc(p[0], p[1], 7, 0, 2 * Math.PI); ctx.fill();
      });
      // boxes over the legs (narrower when the stops are close together)
      const bw = Math.min(212, gap - 14), bs = bw / 212;
      M.L.slice(0, n).forEach((l, i) => {
        const a = pts[i], b = pts[i + 1], cx = (a[0] + b[0]) / 2, cy = Math.max(260, Math.min(a[1], b[1]) - 70);
        ctx.fillStyle = YEL; rrect(ctx, cx - bw / 2, cy - 46, bw, 92, 18); ctx.fill();
        ctx.fillStyle = BG;
        const t1 = `${i + 1}. ${l.label}`;
        fitFont(ctx, t1, Math.round(28 * Math.max(bs, 0.8)), 900, KR, bw - 20); ctx.fillText(t1, cx, cy - 6);
        fitFont(ctx, fmt(l.min), Math.round(26 * Math.max(bs, 0.8)), 700, KR, bw - 20); ctx.fillText(fmt(l.min), cx, cy + 30);
      });
      // names under the stops
      pts.forEach((p, i) => {
        const s = P[i], mw = gap - 12;
        ctx.fillStyle = "#fff";
        fitFont(ctx, s.ko, s.ko.length > 6 ? 30 : 34, 900, KR, mw); ctx.fillText(s.ko, p[0], yBot + 115);
        if (s.ja) { ctx.globalAlpha = 0.7; fitFont(ctx, s.ja, 28, 400, JP, mw); ctx.fillText(s.ja, p[0], yBot + 160); ctx.globalAlpha = 1; }
        const info = s.e != null ? s.e.toLocaleString() + "m" : i === 0 ? "출발" : (!M.walk && i === n ? "도착" : "");
        if (info) { ctx.fillStyle = YEL; fitFont(ctx, info, 30, 700, KR, mw); ctx.fillText(info, p[0], yBot + 205); }
      });
    }
    ctx.textAlign = "right"; ctx.fillStyle = "#fff"; ctx.globalAlpha = 0.45; ctx.font = `400 22px ${KR}`;
    ctx.fillText(NOTE, W - 40, H - 30);
    ctx.restore();
  }

  // ---------------------------------------------------------------- fonts (Noto Sans KR / JP from Google Fonts)
  let fontsAsked = false;
  async function fonts(M) {
    if (!document.fonts) return;
    if (!fontsAsked) {
      fontsAsked = true;
      const l = document.createElement("link"); l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&family=Noto+Sans+JP:wght@400&display=swap";
      document.head.appendChild(l);
      await new Promise(r => { l.onload = l.onerror = r; setTimeout(r, 4000); });
    }
    const text = [...new Set(JSON.stringify(M) + NOTE + "0123456789,.m약분시간출발도착도보→·")].join("");
    await Promise.all([400, 500, 700, 900].map(w => document.fonts.load(`${w} 40px "Noto Sans KR"`, text).catch(() => []))
      .concat([document.fonts.load(`400 40px "Noto Sans JP"`, text).catch(() => [])]));
  }

  // ---------------------------------------------------------------- tab
  function status(msg, kind) { const el = $("tgStatus"); if (el) { el.textContent = msg || ""; el.style.color = kind === "error" ? "#c0392b" : kind === "warn" ? "#b9770e" : kind === "ok" ? "#1e8449" : ""; } }
  let pend = 0;
  async function preview() {
    const cv = $("tgCanvas"); if (!cv || $("t6").hidden) return;
    const M = model(), my = ++pend;
    await fonts(M); if (my !== pend) return;
    cv.width = W; cv.height = H;
    draw(cv.getContext("2d"), M, true);
    if (M.P.length < 2) status("1번 탭에 정차 지점이 2곳 이상 있어야 합니다. '경로 만들기'를 먼저 해 주세요.", "warn");
  }
  function tables() {
    const C = proj(), st = (C && C.stations) || [], byId = {};
    st.forEach(s => (byId[s.id] = s));
    const segs = legsOf(C, st);
    $("tgSt").innerHTML = `<tr><th>#</th><th>지점</th><th>일본어 표기</th><th>해발(m)</th></tr>` + st.map((s, i) =>
      `<tr data-id="${esc(s.id)}"><td class="mono">${i + 1}</td><td>${esc(s.ko || s.en || s.id)}</td>` +
      `<td><input type="text" class="tgJa" value="${esc(opt.ja[s.id] != null && opt.ja[s.id] !== "" ? opt.ja[s.id] : (s.ja || ""))}" style="width:160px"></td>` +
      `<td><input type="number" class="tgEl" step="1" value="${esc(opt.elev[s.id] ?? "")}" placeholder="모름" style="width:80px"></td></tr>`).join("");
    $("tgSg").innerHTML = `<tr><th>#</th><th>구간</th><th>상자에 쓸 탈것 이름</th><th>분</th></tr>` + segs.map((g, i) =>
      `<tr data-k="${esc(segKey(g))}"><td class="mono">${i + 1}</td><td>${esc((byId[g.from] || {}).ko || g.from)} → ${esc((byId[g.to] || {}).ko || g.to)}</td>` +
      `<td><input type="text" class="tgLb" value="${esc(opt.label[segKey(g)] || "")}" placeholder="${esc(vword(g))}" style="width:150px"></td>` +
      `<td><input type="number" class="tgMin" min="0" step="1" value="${esc(opt.min[segKey(g)] ?? "")}" placeholder="${esc(minutesOf(Object.assign({}, g, {from: "", to: ""})) ?? "")}" style="width:64px"></td></tr>`).join("");
    const M = model();
    $("tgTitle").placeholder = M.autoTitle || "출발지 → 도착지"; $("tgSub").placeholder = M.autoSub || "탈것 N가지 · N번 환승 · 최고 지점 해발 Xm";
    $("tgTitle").value = opt.title; $("tgSub").value = opt.sub; $("tgWalk").checked = opt.walkTail;
  }
  function changed() { save(opt); preview(); }
  async function askSave(name) {
    if (!window.showSaveFilePicker) return null;
    try { return await window.showSaveFilePicker({suggestedName: name, types: [{description: "PNG 이미지", accept: {"image/png": [".png"]}}]}); }
    catch (e) { return e.name === "AbortError" ? "cancel" : null; }
  }
  async function writeFile(handle, blob, name) {
    if (handle && handle !== "cancel") { const w = await handle.createWritable(); await w.write(blob); await w.close(); return handle.name || name; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return name;
  }
  async function savePng(bg) {
    const M = model(); if (M.P.length < 2) return status("1번 탭에 정차 지점이 2곳 이상 있어야 합니다.", "warn");
    const base = ("route_" + (M.P[0].ko) + "_" + (M.walk ? M.walk[0] : M.P[M.P.length - 1].ko)).replace(/[\\/:*?"<>|\s]+/g, "_");
    const name = `${base}_${bg ? "dark" : "transparent"}.png`;
    const handle = await askSave(name); if (handle === "cancel") return;
    try {
      await fonts(M);
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      draw(cv.getContext("2d"), M, bg);
      const blob = await new Promise(r => cv.toBlob(r, "image/png"));
      status("저장했습니다: " + await writeFile(handle, blob, name), "ok");
    } catch (e) { status("저장하지 못했습니다: " + e.message, "error"); }
  }

  function mount() {
    const tabs = document.querySelector(".tabs"); if (!tabs || $("t6")) return;
    const b = document.createElement("button");
    b.setAttribute("role", "tab"); b.dataset.tab = "t6"; b.setAttribute("aria-selected", "false"); b.textContent = "6. 환승 그래픽";
    tabs.appendChild(b);
    const tab = document.createElement("div"); tab.className = "tab"; tab.id = "t6"; tab.hidden = true;
    tab.innerHTML = `
      <section>
        <h2>환승 그래픽 <small>알펜루트 형식 · 1920×1080 PNG 한 장 · 1번 탭의 정차 지점과 구간으로 채워짐</small></h2>
        <div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <label class="f">제목 (비우면 자동)<input type="text" id="tgTitle"></label>
          <label class="f">요약 (비우면 자동)<input type="text" id="tgSub"></label>
        </div>
        <div class="checks" style="margin-top:8px"><label class="check"><input type="checkbox" id="tgWalk"> 마지막 구간이 도보면 그래프 밖 점선(목적지 · 도보 약 N분)으로 그리기</label></div>
      </section>
      <section>
        <h2>지점 <small>해발은 운영사·관광 공식 자료 값으로</small></h2>
        <p class="hint" style="margin-top:0">모르면 비워 두세요. 두 번째 지점부터 모두 채우면 선 높이가 해발을 따르고, 하나라도 비면 평평하게 그립니다. 첫 지점은 비우면 '출발'로 표시됩니다.</p>
        <div class="tbl"><table id="tgSt"></table></div>
      </section>
      <section>
        <h2>구간 <small>탈것 이름이 비면 1번 탭의 수단(열차·버스…) · 분이 비면 1번 탭 값</small></h2>
        <div class="tbl"><table id="tgSg"></table></div>
      </section>
      <section>
        <canvas id="tgCanvas" width="1920" height="1080" style="width:100%;display:block;border-radius:6px;background:${BG}"></canvas>
        <div class="bar">
          <button id="tgReset" class="small">이 탭 입력 모두 지우기</button>
          <span class="grow"></span>
          <button id="tgPngT">PNG 저장 (투명 배경)</button>
          <button id="tgPngD" class="primary">PNG 저장 (어두운 배경)</button>
        </div>
        <p class="hint">투명 배경 PNG는 프리미어에서 영상 위 트랙에 올리면 그대로 겹쳐집니다.</p>
        <div id="tgStatus" style="white-space:pre-wrap;margin-top:10px;font-size:12.5px"></div>
      </section>`;
    ($("t5") || $("t4") || $("t3")).after(tab);
    tab.addEventListener("input", e => {
      const t = e.target, tr = t.closest("tr");
      if (t.id === "tgTitle") opt.title = t.value;
      else if (t.id === "tgSub") opt.sub = t.value;
      else if (t.classList.contains("tgJa")) opt.ja[tr.dataset.id] = t.value;
      else if (t.classList.contains("tgEl")) { if (t.value === "") delete opt.elev[tr.dataset.id]; else opt.elev[tr.dataset.id] = +t.value; }
      else if (t.classList.contains("tgLb")) opt.label[tr.dataset.k] = t.value;
      else if (t.classList.contains("tgMin")) { if (t.value === "") delete opt.min[tr.dataset.k]; else opt.min[tr.dataset.k] = +t.value; }
      else return;
      changed();
    });
    $("tgWalk").onchange = e => { opt.walkTail = e.target.checked; changed(); };
    $("tgReset").onclick = () => { opt = Object.assign({}, DEF, {elev: {}, ja: {}, label: {}, min: {}}); save(opt); tables(); preview(); status(""); };
    $("tgPngD").onclick = () => savePng(true);
    $("tgPngT").onclick = () => savePng(false);
    b.addEventListener("click", () => { tables(); setTimeout(preview, 0); });
    // the app wires tab buttons once at start-up; this tab is added later, so wire it the same way here too
    b.addEventListener("click", () => {
      for (const x of document.querySelectorAll(".tabs button")) x.setAttribute("aria-selected", String(x === b));
      for (const t of document.querySelectorAll(".tab")) t.hidden = t.id !== "t6";
    });
  }
  RS.transferGraphic = {model, draw};
  mount();
})(RS);
