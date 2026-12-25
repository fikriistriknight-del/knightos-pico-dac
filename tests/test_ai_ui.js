// Tes Fase 5: perilaku UI AI Center dengan DOM palsu + emulator perangkat (tests/ai_emu.js). BUKAN uji browser/hardware nyata.
'use strict';
const K = require('../ai_center.js');
const { makeClock, makeDevice } = require('./ai_emu.js');
let pass = 0, fail = 0;
const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function build(o) {
  o = o || {};
  const els = {}, clk = makeClock(), dev = makeDevice({ bp: o.bp });
  const style = () => new Proxy({}, { get: (t, k) => t[k], set: (t, k, v) => { t[k] = v; return true; } });
  const $ = (id) => els[id] || (els[id] = { id, textContent: '', disabled: false, value: '0', style: style(), width: 320, height: 110, classes: new Set(),
    classList: { toggle(c, on) { on ? els[id].classes.add(c) : els[id].classes.delete(c); }, add(c) { els[id].classes.add(c); }, remove(c) { els[id].classes.delete(c); }, contains(c) { return els[id].classes.has(c); } },
    getContext: () => new Proxy({}, { get: () => () => {} }) });
  const env = {
    state: Object.assign({ eq: new Array(10).fill(0), sr: 48000, byp: 0, ps: 1, ld: 300, lv: 1, late: 0, und: 0 }, o.state || {}),
    connected: true, visible: true, online: true, sent: [], intervals: [], states: 0
  };
  let ai;
  const sendCmd = (line) => { env.sent.push(line); if (line === 'GET_STATE') { env.states++; return; } if (env.connected) { dev.onLine(line); if (!o.silent) while (dev.replies.length) ai.onLine(dev.replies.shift()); } };
  let iid = 0;
  ai = K.mountUi({ $, getState: () => env.state, sendCmd, isConnected: () => env.connected, isVisible: () => env.visible, online: () => env.online,
    setInterval: (f, ms) => { const id = ++iid; env.intervals.push({ id, f, ms, live: true }); return id; }, clearInterval: (id) => { const x = env.intervals.find((i) => i.id === id); if (x) x.live = false; },
    setTimer: clk.setTimer, clearTimer: clk.clearTimer, rand: () => 200, now: () => new Date(0) });
  return { els, clk, dev, env, ai, $ };
}
const liveIntervals = (e) => e.intervals.filter((i) => i.live);

(async () => {
  // ---- terputus ----
  { const t = build(); t.env.connected = false; t.ai.refresh();
    CHECK(t.els.aiStDevice.textContent === 'TERPUTUS' && t.els.aiBtnApply.disabled && t.els.aiBtnAna.disabled && t.els.aiBtnReset.disabled, 'terputus: status TERPUTUS, semua tombol kirim mati');
    CHECK(/BELUM DIKONFIGURASI/.test(t.els.aiStCloud.textContent) && /tidak ada rekomendasi AI/.test(t.els.aiAsstStatus.textContent) && t.els.aiAsstStatus.textContent.indexOf('TERHUBUNG') < 0, 'Cloud AI tidak berpura-pura aktif'); }

  // ---- connect: PING + sinkron analyzer ----
  { const t = build(); await t.ai.onConnect(); await settle();
    CHECK(t.els.aiStLink.textContent === 'OK' && /Link protokol AI: OK/.test(t.els.aiLog.textContent), 'connect: link OK tercatat');
    CHECK(liveIntervals(t.env).length === 0, 'analyzer default OFF: tidak ada polling');
    CHECK(t.dev.received.length === 3, 'frame saat connect: SYNC, PING, ANA_GET (' + t.dev.received.length + ')'); }

  // ---- Apply / Strength / Restore / Reset ----
  { const t = build(); await t.ai.onConnect(); await settle();
    t.els.aiSld2.value = '20'; t.els.aiSld2.oninput(); t.els.aiSld5.value = '-15'; t.els.aiSld5.oninput();
    CHECK(/Perubahan:/.test(t.els.aiEqDiff.textContent) && /125 Hz 0\.0→\+2\.0/.test(t.els.aiEqDiff.textContent) && /1000 Hz 0\.0→-1\.5/.test(t.els.aiEqDiff.textContent), 'diff: ' + t.els.aiEqDiff.textContent);
    CHECK(!t.els.aiBtnApply.disabled && /boost|preamp/i.test(t.els.aiHeadroom.textContent) === true, 'Apply aktif; saran preamp untuk boost +2 dB');
    await t.els.aiBtnApply.onclick(); await settle();
    CHECK(t.dev.eq.join() === '0,0,20,0,0,-15,0,0,0,0' && t.dev.executed === 1, 'firmware menerima EQ proposal');
    CHECK(/Apply EQ: DITERIMA firmware/.test(t.els.aiLog.textContent) && t.env.states === 1, 'hasil tercatat + GET_STATE dikirim untuk sinkron tab Suara');
    t.env.state.eq = t.dev.eq.slice(); t.ai.refresh();
    CHECK(t.els.aiBtnApply.disabled && /Tidak ada perubahan/.test(t.els.aiEqDiff.textContent), 'setelah sama dengan EQ aktif: Apply mati');
    t.els.aiStrength.value = '50'; t.els.aiStrength.oninput();
    CHECK(t.els.aiStrengthVal.textContent === '50%' && /125 Hz \+2\.0→\+1\.0/.test(t.els.aiEqDiff.textContent) && /1000 Hz -1\.5→-0\.8/.test(t.els.aiEqDiff.textContent), 'strength 50% menskalakan proposal: ' + t.els.aiEqDiff.textContent);
    await t.els.aiBtnApply.onclick(); await settle(); CHECK(t.dev.eq.join() === '0,0,10,0,0,-8,0,0,0,0', 'EQ ter-skala diterapkan (' + t.dev.eq + ')');
    t.env.state.eq = t.dev.eq.slice();
    await t.els.aiBtnRestore.onclick(); await settle(); CHECK(t.dev.eq.join() === '0,0,20,0,0,-15,0,0,0,0', 'Restore mengembalikan EQ sebelumnya');
    await t.els.aiBtnReset.onclick(); await settle(); CHECK(t.dev.eq.every((x) => x === 0), 'Reset EQ = flat'); }

  // ---- Bit-Perfect ----
  { const t = build({ state: { byp: 1 }, bp: true }); await t.ai.onConnect(); await settle();
    t.els.aiSld2.value = '20'; t.els.aiSld2.oninput(); const n = t.dev.received.length;
    CHECK(t.els.aiBtnApply.disabled && t.els.aiBtnReset.disabled && t.els.aiBtnRestore.disabled && t.els.aiBpNote.style.display === 'block' && /Bit-Perfect/.test(t.els.aiBpNote.textContent), 'Bit-Perfect: tombol EQ mati + pesan jelas');
    await t.els.aiBtnApply.onclick(); await t.els.aiBtnReset.onclick(); await t.els.aiBtnRestore.onclick(); await settle();
    CHECK(t.dev.received.length === n && t.dev.executed === 0 && /Bit-Perfect/.test(t.els.aiEqMsg.textContent), 'Bit-Perfect: tidak ada frame EQ terkirim walau handler dipanggil paksa');
    CHECK(/AKTIF/.test(t.els.aiStBp.textContent) && /OFF/.test(t.els.aiStAi.textContent), 'status Bit-Perfect tampil'); }
  // firmware BP aktif tapi state PWA belum tahu -> NACK 8 ditampilkan jujur
  { const t = build({ bp: true }); await t.ai.onConnect(); await settle(); t.els.aiSld2.value = '20'; t.els.aiSld2.oninput();
    await t.els.aiBtnApply.onclick(); await settle();
    CHECK(/DITOLAK firmware.*Bit-Perfect/.test(t.els.aiLog.textContent) && t.dev.executed === 0, 'NACK 8 dari firmware dicatat sebagai ditolak'); }

  // ---- Manual Override ----
  { const t = build(); await t.ai.onConnect(); await settle(); t.els.aiSld2.value = '20'; t.els.aiSld2.oninput();
    t.els.aiBtnLock.onclick(); const n = t.dev.received.length;
    CHECK(t.els.aiBtnApply.disabled && /OVERRIDE: ON/.test(t.els.aiBtnLock.textContent) && !t.els.aiBtnReset.disabled && !t.els.aiBtnRestore.disabled, 'Manual Override: Apply mati; Reset/Restore tetap ada');
    await t.els.aiBtnApply.onclick(); await settle(); CHECK(t.dev.received.length === n && t.dev.executed === 0, 'Manual Override: Apply dipaksa tidak mengirim frame');
    t.els.aiBtnLock.onclick(); CHECK(!t.els.aiBtnApply.disabled, 'Override OFF: Apply kembali'); }

  // ---- salin EQ aktif (dibatasi kebijakan, jujur) ----
  { const t = build({ state: { eq: [100, -80, 5, 0, 0, 0, 0, 0, 0, 0] } }); await t.ai.onConnect(); await settle();
    t.els.aiBtnCopy.onclick();
    CHECK(/2 band EQ saat ini dibatasi/.test(t.els.aiEqMsg.textContent) === true || /dibatasi/.test(t.els.aiEqMsg.textContent), 'salin: pesan pembatasan: ' + t.els.aiEqMsg.textContent);
    CHECK(t.els.aiSld0.value === '30' && t.els.aiSld1.value === '-30' && t.els.aiSld2.value === '5', 'slider proposal terisi & dijepit ke ±3 dB'); }

  // ---- offline ----
  { const t = build(); t.env.online = false; await t.ai.onConnect(); await settle();
    CHECK(t.els.aiStNet.textContent === 'OFFLINE' && t.els.aiStCloud.textContent === 'OFFLINE' && !t.els.aiBtnLock.disabled, 'internet putus: status OFFLINE');
    t.els.aiSld2.value = '10'; t.els.aiSld2.oninput(); CHECK(!t.els.aiBtnApply.disabled, 'internet putus: EQ AI Center via USB tetap berfungsi (tidak bergantung internet)'); }

  // ---- analyzer: nyala, polling, tampilan, auto-off, putus ----
  { const t = build(); await t.ai.onConnect(); await settle();
    await t.els.aiBtnAna.onclick(); await settle();
    CHECK(liveIntervals(t.env).length === 1 && t.els.aiBtnAna.textContent === 'ON', 'analyzer ON: tepat satu timer polling');
    CHECK(liveIntervals(t.env)[0].ms === 200, 'interval polling 200 ms');
    CHECK(t.els.aiAnaStatus.textContent === 'AKTIF' && /dB/.test(t.els.aiAnaRms.textContent) && /CLIPPING/.test(t.els.aiAnaClip.textContent) && t.els.aiBarBass.style.width === '39%', 'nilai analyzer tampil (bass bar ' + t.els.aiBarBass.style.width + ')');
    t.els.aiAnaInt.value = '100'; await t.els.aiAnaInt.onchange(); await settle(); await settle();
    CHECK(liveIntervals(t.env).length === 1 && liveIntervals(t.env)[0].ms === 150, 'ganti interval: timer diganti (tidak bocor), polling >= 150 ms');
    const n = t.dev.received.length; t.env.visible = false; await t.ai._pollOnce(); await settle(); CHECK(t.dev.received.length === n, 'tab tersembunyi: tidak ada polling USB');
    t.env.visible = true;
    // firmware mematikan analyzer sendiri
    t.dev.onLine = ((orig) => (line) => { orig(line); })(t.dev.onLine);
    const origOn = t.dev.onLine; t.dev.onLine = (line) => { const b = K.decode(K.fromHex(line.slice(3))); if (b.cmd === K.CMD.ANA_GET) { const fr = K.encode(K.CMD.ANA_DATA, b.seq, [0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); t.dev.started = true; t.dev.lastSeq = b.seq; t.dev.replies.push(K.toLine(fr)); } else origOn(line); };
    await t.ai._pollOnce(); await settle();
    CHECK(liveIntervals(t.env).length === 0 && /OTOMATIS/.test(t.els.aiAnaStatus.textContent) && /dimatikan otomatis/.test(t.els.aiLog.textContent) && t.els.aiBtnAna.textContent === 'OFF', 'auto-off firmware: polling berhenti & pengguna diberi tahu (tidak dinyalakan lagi otomatis)'); }
  { const t = build(); await t.ai.onConnect(); await settle(); await t.els.aiBtnAna.onclick(); await settle();
    t.env.connected = false; t.ai.onDisconnect(); await settle();
    CHECK(liveIntervals(t.env).length === 0 && t.els.aiStDevice.textContent === 'TERPUTUS' && t.els.aiAnaStatus.textContent === 'TIDAK AKTIF', 'putus USB: polling berhenti, data analyzer dibuang'); }
  { // firmware berhenti membalas -> polling berhenti setelah 3 kegagalan (tanpa membanjiri USB)
    const t = build({ silent: true }); t.env.connected = true; t.ai.client.setConnected(true);
    // sesi disiapkan manual: balas SYNC/PING/ANA_CFG lalu diam
    const pump = () => { while (t.dev.replies.length) t.ai.onLine(t.dev.replies.shift()); };
    const pc = t.ai.onConnect(); pump(); await settle(); pump(); await settle(); pump(); await settle(); await pc; await settle();
    t.ai.ui.linkOk = true; t.ai.refresh();
    const pa = t.els.aiBtnAna.onclick(); await settle(); pump(); await settle(); pump(); await settle(); await pa; await settle();
    CHECK(liveIntervals(t.env).length === 1, 'analyzer ON (balasan manual)');
    t.dev.dropReplies = 1e9;   // firmware diam
    for (let k = 0; k < 3; k++) { const p = t.ai._pollOnce(); for (let i = 0; i < 6; i++) { await settle(); t.clk.advance(300); } await p; await settle(); }
    CHECK(liveIntervals(t.env).length === 0 && /Polling analyzer berhenti/.test(t.els.aiLog.textContent), 'tiga polling gagal -> polling berhenti + dicatat'); }

  console.log('test_ai_ui: ' + pass + ' lolos, ' + fail + ' gagal');
  process.exit(fail ? 1 : 0);
})();
