// Tes Fase 7: klien Cloud AI (assistant.js) + UI dengan DOM palsu. BUKAN uji browser/jaringan nyata.
'use strict';
const A = require('../assistant.js'); const K = require('../ai_center.js');
const { makeClock, makeDevice } = require('./ai_emu.js');
let pass = 0, fail = 0, finished = false;
// Jika proses berakhir sebelum ringkasan (promise menggantung), itu KEGAGALAN, bukan lolos diam-diam.
process.on('exit', (c) => { if (!finished) { console.log('  GAGAL: tes berhenti sebelum selesai (promise menggantung); lolos sementara=' + pass); process.exitCode = 1; } }); const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } if (process.env.TRACE) console.log('   ok? ' + !!c + ' ' + m); };
const policy = K.makePolicy();
const okResp = (o) => Object.assign({ ok: true, v: 1, intent: 'eq_proposal', gains: [10, 5, 0, 0, 0, 0, 0, 0, -5, -10], explanation: 'Bass sedikit naik.' }, o || {});

// ---- validateUrl ----
CHECK(A.validateUrl('https://example.com/').ok && A.validateUrl('https://example.com/').base === 'https://example.com', 'https ok');
CHECK(!A.validateUrl('http://example.com').ok, 'http non-lokal ditolak');
CHECK(A.validateUrl('http://localhost:8787').ok && A.validateUrl('http://127.0.0.1:8787').ok, 'http lokal ok');
CHECK(!A.validateUrl('https://u:p@example.com').ok, 'kredensial di URL ditolak');
CHECK(!A.validateUrl('javascript:alert(1)').ok && !A.validateUrl('').ok && !A.validateUrl(5).ok && !A.validateUrl('x'.repeat(300)).ok, 'URL sampah ditolak');

// ---- validateResponse (ketat) ----
CHECK(A.validateResponse(okResp(), policy).ok, 'respons valid');
const bad = (o, why) => CHECK(!A.validateResponse(o, policy).ok, 'ditolak: ' + why);
bad(null, 'null'); bad([], 'array'); bad(okResp({ ok: false }), 'ok=false'); bad(okResp({ v: 2 }), 'versi');
bad(okResp({ extra: 'rm -rf' }), 'field tak dikenal'); bad(okResp({ intent: 'run_command' }), 'intent asing');
bad(okResp({ gains: [1, 2, 3] }), 'gains 3 nilai'); bad(okResp({ gains: [10, 5, 0, 0, 0, 0, 0, 0, -5, 31] }), 'band 31 (3,1 dB) melewati batas');
bad(okResp({ gains: [10, 5, 0, 0, 0, 0, 0, 0, -5, -31] }), '-3,1 dB'); bad(okResp({ gains: [1.5, 0, 0, 0, 0, 0, 0, 0, 0, 0] }), 'bukan integer');
bad(okResp({ gains: ['3', 0, 0, 0, 0, 0, 0, 0, 0, 0] }), 'string'); bad(okResp({ explanation: '' }), 'penjelasan kosong');
bad(okResp({ explanation: 'x'.repeat(401) }), 'penjelasan panjang'); bad(okResp({ explanation: '<script>x</script>' }), 'tag HTML');
bad(okResp({ intent: 'explain_only', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }), 'explain_only tidak boleh membawa gains');
CHECK(A.validateResponse(okResp({ intent: 'explain_only', gains: null }), policy).ok, 'explain_only gains null ok');
CHECK(A.validateResponse(okResp({ gains: [30, 30, 30, 30, 30, 30, 30, 30, 30, 30] }), policy).ok, 'tepat di batas ±3,0 ok');
const strictPol = K.makePolicy({ maxAbs: 20, maxBoost: 10 });
CHECK(!A.validateResponse(okResp({ gains: [11, 0, 0, 0, 0, 0, 0, 0, 0, 0] }), strictPol).ok, 'kebijakan terkonfigurasi dipatuhi (boost 1,1 > 1,0)');
// fuzz: gains acak di luar batas tidak pernah lolos
let leak = 0, r = 12345; const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let i = 0; i < 20000; i++) { const g = Array.from({ length: 10 }, () => Math.round((rnd() - 0.5) * 200)); const v = A.validateResponse(okResp({ gains: g }), policy); if (v.ok && g.some((x) => Math.abs(x) > 30 || x > 30)) leak++; }
CHECK(leak === 0, 'fuzz 20000: 0 gains di luar kebijakan lolos');

// ---- buildRequest: konteks minimum ----
const ana = { enabled: true, valid: true, rmsDb: -18, peakDb: -3, bass: 50, mid: 30, treble: 20, corr: 0.5, clipFlag: false, clipFrames: 0 };
const req = A.buildRequest('bass lebih dalam', { sr: 48000, byp: 0, eq: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], name: 'RAHASIA' }, ana, { bass: 1, mid: 0, treble: -1, name: 'IEM-RAHASIA', notes: 'x' }, policy);
const js = JSON.stringify(req);
CHECK(!/RAHASIA|notes|name/.test(js), 'tidak ada nama/catatan di permintaan');
CHECK(req.v === 1 && req.context.eq.length === 10 && req.context.ana.bassPct === 50 && req.context.pref.bass === 1, 'bentuk konteks');
CHECK(A.buildRequest('x', { sr: 1, eq: [] }, null, null, policy).context.sr === 48000 && A.buildRequest('x', {}, null, null, policy).context.ana === null, 'default aman, ana null');
CHECK(A.buildRequest('y'.repeat(500), {}, null, null, policy).instruction.length === 300, 'instruksi dipotong 300');
CHECK(A.buildRequest('x', {}, { enabled: true, valid: true, rmsDb: -Infinity, peakDb: -Infinity, bass: 0, mid: 0, treble: 0, corr: 0 }, null, policy).context.ana.rmsDb === -150, '-Infinity dibatasi (JSON tidak menjadi null)');
CHECK(js.length < 400, 'permintaan ringkas (' + js.length + ' B)');

// ---- klien: fetch palsu ----
function mkClient(handler) {
  const clk = makeClock(); const calls = [];
  const f = (url, init) => { calls.push({ url, init }); return handler(url, init, clk); };
  return { calls, clk, c: A.createCloudClient({ fetch: f, setTimer: clk.setTimer, clearTimer: clk.clearTimer }) };
}
const jres = (code, obj) => Promise.resolve({ status: code, json: () => Promise.resolve(obj) });
(async () => {
  { const t = mkClient(() => jres(200, { ok: true, service: 'knight-dac-cloud-ai', v: 1, keyConfigured: true })); const h = await t.c.health('https://b');
    CHECK(h.status === 'connected', 'health ok -> connected'); CHECK(t.calls[0].init.credentials === 'omit' && t.calls[0].init.cache === 'no-store', 'tanpa kredensial/cache'); }
  { const t = mkClient(() => jres(200, { ok: true, service: 'knight-dac-cloud-ai', v: 1, keyConfigured: false })); CHECK((await t.c.health('https://b')).status === 'error', 'kunci belum dipasang -> error (bukan connected)'); }
  { const t = mkClient(() => jres(200, { ok: true, service: 'lain' })); CHECK((await t.c.health('https://b')).status === 'error', 'layanan salah -> error'); }
  { const t = mkClient(() => jres(500, null)); CHECK((await t.c.health('https://b')).status === 'error', 'HTTP 500 -> error'); }
  { const t = mkClient(() => Promise.reject(new Error('net'))); CHECK((await t.c.health('https://b')).status === 'offline', 'jaringan putus -> offline'); }
  { const t = mkClient((u, i) => new Promise((_, rej) => { if (i.signal) i.signal.addEventListener('abort', () => rej(new Error('abort'))); }));
    const p = t.c.health('https://b'); await Promise.resolve(); t.clk.advance(A.HEALTH_TIMEOUT_MS + 1); const h = await p;
    CHECK(h.status === 'error' && /timeout/.test(h.detail), 'health timeout -> error timeout'); }
  { const t = mkClient(() => jres(200, okResp())); const r = await t.c.recommend('https://b', req, policy);
    CHECK(r.ok && r.gains.length === 10, 'recommend ok'); CHECK(t.calls[0].init.method === 'POST' && t.calls[0].url === 'https://b/v1/recommend', 'POST ke /v1/recommend');
    CHECK(!/key|authorization/i.test(JSON.stringify(t.calls[0].init)), 'tidak ada kunci/otorisasi di permintaan klien'); }
  { const t = mkClient(() => jres(200, okResp({ gains: [99, 0, 0, 0, 0, 0, 0, 0, 0, 0] }))); const r = await t.c.recommend('https://b', req, policy); CHECK(!r.ok && r.reason === 'invalid', 'respons melewati batas ditolak klien'); }
  { const t = mkClient(() => jres(200, 'bukan objek')); const r = await t.c.recommend('https://b', req, policy); CHECK(!r.ok && r.reason === 'invalid', 'respons bukan objek ditolak'); }
  { const t = mkClient(() => Promise.resolve({ status: 200, json: () => Promise.reject(new Error('bad json')) })); const r = await t.c.recommend('https://b', req, policy); CHECK(!r.ok, 'JSON rusak ditolak'); }
  for (const code of [400, 429, 502, 503, 504]) { const t = mkClient(() => jres(code, { ok: false, error: 'x' })); const r = await t.c.recommend('https://b', req, policy); CHECK(!r.ok && r.reason === 'http' && r.text.includes(String(code)), 'HTTP ' + code + ' dilaporkan jujur'); }
  { const t = mkClient(() => Promise.reject(new Error('net'))); const r = await t.c.recommend('https://b', req, policy); CHECK(!r.ok && r.reason === 'offline', 'recommend offline'); }
  { const t = mkClient((u, i) => new Promise((_, rej) => { if (i.signal) i.signal.addEventListener('abort', () => rej(new Error('abort'))); }));
    const p = t.c.recommend('https://b', req, policy); await Promise.resolve(); t.clk.advance(A.RECOMMEND_TIMEOUT_MS + 1); const r = await p; CHECK(!r.ok && r.reason === 'timeout', 'recommend timeout'); }

  // ---- v0.7.1: token akses ----
  CHECK(A.validateToken('abcDEF123-_.~').ok && A.validateToken('  spasi-tepi  ').token === 'spasi-tepi', 'token valid (ASCII tercetak), spasi tepi dipangkas');
  CHECK(!A.validateToken('').ok && !A.validateToken('   ').ok && !A.validateToken(null).ok && !A.validateToken(5).ok, 'token kosong/bukan string ditolak');
  CHECK(!A.validateToken('ada spasi').ok && !A.validateToken('baris\nbaru').ok && !A.validateToken('t\u00e9k').ok && !A.validateToken('x'.repeat(201)).ok && A.validateToken('x'.repeat(200)).ok, 'token: spasi/CR-LF/non-ASCII/terlalu panjang ditolak, 200 ok');
  { const t = mkClient(() => jres(200, okResp())); const r = await t.c.recommend('https://b', req, policy, 'rahasia-token-1');
    CHECK(r.ok && t.calls[0].init.headers.authorization === 'Bearer rahasia-token-1', 'recommend mengirim Authorization: Bearer <token>');
    CHECK(!t.calls[0].url.includes('rahasia-token-1') && !t.calls[0].init.body.includes('rahasia-token-1'), 'token TIDAK ada di URL maupun body'); }
  { const t = mkClient(() => jres(200, okResp())); await t.c.recommend('https://b', req, policy);
    CHECK(!('authorization' in t.calls[0].init.headers), 'tanpa token: tidak ada header Authorization'); }
  { const t = mkClient(() => jres(200, { ok: true, service: 'knight-dac-cloud-ai', v: 1, keyConfigured: true })); await t.c.health('https://b');
    CHECK(!t.calls[0].init.headers, 'health tanpa argumen token tidak membawa header apa pun'); }
  // v0.7.1: backend hanya melapor keyConfigured kepada pemegang token -> klien mengirim token ke /health bila sudah diisi
  { const t = mkClient(() => jres(200, { ok: true, service: 'knight-dac-cloud-ai', v: 1, keyConfigured: true })); const h = await t.c.health('https://b', 'rahasia-token-1');
    CHECK(h.status === 'connected' && t.calls[0].init.headers.authorization === 'Bearer rahasia-token-1', 'health dengan token: header Authorization Bearer');
    CHECK(!t.calls[0].url.includes('rahasia-token-1') && t.calls[0].init.method === 'GET' && !t.calls[0].init.body, 'token health TIDAK di URL/body'); }
  { const t = mkClient(() => jres(200, { ok: true, service: 'knight-dac-cloud-ai', v: 1 })); const h = await t.c.health('https://b');
    CHECK(h.status === 'connected' && /belum diverifikasi/.test(h.detail), 'health tanpa keyConfigured (tanpa token/token salah): connected tetapi dinyatakan belum terverifikasi, bukan galat'); }
  { const t = mkClient(() => jres(200, { ok: true, service: 'knight-dac-cloud-ai', v: 1, keyConfigured: false })); const h = await t.c.health('https://b', 'tok-valid-12345');
    CHECK(h.status === 'error' && /kunci API belum dipasang/.test(h.detail), 'keyConfigured false (token valid) -> error jelas'); }
  { const t = mkClient(() => jres(401, { ok: false, error: 'token_salah_atau_tidak_ada' })); const r = await t.c.recommend('https://b', req, policy, 'salah');
    CHECK(!r.ok && r.reason === 'http' && r.status === 401 && /Token akses/.test(r.text) && r.text.includes('401') && !r.text.includes('salah)'), '401 dilaporkan jujur sebagai masalah token'); }

  // ---- laporan lokal ----
  CHECK(/MATI/.test(A.localClipReport(null)) && /MATI/.test(A.localClipReport({ enabled: false })), 'clip: analyzer mati dilaporkan');
  CHECK(/CLIPPING terdeteksi/.test(A.localClipReport({ enabled: true, valid: true, clipFlag: true, clipFrames: 3, peakDb: -0.1 })) && /tidak ada clipping/.test(A.localClipReport({ enabled: true, valid: true, clipFlag: false, clipFrames: 0, peakDb: -6 })), 'clip: terdeteksi / tidak');
  CHECK(/Bit-Perfect AKTIF/.test(A.localDspReport({ byp: 1, sr: 96000, ps: 3 })) && /DSP DIBYPASS/.test(A.localDspReport({ byp: 1, sr: 96000, ps: 3 })) && /LOKAL \(bukan AI\)/.test(A.localDspReport({})), 'dsp: laporan lokal jujur');

  // ---- UI dengan DOM palsu + AI Center asli ----
  function build(o) {
    o = o || {}; const els = {}, clk = makeClock(), dev = makeDevice({ bp: o.bp }); const store = {}, sec = {};
    const $ = (id) => els[id] || (els[id] = { id, textContent: '', disabled: false, value: '0', style: {}, width: 320, height: 110, classes: new Set(),
      classList: { toggle(c, on) { on ? els[id].classes.add(c) : els[id].classes.delete(c); }, add(c) { els[id].classes.add(c); }, remove(c) { els[id].classes.delete(c); }, contains: (c) => els[id].classes.has(c) },
      getContext: () => new Proxy({}, { get: () => () => {} }) });
    const env = { state: Object.assign({ eq: new Array(10).fill(0), sr: 48000, byp: 0, ps: 1, ld: 300, lv: 1 }, o.state || {}), connected: true, online: true, sent: [], fetches: [] };
    const sendCmd = (line) => { env.sent.push(line); if (line === 'GET_STATE') return; if (env.connected) { dev.onLine(line); while (dev.replies.length) ai.onLine(dev.replies.shift()); } };
    const ai = K.mountUi({ $, getState: () => env.state, sendCmd, isConnected: () => env.connected, isVisible: () => true, online: () => env.online, setInterval: () => 1, clearInterval: () => {}, setTimer: clk.setTimer, clearTimer: clk.clearTimer, rand: () => 200, now: () => new Date(0) });
    const fetchImpl = o.fetch || (() => jres(200, okResp()));
    const asst = A.mountAssistant({ $, ai, getState: () => env.state, storage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } }, secretStorage: { getItem: (k) => sec[k] || null, setItem: (k, v) => { sec[k] = v; } }, online: () => env.online,
      fetch: (u, i) => { env.fetches.push({ u, i }); return fetchImpl(u, i); }, setTimer: clk.setTimer, clearTimer: clk.clearTimer, getPrefs: () => ({ bass: 1, mid: 0, treble: 0 }) });
    $('aiAsstToken').value = (o.token === undefined) ? 'tok-uji-1234567890' : o.token;   // v0.7.1: token eksplisit (dulu nilai bawaan DOM palsu '0' meloloskan tes)
    ['aiAsstIn', 'aiAsstUrl', 'aiAsstReply', 'aiAsstRec', 'aiAsstBtnSend', 'aiAsstBtnCheck', 'aiAsstBtnPreview', 'aiAsstBtnClip', 'aiAsstBtnDsp', 'aiStCloud', 'aiStAi', 'aiBtnApply', 'aiSld0', 'aiSld9'].forEach((i) => $(i));
    return { els, env, ai, asst, store, sec, $ };
  }
  const health = () => jres(200, { ok: true, service: 'knight-dac-cloud-ai', v: 1, keyConfigured: true });
  const router = (rec) => (u) => u.endsWith('/health') ? health() : jres(200, rec || okResp());
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

  { const t = build(); await t.ai.onConnect(); await settle();
    CHECK(/BELUM DIKONFIGURASI/.test(t.els.aiStCloud.textContent), 'awal: cloud BELUM DIKONFIGURASI');
    t.els.aiAsstIn.value = 'bass lebih dalam'; await t.els.aiAsstBtnSend.onclick(); await settle();
    CHECK(t.env.fetches.length === 0, 'tanpa koneksi: TIDAK ada request jaringan');
    CHECK(/tidak ada rekomendasi AI yang dibuat/.test(t.els.aiAsstReply.textContent) && t.els.aiAsstRec.textContent === 'TIDAK ADA', 'tanpa koneksi: tidak ada rekomendasi palsu'); }
  { const t = build({ fetch: router() }); await t.ai.onConnect(); await settle();
    t.els.aiAsstUrl.value = 'http://example.com'; await t.els.aiAsstBtnCheck.onclick(); await settle();
    CHECK(/ERROR/.test(t.els.aiStCloud.textContent) && t.env.fetches.length === 0, 'URL http non-lokal: ERROR dan tidak ada request');
    t.els.aiAsstUrl.value = 'https://backend.example'; await t.els.aiAsstBtnCheck.onclick(); await settle();
    CHECK(t.els.aiStCloud.textContent === 'TERHUBUNG' && /AKTIF/.test(t.els.aiStAi.textContent), 'health ok: TERHUBUNG, AI AKTIF');
    CHECK(t.store['knightdac.cloud.url'] === 'https://backend.example', 'hanya URL disimpan (bukan kunci)');
    const eqBefore = t.env.sent.length;
    t.els.aiAsstIn.value = 'bass lebih dalam'; await t.els.aiAsstBtnSend.onclick(); await settle();
    CHECK(/Bass sedikit naik/.test(t.els.aiAsstReply.textContent) && /Perubahan EQ \(belum diterapkan\)/.test(t.els.aiAsstRec.textContent), 'rekomendasi ditampilkan sebagai BELUM diterapkan');
    CHECK(t.env.sent.length === eqBefore, 'rekomendasi TIDAK mengirim apa pun ke perangkat');
    CHECK(!t.els.aiAsstBtnPreview.disabled, 'tombol pratinjau aktif');
    const sentBefore = t.env.sent.length; t.els.aiAsstBtnPreview.onclick(); await settle();
    CHECK(t.els.aiSld0.value === '10' && t.els.aiSld9.value === '-10', 'pratinjau mengisi slider EQ AI');
    CHECK(t.env.sent.length === sentBefore, 'pratinjau tidak mengirim ke perangkat (Apply tetap manual)');
    const body = JSON.parse(t.env.fetches[t.env.fetches.length - 1].i.body);
    CHECK(body.context.pref.bass === 1 && !/name|notes/.test(JSON.stringify(body)), 'body request: pref ikut, tanpa nama/catatan'); }
  { const t = build({ fetch: router(okResp({ gains: [99, 0, 0, 0, 0, 0, 0, 0, 0, 0] })), state: { byp: 1 } }); await t.ai.onConnect(); await settle();
    t.els.aiAsstUrl.value = 'https://b'; await t.els.aiAsstBtnCheck.onclick(); await settle();
    t.els.aiAsstIn.value = 'x'; await t.els.aiAsstBtnSend.onclick(); await settle();
    CHECK(/ditolak aplikasi/.test(t.els.aiAsstReply.textContent) && t.els.aiAsstBtnPreview.disabled, 'respons di luar batas: ditolak, tanpa pratinjau'); }
  { const t = build({ fetch: router(okResp({ gains: [10, 0, 0, 0, 0, 0, 0, 0, 0, 0] })), state: { byp: 1 } }); await t.ai.onConnect(); await settle();
    t.els.aiAsstUrl.value = 'https://b'; await t.els.aiAsstBtnCheck.onclick(); await settle();
    t.els.aiAsstIn.value = 'x'; await t.els.aiAsstBtnSend.onclick(); await settle();
    CHECK(/Bit-Perfect AKTIF: EQ belum dapat diterapkan/.test(t.els.aiAsstRec.textContent) && t.els.aiBtnApply.disabled, 'Bit-Perfect: dinyatakan belum bisa diterapkan; Apply terkunci'); }
  { const t = build({ fetch: router() }); await t.ai.onConnect(); await settle();
    t.els.aiAsstUrl.value = 'https://b'; await t.els.aiAsstBtnCheck.onclick(); await settle();
    t.env.online = false; t.ai.refresh();
    CHECK(t.els.aiStCloud.textContent === 'OFFLINE' && !/AKTIF/.test(t.els.aiStAi.textContent) && /OFF/.test(t.els.aiStAi.textContent), 'internet putus: cloud OFFLINE, AI tidak tampil aktif');
    const n = t.env.fetches.length; t.els.aiAsstIn.value = 'x'; await t.els.aiAsstBtnSend.onclick(); await settle();
    CHECK(t.env.fetches.length === n, 'offline: tidak ada request'); }
  { const t = build({ fetch: (u) => u.endsWith('/health') ? health() : Promise.reject(new Error('net')) }); await t.ai.onConnect(); await settle();
    t.els.aiAsstUrl.value = 'https://b'; await t.els.aiAsstBtnCheck.onclick(); await settle();
    t.els.aiAsstIn.value = 'x'; await t.els.aiAsstBtnSend.onclick(); await settle();
    CHECK(/tidak terjangkau/.test(t.els.aiAsstReply.textContent) && t.els.aiStCloud.textContent === 'OFFLINE', 'putus saat request: dilaporkan, status turun ke OFFLINE'); }
  { const t = build({ fetch: router() }); await t.ai.onConnect(); await settle();
    t.els.aiAsstBtnDsp.onclick(); CHECK(/LOKAL \(bukan AI\)/.test(t.els.aiAsstReply.textContent), 'kondisi DSP lokal tersedia tanpa cloud');
    t.els.aiAsstBtnClip.onclick(); CHECK(/MATI/.test(t.els.aiAsstReply.textContent), 'cek clipping lokal tersedia tanpa cloud'); }
  // ---- v0.7.1: token di UI ----
  { const t = build({ fetch: router() }); await t.ai.onConnect(); await settle();
    t.els.aiAsstUrl.value = 'https://b'; await t.els.aiAsstBtnCheck.onclick(); await settle();
    t.els.aiAsstIn.value = 'x'; await t.els.aiAsstBtnSend.onclick(); await settle();
    const f = t.env.fetches[t.env.fetches.length - 1];
    CHECK(f.u.endsWith('/v1/recommend') && f.i.headers.authorization === 'Bearer tok-uji-1234567890', 'UI: token dikirim sebagai Bearer');
    CHECK(t.sec['knightdac.cloud.token'] === 'tok-uji-1234567890', 'UI: token disimpan hanya di secretStorage (sesi)');
    CHECK(!Object.values(t.store).some((v) => String(v).includes('tok-uji')), 'UI: token TIDAK masuk storage permanen (localStorage)');
    CHECK(!t.els.aiAsstReply.textContent.includes('tok-uji') && !t.els.aiAsstRec.textContent.includes('tok-uji'), 'UI: token tidak ditampilkan balik'); }
  { const t = build({ fetch: router(), token: '' }); await t.ai.onConnect(); await settle();
    t.els.aiAsstUrl.value = 'https://b'; await t.els.aiAsstBtnCheck.onclick(); await settle();
    const n = t.env.fetches.length; t.els.aiAsstIn.value = 'x'; await t.els.aiAsstBtnSend.onclick(); await settle();
    CHECK(t.env.fetches.length === n && /Isi token akses/.test(t.els.aiAsstReply.textContent) && t.els.aiAsstRec.textContent === 'TIDAK ADA', 'UI: token kosong -> tidak ada request, pesan jelas'); }
  { const t = build({ fetch: router(), token: 'ada spasi' }); await t.ai.onConnect(); await settle();
    t.els.aiAsstUrl.value = 'https://b'; await t.els.aiAsstBtnCheck.onclick(); await settle();
    const n = t.env.fetches.length; t.els.aiAsstIn.value = 'x'; await t.els.aiAsstBtnSend.onclick(); await settle();
    CHECK(t.env.fetches.length === n && /Token tidak valid/.test(t.els.aiAsstReply.textContent), 'UI: token tak valid -> tidak ada request'); }
  { const t = build({ fetch: (u) => u.endsWith('/health') ? health() : jres(401, { ok: false, error: 'token_salah_atau_tidak_ada' }) }); await t.ai.onConnect(); await settle();
    t.els.aiAsstUrl.value = 'https://b'; await t.els.aiAsstBtnCheck.onclick(); await settle();
    t.els.aiAsstIn.value = 'x'; await t.els.aiAsstBtnSend.onclick(); await settle();
    CHECK(/Token akses Cloud AI salah/.test(t.els.aiAsstReply.textContent) && t.els.aiAsstRec.textContent === 'TIDAK ADA' && !t.els.aiAsstBtnSend.disabled, 'UI: 401 -> pesan token, tidak ada rekomendasi, tombol kirim aktif lagi'); }
  { const t = build({ fetch: router() }); t.sec['knightdac.cloud.token'] = 'tersimpan-sesi-12345'; t.$('aiAsstToken').value = '';
    // pemasangan ulang membaca token sesi tersimpan
    const els2 = t.els; const A2 = A.mountAssistant({ $: t.$, ai: t.ai, getState: () => t.env.state, storage: { getItem: () => null, setItem() {} }, secretStorage: { getItem: (k) => t.sec[k] || null, setItem() {} }, online: () => true, fetch: () => jres(200, {}), setTimer: () => 1, clearTimer() {} });
    CHECK(els2.aiAsstToken.value === 'tersimpan-sesi-12345' && A2, 'UI: token sesi dimuat saat pemasangan'); }
  finished = true; console.log('test_assistant: ' + pass + ' lolos, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
})();
