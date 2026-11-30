// Commute English · Phase 00 iPhone 驗證工具
import { fsrs, createEmptyCard, Rating, generatorParameters } from './vendor/ts-fsrs.js';

const VERSION = 'phase00-1.1.0';
const $ = (id) => document.getElementById(id);
const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

/* ---------- IndexedDB ---------- */
let dbp;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('ce-phase00', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('logs', { autoIncrement: true });
      d.createObjectStore('blobs');
      d.createObjectStore('kv');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode); const s = t.objectStore(store);
    let out; const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
const put = (store, key, val) => tx(store, 'readwrite', (s) => s.put(val, key));
const get = (store, key) => tx(store, 'readonly', (s) => s.get(key));
const del = (store, key) => tx(store, 'readwrite', (s) => s.delete(key));
const keys = (store) => tx(store, 'readonly', (s) => s.getAllKeys());
const all = (store) => tx(store, 'readonly', (s) => s.getAll());

/* ---------- logging ---------- */
const memLog = [];
async function log(test, type, data = {}) {
  const e = { ts: Date.now(), t: new Date().toISOString(), test, type, data, vis: document.visibilityState, online: navigator.onLine };
  memLog.push(e); if (memLog.length > 300) memLog.shift();
  try { await tx('logs', 'readwrite', (s) => s.add(e)); } catch (_) {}
  if (!$('logView').hidden) renderLog();
}
function renderLog() {
  $('logView').textContent = memLog.slice(-80).map((e) => `${e.t.slice(11, 19)} ${e.test} ${e.type} ${JSON.stringify(e.data)} [${e.vis}${e.online ? '' : '·離線'}]`).join('\n');
  $('logView').scrollTop = 1e9;
}

/* ---------- verdict widgets ---------- */
async function setupVerdicts() {
  for (const sec of document.querySelectorAll('section[data-test]')) {
    const id = sec.dataset.test;
    sec.appendChild($('verdictTpl').content.cloneNode(true));
    const ta = sec.querySelector('textarea');
    const saved = (await get('kv', 'result:' + id)) || {};
    if (saved.note) ta.value = saved.note;
    paintBadge(id, saved.v);
    ta.addEventListener('change', async () => { const cur = (await get('kv', 'result:' + id)) || {}; cur.note = ta.value; await put('kv', 'result:' + id, cur); });
    sec.querySelectorAll('.verdict button').forEach((b) => b.addEventListener('click', async () => {
      const cur = { v: b.dataset.v, note: ta.value, at: new Date().toISOString() };
      await put('kv', 'result:' + id, cur); paintBadge(id, cur.v); log(id, 'verdict', cur);
    }));
  }
}
function paintBadge(id, v) {
  const b = $('b-' + id); if (!b) return;
  b.className = 'badge' + (v ? ' ' + v : '');
  b.textContent = { pass: '通過', part: '部分', fail: '失敗' }[v] || '未測';
}

/* ---------- T0 environment ---------- */
const standalone = () => !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches);
async function envInfo() {
  const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : null;
  return {
    version: VERSION, ua: navigator.userAgent, standalone: standalone(),
    serviceWorker: !!navigator.serviceWorker?.controller,
    mediaSession: 'mediaSession' in navigator, mediaRecorder: 'MediaRecorder' in window,
    storageUsageMB: est ? +(est.usage / 1048576).toFixed(1) : null, storageQuotaMB: est ? +(est.quota / 1048576).toFixed(0) : null,
    persisted, online: navigator.onLine,
    model: $('devModel').value, ios: $('devIOS').value,
  };
}
async function renderEnv() {
  const e = await envInfo();
  $('env').textContent = `主畫面模式：${e.standalone ? '是' : '否（請從主畫面圖示開啟）'}\n離線殼層（Service Worker）：${e.serviceWorker ? '已啟用' : '尚未（重新開啟一次即可）'}\nMedia Session：${e.mediaSession ? '支援' : '不支援'}　MediaRecorder：${e.mediaRecorder ? '支援' : '不支援'}\n儲存：已用 ${e.storageUsageMB ?? '?'} MB／可用上限約 ${e.storageQuotaMB ?? '?'} MB　持久儲存：${e.persisted === null ? '不支援' : e.persisted ? '已核准' : '未核准'}\n版本：${e.version}`;
}
async function setupEnv() {
  for (const id of ['devModel', 'devIOS']) {
    $(id).value = (await get('kv', id)) || '';
    $(id).addEventListener('change', () => put('kv', id, $(id).value));
  }
  $('btnEnv').onclick = renderEnv;
  $('btnPersist').onclick = async () => {
    const r = navigator.storage?.persist ? await navigator.storage.persist() : null;
    log('T0', 'persist', { granted: r }); renderEnv();
  };
  renderEnv();
  log('T0', 'open', { standalone: standalone() });
}

/* ---------- network banner ---------- */
function paintNet() {
  $('net').textContent = navigator.onLine ? '目前：有網路' : '目前：離線（飛航模式）';
  $('net').style.color = navigator.onLine ? '' : 'var(--warn)';
}
addEventListener('online', () => { paintNet(); log('NET', 'online'); });
addEventListener('offline', () => { paintNet(); log('NET', 'offline'); });

/* ---------- T1 download ---------- */
async function refreshDl() {
  const b = await get('blobs', 'test');
  $('dlState').textContent = b ? `已在本機（${(b.size / 1048576).toFixed(1)} MB）` : '尚未下載';
  await renderLessons();
}
async function lessonNames() { return (await get('kv', 'lessons')) || []; }
async function renderLessons() {
  const names = await lessonNames(); const stats = (await get('kv', 'lessonSec')) || {};
  const sel = $('srcSel'); const cur = sel.value;
  sel.innerHTML = '<option value="test">測試音檔（30 分鐘）</option>' + names.map((n) => `<option value="lesson:${encodeURIComponent(n)}">${n}</option>`).join('');
  if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
  const ul = $('lessonList'); ul.innerHTML = names.length ? '' : '<li class="kv">尚未匯入課程</li>';
  for (const n of names) {
    const li = document.createElement('li');
    const lab = document.createElement('span'); lab.className = 'grow'; lab.textContent = `${n}（已聽 ${Math.round((stats[n] || 0) / 60)} 分）`;
    const p = document.createElement('button'); p.textContent = '播放';
    p.onclick = async () => { sel.value = 'lesson:' + encodeURIComponent(n); player.pause(); curSrc = null; await togglePlay(); window.scrollTo({ top: $('clock').offsetTop - 80, behavior: 'smooth' }); };
    const x = document.createElement('button'); x.textContent = '刪';
    x.onclick = async () => { if (!confirm('刪除 ' + n + '？')) return; await del('blobs', 'lesson:' + n); await put('kv', 'lessons', (await lessonNames()).filter((k) => k !== n)); renderLessons(); };
    li.append(lab, p, x); ul.appendChild(li);
  }
}
async function download() {
  $('btnDl').disabled = true; $('dlState').textContent = '下載中…';
  try {
    const r = await fetch('audio/test-30min.mp3', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const total = +r.headers.get('content-length') || 0; const reader = r.body.getReader(); const parts = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (total) $('dlState').textContent = `下載中… ${Math.round(got / total * 100)}%`; }
    const blob = new Blob(parts, { type: 'audio/mpeg' });
    await put('blobs', 'test', blob); log('T1', 'downloaded', { bytes: blob.size });
  } catch (e) { $('dlState').textContent = '下載失敗：' + e.message; log('T1', 'download-error', { msg: e.message }); }
  $('btnDl').disabled = false; refreshDl();
}

/* ---------- player ---------- */
const player = $('player');
let curSrc = null, objUrl = null, lastTick = 0, hiddenAt = null, lastPos = null, pendSec = 0;
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function accrue() {
  if (player.paused || player.seeking || lastPos === null) { lastPos = player.currentTime; return; }
  const d = player.currentTime - lastPos; lastPos = player.currentTime;
  if (d > 0 && d < 3600) pendSec += d / (player.playbackRate || 1);
}
async function flushTime() {
  if (pendSec < 1 || !curSrc) return; const s = pendSec; pendSec = 0;
  const daily = (await get('kv', 'daily')) || {}; daily[dayKey()] = (daily[dayKey()] || 0) + s; await put('kv', 'daily', daily);
  if (curSrc.startsWith('lesson:')) { const st = (await get('kv', 'lessonSec')) || {}; const n = srcName(curSrc); st[n] = (st[n] || 0) + s; await put('kv', 'lessonSec', st); }
  paintToday();
}
async function paintToday() {
  const daily = (await get('kv', 'daily')) || {};
  $('today').textContent = `今天已學 ${Math.round((daily[dayKey()] || 0) / 60)} 分鐘（含測試音檔）`;
}
const blobKey = (which) => which.startsWith('lesson:') ? 'lesson:' + decodeURIComponent(which.slice(7)) : which;
const srcName = (which) => which === 'test' ? 'Phase 00 測試音檔' : decodeURIComponent(which.replace(/^lesson:/, ''));
async function loadSrc(which) {
  const blob = await get('blobs', blobKey(which));
  if (!blob) { alert(which === 'test' ? '請先按「下載測試音檔」。' : '找不到這堂課的音檔，請重新匯入。'); return false; }
  if (objUrl) URL.revokeObjectURL(objUrl);
  objUrl = URL.createObjectURL(blob); player.src = objUrl; curSrc = which;
  player.playbackRate = +$('rate').value;
  setMeta(); return true;
}
function setMeta() {
  if (!('mediaSession' in navigator)) return;
  const title = srcName(curSrc || 'test');
  navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'Commute English', album: 'Phase 00 驗證', artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
}
async function togglePlay() {
  if (curSrc !== $('srcSel').value || !player.src) { if (!(await loadSrc($('srcSel').value))) return; }
  if (player.paused) { try { await player.play(); } catch (e) { log('T1', 'play-error', { msg: e.message }); alert('無法播放：' + e.message); } }
  else player.pause();
}
const seek = (d) => { player.currentTime = Math.min(Math.max(0, player.currentTime + d), player.duration || 0); };
const chapter = (dir) => { const c = Math.floor(player.currentTime / 60); player.currentTime = Math.max(0, (dir > 0 ? c + 1 : (player.currentTime % 60 < 3 ? c - 1 : c)) * 60); };

function setupPlayer() {
  $('btnDl').onclick = download;
  $('btnPlay').onclick = togglePlay;
  $('btnBack').onclick = () => seek(-15); $('btnFwd').onclick = () => seek(15);
  $('btnPrev').onclick = () => chapter(-1); $('btnNext').onclick = () => chapter(1);
  $('rate').onchange = () => { player.playbackRate = +$('rate').value; log('T1', 'rate', { rate: player.playbackRate }); };
  $('srcSel').onchange = () => { player.pause(); curSrc = null; };
  for (const ev of ['play', 'pause', 'ended', 'stalled', 'waiting', 'error', 'emptied']) player.addEventListener(ev, () => {
    log('T1', ev, { pos: +player.currentTime.toFixed(1), src: curSrc, err: player.error?.code });
    $('btnPlay').textContent = player.paused ? '▶ 播放' : '⏸ 暫停';
    if (ev === 'play') lastPos = player.currentTime;
    if (ev === 'pause' || ev === 'ended') { accrue(); saveResume(); flushTime().then(renderLessons); }
  });
  player.addEventListener('seeking', () => { lastPos = null; });
  player.addEventListener('seeked', () => { lastPos = player.currentTime; });
  player.addEventListener('timeupdate', () => {
    accrue();
    $('clock').textContent = `${fmt(player.currentTime)} / ${fmt(player.duration)}`;
    const now = Date.now();
    if (now - lastTick > 15000) { lastTick = now; log('T1', 'tick', { pos: +player.currentTime.toFixed(1), rate: player.playbackRate }); saveResume(); flushTime(); renderLessons(); }
    if ('mediaSession' in navigator && navigator.mediaSession.setPositionState && player.duration) {
      try { navigator.mediaSession.setPositionState({ duration: player.duration, playbackRate: player.playbackRate, position: Math.min(player.currentTime, player.duration) }); } catch (_) {}
    }
  });
  // lock-screen check: compare wall clock vs. playback progress across hidden periods
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = { wall: Date.now(), pos: player.currentTime, playing: !player.paused, rate: player.playbackRate };
      log('T1', 'hidden', { pos: +player.currentTime.toFixed(1), playing: hiddenAt.playing });
    } else if (hiddenAt) {
      const wall = (Date.now() - hiddenAt.wall) / 1000;
      const advanced = player.currentTime - hiddenAt.pos + (player.ended ? 0 : 0);
      const expected = hiddenAt.playing ? Math.min(wall * hiddenAt.rate, (player.duration || Infinity) - hiddenAt.pos) : 0;
      const ratio = expected > 0 ? advanced / expected : null;
      const rec = { hiddenSec: Math.round(wall), wasPlaying: hiddenAt.playing, advancedSec: Math.round(advanced), expectedSec: Math.round(expected), ratio: ratio === null ? null : +ratio.toFixed(3), stillPlaying: !player.paused, src: curSrc, online: navigator.onLine };
      hiddenAt = null;
      log('T1', 'lock-check', rec);
      const checks = (await get('kv', 'lockChecks')) || []; checks.push({ at: new Date().toISOString(), ...rec }); await put('kv', 'lockChecks', checks.slice(-50));
      paintLock();
    }
  });
  addEventListener('pagehide', () => { accrue(); saveResume(); flushTime(); log('APP', 'pagehide'); });
  addEventListener('pageshow', (e) => log('APP', 'pageshow', { persisted: e.persisted }));

  // T2 Media Session
  if ('mediaSession' in navigator) {
    const h = (name, fn) => { try { navigator.mediaSession.setActionHandler(name, (d) => { msHit(name); fn(d); }); } catch (_) { log('T2', 'handler-unsupported', { name }); } };
    h('play', () => player.play()); h('pause', () => player.pause());
    h('seekbackward', (d) => seek(-(d?.seekOffset || 15))); h('seekforward', (d) => seek(d?.seekOffset || 15));
    h('previoustrack', () => chapter(-1)); h('nexttrack', () => chapter(1));
    h('seekto', (d) => { if (d?.seekTime != null) player.currentTime = d.seekTime; });
    h('stop', () => player.pause());
  }
}
const msHits = {};
function msHit(name) {
  msHits[name] = (msHits[name] || 0) + 1; log('T2', 'action', { name, vis: document.visibilityState });
  $('msLog').textContent = '已收到：' + Object.entries(msHits).map(([k, v]) => `${k}×${v}`).join('、');
}
async function paintLock() {
  const checks = (await get('kv', 'lockChecks')) || [];
  const rel = checks.filter((c) => c.wasPlaying && c.hiddenSec >= 30);
  if (!rel.length) { $('lockSummary').textContent = '尚無「播放中鎖屏 30 秒以上」的紀錄。'; return; }
  const last = rel[rel.length - 1];
  const verdict = last.ratio >= 0.97 ? '連續播放 ✔' : last.ratio >= 0.5 ? '中途中斷 ⚠' : '鎖屏後停止 ✘';
  $('lockSummary').textContent = `最近一次鎖屏：${fmt(last.hiddenSec)}，播放前進 ${fmt(last.advancedSec)}（預期 ${fmt(last.expectedSec)}）→ ${verdict}${last.online ? '' : '（離線）'}\n累計 ${rel.length} 次鎖屏測試，最長 ${fmt(Math.max(...rel.map((c) => c.hiddenSec)))}。`;
}

/* ---------- T3 resume ---------- */
function saveResume() { if (curSrc && player.currentTime > 0) localStorage.setItem('resume', JSON.stringify({ src: curSrc, pos: player.currentTime, at: Date.now() })); }
function setupResume() {
  const r = JSON.parse(localStorage.getItem('resume') || 'null');
  $('resumeInfo').textContent = r ? `上次：${srcName(r.src)} ${fmt(r.pos)}（${new Date(r.at).toLocaleString('zh-TW')}）` : '尚無紀錄';
  $('btnResume').onclick = async () => {
    const r2 = JSON.parse(localStorage.getItem('resume') || 'null'); if (!r2) return;
    $('srcSel').value = r2.src; if (!(await loadSrc(r2.src))) return;
    player.addEventListener('loadedmetadata', () => { player.currentTime = r2.pos; player.play().catch(() => {}); }, { once: true });
    if (player.readyState >= 1) { player.currentTime = r2.pos; player.play().catch(() => {}); }
    log('T3', 'resume', { pos: Math.round(r2.pos), src: r2.src });
  };
}

/* ---------- T4 import ---------- */
function setupImport() {
  $('fileIn').onchange = async (e) => {
    const files = [...e.target.files]; if (!files.length) return;
    const names = await lessonNames(); let bytes = 0;
    for (const f of files) {
      const n = f.name.replace(/\.(mp3|m4a)$/i, '');
      await put('blobs', 'lesson:' + n, f); if (!names.includes(n)) names.push(n); bytes += f.size;
      log('T4', 'imported', { name: n, bytes: f.size, type: f.type });
    }
    names.sort(); await put('kv', 'lessons', names);
    $('impState').textContent = `已匯入 ${files.length} 個（${(bytes / 1048576).toFixed(1)} MB）`;
    e.target.value = ''; refreshDl();
  };
}

/* ---------- T5 recording ---------- */
let rec = null, recStart = 0, recTimer = null, chunks = [];
function pickMime() {
  if (!('MediaRecorder' in window)) return null;
  for (const m of ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm']) if (MediaRecorder.isTypeSupported?.(m)) return m;
  return '';
}
async function renderRecs() {
  const ks = (await keys('blobs')).filter((k) => String(k).startsWith('rec-')).sort();
  const ul = $('recList'); ul.innerHTML = '';
  for (const k of ks) {
    const b = await get('blobs', k); const li = document.createElement('li');
    const a = document.createElement('audio'); a.controls = true; a.src = URL.createObjectURL(b); a.style.flex = '1'; a.setAttribute('playsinline', '');
    const lab = document.createElement('span'); lab.textContent = new Date(+k.slice(4)).toLocaleTimeString('zh-TW') + ` · ${(b.size / 1024).toFixed(0)}KB`;
    const x = document.createElement('button'); x.textContent = '刪'; x.onclick = async () => { await del('blobs', k); renderRecs(); };
    li.append(lab, a, x); ul.appendChild(li);
  }
  if (!ks.length) ul.innerHTML = '<li class="kv">尚無錄音</li>';
}
function setupRec() {
  const m = pickMime();
  $('recInfo').textContent = m === null ? '此瀏覽器不支援 MediaRecorder。' : `錄音格式：${m || '瀏覽器預設'}`;
  $('btnRec').onclick = async () => {
    if (rec && rec.state === 'recording') { rec.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      chunks = []; rec = new MediaRecorder(stream, m ? { mimeType: m } : undefined);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop()); clearInterval(recTimer);
        const blob = new Blob(chunks, { type: rec.mimeType || m || 'audio/mp4' });
        const key = 'rec-' + Date.now(); await put('blobs', key, blob);
        log('T5', 'saved', { key, bytes: blob.size, sec: Math.round((Date.now() - recStart) / 1000), mime: blob.type, online: navigator.onLine });
        $('btnRec').textContent = '● 開始錄音'; renderRecs();
      };
      rec.start(1000); recStart = Date.now(); $('btnRec').textContent = '■ 停止';
      recTimer = setInterval(() => { $('recClock').textContent = fmt((Date.now() - recStart) / 1000); }, 250);
      log('T5', 'start', { mime: rec.mimeType, online: navigator.onLine });
    } catch (e) { log('T5', 'error', { msg: e.message }); alert('無法錄音：' + e.message); }
  };
  renderRecs();
}

/* ---------- T6 FSRS ---------- */
async function runFsrs() {
  const out = $('fsrsOut');
  try {
    const t0 = performance.now();
    const f = fsrs(generatorParameters({ request_retention: 0.9, enable_fuzz: false }));
    let now = new Date('2026-12-01T08:00:00+08:00');
    // 1) one card always "Good": interval progression
    let card = createEmptyCard(now); const prog = [];
    for (let i = 0; i < 6; i++) { const r = f.next(card, now, Rating.Good); card = r.card; prog.push(Math.round((card.due - now) / 864e5 * 10) / 10); now = card.due; }
    // 2) 50 cards × 10 reviews with mixed ratings
    const pattern = [Rating.Good, Rating.Good, Rating.Hard, Rating.Good, Rating.Again, Rating.Good, Rating.Easy, Rating.Good, Rating.Good, Rating.Hard];
    let reviews = 0; const cards = [];
    for (let c = 0; c < 50; c++) {
      let cd = createEmptyCard(new Date('2026-12-01T08:00:00+08:00')); let t = cd.due;
      for (let i = 0; i < 10; i++) { const r = f.next(cd, t, pattern[(i + c) % pattern.length]); cd = r.card; t = cd.due; reviews++; }
      cards.push(cd);
    }
    const ms = performance.now() - t0;
    await put('kv', 'fsrsCards', JSON.parse(JSON.stringify(cards)));
    const back = await get('kv', 'fsrsCards');
    const res = { ok: true, reviews, ms: +ms.toFixed(1), goodOnlyIntervalsDays: prog, savedAndReadBack: back?.length === 50 };
    out.textContent = `完成 ${reviews} 次排程，耗時 ${res.ms} ms\n一路答「記得」的間隔（天）：${prog.join(' → ')}\n存入並讀回本機：${res.savedAndReadBack ? '成功' : '失敗'}`;
    log('T6', 'result', res);
  } catch (e) { out.textContent = '錯誤：' + e.message; log('T6', 'error', { msg: e.message }); }
}

/* ---------- T7 storage ---------- */
async function storeCheck() {
  const e = await envInfo(); const ks = await keys('blobs');
  const first = (await get('kv', 'firstOpen')) || null;
  $('storeOut').textContent = `已用 ${e.storageUsageMB} MB／上限約 ${e.storageQuotaMB} MB；持久儲存：${e.persisted ? '已核准' : '未核准'}\n本機音檔：${ks.includes('test') ? '測試音檔 ✔' : '測試音檔 ✘'}　課程 ${ks.filter((k) => String(k).startsWith('lesson:')).length} 堂　錄音 ${ks.filter((k) => String(k).startsWith('rec-')).length} 筆\n第一次開啟：${first ? new Date(first).toLocaleString('zh-TW') : '—'}`;
  log('T7', 'check', { usageMB: e.storageUsageMB, persisted: e.persisted, blobs: ks.length, firstOpen: first });
}

/* ---------- export / wipe ---------- */
async function exportAll() {
  const results = {}; for (const id of ['T0', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']) results[id] = (await get('kv', 'result:' + id)) || null;
  const logs = (await all('logs')).slice(-3000);
  const data = { exportedAt: new Date().toISOString(), env: await envInfo(), results, dailySec: (await get('kv', 'daily')) || {}, lessonSec: (await get('kv', 'lessonSec')) || {}, lockChecks: (await get('kv', 'lockChecks')) || [], mediaSessionHits: msHits, logs };
  const name = `phase00-iphone-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '')}.json`;
  const file = new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch (_) {} }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
}
async function wipe() {
  if (!confirm('確定清除所有測試資料（含音檔與錄音）？')) return;
  for (const s of ['logs', 'blobs', 'kv']) await tx(s, 'readwrite', (st) => st.clear());
  localStorage.clear(); location.reload();
}

/* ---------- boot ---------- */
(async function boot() {
  paintNet();
  if (!(await get('kv', 'firstOpen'))) await put('kv', 'firstOpen', Date.now());
  await setupVerdicts(); await setupEnv(); setupPlayer(); setupResume(); setupImport(); setupRec();
  $('btnFsrs').onclick = runFsrs; $('btnStore').onclick = storeCheck;
  $('btnExport').onclick = exportAll; $('btnWipe').onclick = wipe;
  $('btnLog').onclick = () => { $('logView').hidden = !$('logView').hidden; if (!$('logView').hidden) renderLog(); };
  memLog.push(...(await all('logs')).slice(-80));
  refreshDl(); paintLock(); paintToday();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => log('APP', 'sw-registered')).catch((e) => log('APP', 'sw-error', { msg: e.message }));
})();
