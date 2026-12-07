// ---------------------------------------------------------------- transparent background (배경 투명) for the main route video
// With video.transparent the renderer draws no land, sea, terrain or clouds: only the route, cards and labels
// (and the scale bar and note). MP4 (H.264) cannot hold transparency, so a PNG sequence (one ZIP) is saved too,
// which Premiere imports as one clip with a transparent background.
(function (RS) {
  if (!RS.Renderer || !RS.app) return;
  const $ = id => document.getElementById(id);
  const C = () => RS.app.C();
  const P = RS.Renderer.prototype;

  // ---- renderer: no background when the project says so
  const setupBackground = P.setupBackground;
  P.setupBackground = function () {
    setupBackground.call(this);
    this.TRANSPARENT = !!(this.cfg.video || {}).transparent;
    if (this.TRANSPARENT) this.CLOUDS = [];
    show(this.TRANSPARENT);   // every renderer is built from the current project: keeps the checkbox in step after loading one
  };
  const background = P.background;
  P.background = function (ctx, cam) {
    if (!this.TRANSPARENT) return background.call(this, ctx, cam);
    const key = cam.map(v => v.toFixed(4)).join();
    if (this._bgKey !== key || !this._bgCanvas) {
      if (!this._bgCanvas) { this._bgCanvas = document.createElement("canvas"); this._bgCanvas.width = this.W; this._bgCanvas.height = this.H; }
      const d = this._bgCanvas.getContext("2d");
      d.setTransform(1, 0, 0, 1, 0, 0); d.clearRect(0, 0, this.W, this.H);
      this.drawMapText(d, cam);
      this._bgKey = key;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    ctx.drawImage(this._bgCanvas, 0, 0);
  };

  // ---- controls beside 'MP4 저장'
  function show(on) {
    if (!$("transpChk")) return;
    $("transpChk").checked = on;
    $("pngSeqBtn").style.display = on ? "" : "none";    // style, not the hidden attribute: the button CSS sets display
    $("preview").style.background = on ? "repeating-conic-gradient(#cfcfcf 0 25%, #f4f4f4 0 50%) 0 0 / 20px 20px" : "";
  }
  function status(msg, kind = "") { const el = $("status"); el.textContent = msg; el.dataset.kind = kind; }
  const yieldUI = () => new Promise(r => { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); });
  const safeName = s => s.replace(/[\\/:*?"<>|\s]+/g, "_");
  async function askSave(name) {
    if (!window.showSaveFilePicker) return null;
    try { return await window.showSaveFilePicker({suggestedName: name, types: [{description: "PNG 시퀀스 (ZIP)", accept: {"application/zip": [".zip"]}}]}); }
    catch (e) { return e.name === "AbortError" ? "cancel" : null; }
  }
  async function writeFile(handle, blob, name) {
    if (handle && handle !== "cancel") { const w = await handle.createWritable(); await w.write(blob); await w.close(); return handle.name || name; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    return name;
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zipStore(files) {                 // [{name, data:Uint8Array}] -> Blob, no compression (PNG is compressed already)
    const parts = [], central = []; let off = 0;
    for (const f of files) {
      const nm = new TextEncoder().encode(f.name), crc = crc32(f.data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true);
      h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, nm.length, true);
      parts.push(h, nm, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true);
      c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      central.push(c, nm);
      off += 30 + nm.length + f.data.length;
    }
    const csize = central.reduce((a, b) => a + b.byteLength, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, e], {type: "application/zip"});
  }

  let busy = false, cancel = false;
  async function exportPngSeq() {
    if (busy) { cancel = true; return; }
    const S = RS.app.state;
    if (!S.prev) return status("먼저 경로를 만들어 주세요.", "error");
    if (S.exporting) return status("MP4를 만드는 중입니다. 끝난 뒤에 다시 눌러 주세요.", "warn");
    const V = C().video, W = V.width, H = V.height, fps = +V.fps || 30;
    const st = C().stations, nm = s => s[C().language || "ko"] || s.ko || s.en || "";
    const base = safeName(`route_${nm(st[0])}_${nm(st[st.length - 1])}`), name = base + "_png.zip";
    const handle = await askSave(name); if (handle === "cancel") return;
    let rend;
    try { rend = new RS.Renderer(C(), {width: W, height: H, images: S.images, fonts: S.fonts}); } catch (e) { return status(e.message, "error"); }
    const cv = new OffscreenCanvas(W, H), ctx = cv.getContext("2d"), files = [], b = base.toLowerCase(), total = rend.NFRAMES;
    busy = true; cancel = false; $("pngSeqBtn").textContent = "취소"; $("bar").hidden = false;
    try {
      for (let n = 0; n < total; n++) {
        if (cancel) throw new Error("취소했습니다.");
        rend.render(ctx, n / fps);
        files.push({name: `${b}_${String(n).padStart(4, "0")}.png`, data: new Uint8Array(await (await cv.convertToBlob({type: "image/png"})).arrayBuffer())});
        if (n % 5 === 0 || n === total - 1) { $("barFill").style.width = ((n + 1) / total * 100).toFixed(1) + "%"; status(`PNG 만드는 중 ${n + 1}/${total}`); await yieldUI(); }
      }
      const blob = zipStore(files), saved = await writeFile(handle, blob, name);
      status(`저장했습니다: ${saved} (${(blob.size / 1048576).toFixed(1)} MB, PNG ${total}장, ${W}x${H} ${fps}fps)\n프리미어: 압축을 풀고 가져오기에서 첫 번째 PNG를 고른 뒤 '이미지 시퀀스'에 체크하면 투명 배경 클립 하나로 들어옵니다.`, "ok");
    } catch (e) { status(e.message || String(e), e.message === "취소했습니다." ? "" : "error"); }
    finally { busy = false; $("pngSeqBtn").textContent = "PNG 시퀀스 (투명)"; $("bar").hidden = true; $("barFill").style.width = "0"; }
  }

  function mount() {
    const mp4 = $("exportBtn"); if (!mp4 || $("transpChk")) return;
    const lbl = document.createElement("label"); lbl.className = "check"; lbl.style.fontSize = "12px";
    lbl.innerHTML = `<input type="checkbox" id="transpChk"> 배경 투명`;
    mp4.parentNode.querySelector(".grow").before(lbl);
    const btn = document.createElement("button"); btn.id = "pngSeqBtn"; btn.textContent = "PNG 시퀀스 (투명)"; btn.style.display = "none";
    btn.title = "MP4는 투명 배경을 담을 수 없어 투명 배경은 PNG 시퀀스(ZIP)로 저장합니다";
    mp4.before(btn);
    $("transpChk").onchange = e => {
      C().video.transparent = e.target.checked; show(e.target.checked);
      RS.app.rebuildPreview();
      RS.cacheSet("project", C()).then(() => { $("saveNote").textContent = "자동 저장됨 " + new Date().toLocaleTimeString(); });
      if (e.target.checked) status("배경 투명: 땅·바다·지형·구름 없이 경로와 카드만 그립니다. 'PNG 시퀀스 (투명)'으로 저장하세요 (MP4는 투명을 담을 수 없어 검은 배경이 됩니다).", "ok");
    };
    btn.onclick = exportPngSeq;
    const cfg = C(); if (cfg) show(!!(cfg.video || {}).transparent);
  }
  mount();
})(RS);
