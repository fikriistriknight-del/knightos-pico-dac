// Tes Fase 6: UI Profil IEM (mountProfileUi) + integrasi dengan AI Center (mountUi) dan emulator perangkat. DOM palsu.
// BUKAN uji browser/hardware: layar HP, WebUSB nyata, localStorage nyata BELUM diuji.
'use strict';
const K = require('../ai_center.js');
const P = require('../iem_profile.js');
const { makeClock, makeDevice } = require('./ai_emu.js');
let pass = 0, fail = 0;
const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const curve = (fn, n, f0, f1) => Array.from({ length: n }, (_, i) => { const f = f0 * Math.pow(f1 / f0, i / (n - 1)); return f.toFixed(2) + ', ' + fn(f).toFixed(3); }).join('\n');

function memStorage() { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => m.delete(k) }; }

function build(o) {
  o = o || {};
  const els = {}, clk = makeClock(), dev = makeDevice({ bp: o.bp });
  const style = () => new Proxy({}, { get: (t, k) => t[k], set: (t, k, v) => { t[k] = v; return true; } });
  const $ = (id) => els[id] || (els[id] = { id, textContent: '', disabled: false, value: '', checked: false, style: style(), width: 320, height: 110, children: [], classes: new Set(),
    appendChild(c) { this.children.push(c); }, set innerHTML(v) { this.children = []; }, get innerHTML() { return ''; },
    classList: { toggle(c, on) { on ? els[id].classes.add(c) : els[id].classes.delete(c); }, add(c) { els[id].classes.add(c); }, remove(c) { els[id].classes.delete(c); }, contains(c) { return els[id].classes.has(c); } },
    getContext: () => new Proxy({}, { get: () => () => {} }) });
  const env = { state: Object.assign({ eq: new Array(10).fill(0), sr: 48000, byp: 0, ps: 1, ld: 300, lv: 1, late: 0, und: 0, preEn: 0, pre: 0 }, o.state || {}), connected: o.connected !== false, sent: [], states: 0 };
  let ai;
  const sendCmd = (line) => { env.sent.push(line); if (line === 'GET_STATE') { env.states++; return; } if (!line.startsWith('AI:')) return; if (env.connected) { dev.onLine(line); while (dev.replies.length) ai.onLine(dev.replies.shift()); } };
  ai = K.mountUi({ $, getState: () => env.state, sendCmd, isConnected: () => env.connected, isVisible: () => true, online: () => true,
    setInterval: () => 1, clearInterval: () => {}, setTimer: clk.setTimer, clearTimer: clk.clearTimer, rand: () => 200, now: () => new Date(0) });
  const storage = o.storage || memStorage();
  const prof = P.mountProfileUi({ $, storage, getState: () => env.state, setProposal: ai.setProposal, applyPreamp: ai.applyPreamp, getPolicy: ai.getPolicy, createOption: (v, t) => ({ value: v, text: t }), now: () => 1000 });
  return { els, clk, dev, env, ai, prof, $, storage };
}
const fill = (t, v) => { Object.keys(v).forEach((k) => { t.els[k].value = v[k]; if (t.els[k].oninput) t.els[k].oninput(); }); };

(async () => {
  // ---- awal: tanpa profil ----
  { const t = build(); await t.ai.onConnect(); await settle();
    CHECK(t.els.aiProfActive.textContent === 'Profil aktif: tidak ada' && t.els.aiProfBtnDel.disabled && t.els.aiProfBtnExp.disabled && t.els.aiProfBtnPre.disabled, 'awal: tidak ada profil aktif; hapus/ekspor/preamp mati');
    CHECK(/Target custom: belum diisi/.test(t.els.aiProfAssess.textContent) && /Pengukuran IEM: tidak ada/.test(t.els.aiProfAssess.textContent), 'awal: status jujur target/pengukuran belum ada');
    CHECK(t.els.aiProfSel.children.length === 1 && t.els.aiProfSel.children[0].text === '— profil baru —', 'awal: daftar hanya "profil baru"'); }

  // ---- simpan tanpa nama ditolak; simpan valid ----
  { const t = build(); await t.ai.onConnect(); await settle();
    t.els.aiProfBtnSave.onclick(); CHECK(/Tidak disimpan/.test(t.els.aiProfMsg.textContent) && t.prof.store.list().length === 0, 'simpan tanpa nama ditolak');
    fill(t, { aiProfName: 'Harian', aiProfIem: 'IEM-X', aiProfBass: '3' });
    t.els.aiProfBtnSave.onclick();
    CHECK(t.prof.store.list().length === 1 && t.prof.store.list()[0].prefs.bass === 3 && /disimpan/.test(t.els.aiProfMsg.textContent), 'profil tersimpan dengan preferensi bass +3');
    CHECK(t.storage.m.has(P.STORE_KEY) && t.els.aiProfSel.children.length === 2, 'tersimpan di storage; daftar diperbarui');
    CHECK(t.els.aiProfBassV.textContent === '+3.0', 'label slider bass +3.0');

    // ---- hitung: mengisi pratinjau, TIDAK mengirim EQ ----
    const before = t.dev.received.length;
    t.els.aiProfBtnCalc.onclick();
    CHECK(t.dev.received.length === before && t.dev.executed === 0, 'HITUNG tidak mengirim apa pun ke perangkat');
    CHECK(Number(t.els.aiSld0.value) > 10 && /Perubahan:/.test(t.els.aiEqDiff.textContent) && /31 Hz 0\.0→\+/.test(t.els.aiEqDiff.textContent), 'proposal masuk ke pratinjau EQ AI (' + t.els.aiEqDiff.textContent.slice(0, 60) + ')');
    CHECK(/Layer A \(koreksi IEM\): DILEWATI/.test(t.els.aiProfResult.textContent) && /tidak ada data pengukuran/.test(t.els.aiProfResult.textContent), 'hasil menyatakan Layer A dilewati (tidak berpura-pura mengoreksi IEM)');
    CHECK(/proposal EQ diisi dari profil "Harian"/i.test(t.els.aiLog.textContent) && /belum dikirim/.test(t.els.aiLog.textContent), 'log: proposal diisi, belum dikirim');
    CHECK(!t.els.aiBtnApply.disabled, 'APPLY EQ aktif setelah proposal');
    // ---- apply lewat jalur AI Center yang sudah ada ----
    await t.els.aiBtnApply.onclick(); await settle();
    CHECK(t.dev.executed === 1 && t.dev.eq[0] === Number(t.els.aiSld0.value) && t.dev.eq.every((x) => Math.abs(x) <= 30), 'Apply mengirim satu EQ_BATCH; firmware (emulator) menerima, semua |g| ≤ 3,0 dB');
    CHECK(/Apply EQ: DITERIMA firmware/.test(t.els.aiLog.textContent), 'hasil penerapan tercatat');
    // ---- edit form -> hasil hitung lama dibuang (tidak basi) ----
    fill(t, { aiProfBass: '0' }); CHECK(t.els.aiProfBtnPre.disabled && t.els.aiProfResult.textContent === '', 'ubah form: hasil hitung lama dibuang, tombol preamp mati'); }

  // ---- layer A lewat UI: tempel pengukuran + target + konfirmasi ----
  { const t = build(); await t.ai.onConnect(); await settle();
    const gt = [0, 0, 0, 0, 0, 0, 20, 0, 0, 0];
    const meas = curve((f) => 80 + P.eqResponseDb(gt, f, 48000), 80, 20, 20000);
    fill(t, { aiProfName: 'Ukur', aiProfMeas: meas, aiProfTarget: '20, 0\n100, 0\n1000, 0\n8000, 0\n20000, 0' });
    CHECK(/Pengukuran IEM: 80 titik — lolos/.test(t.els.aiProfAssess.textContent) && /belum dikonfirmasi/.test(t.els.aiProfAssess.textContent), 'status: pengukuran lolos tetapi belum dikonfirmasi');
    t.els.aiProfBtnCalc.onclick(); CHECK(/DILEWATI — data pengukuran belum dikonfirmasi/.test(t.els.aiProfResult.textContent) && Number(t.els.aiSld6.value) === 0, 'belum dikonfirmasi: tidak ada koreksi dihitung');
    t.els.aiProfMeasOk.checked = true; t.els.aiProfMeasOk.onchange(); t.els.aiProfSource.value = 'rig sendiri'; 
    t.els.aiProfBtnCalc.onclick();
    CHECK(/Layer A \(koreksi IEM\): DIPAKAI/.test(t.els.aiProfResult.textContent) && Number(t.els.aiSld6.value) < -10, 'dikonfirmasi: Layer A dipakai, bump 2 kHz dikoreksi (g=' + t.els.aiSld6.value + ')');
    t.els.aiProfBtnSave.onclick(); CHECK(t.prof.store.list()[0].measurement.points.length === 80 && t.prof.store.list()[0].measurement.confirmed, 'pengukuran + konfirmasi tersimpan'); }

  // ---- pengukuran tidak wajar ditandai ----
  { const t = build(); await t.ai.onConnect(); await settle();
    fill(t, { aiProfName: 'Jelek', aiProfMeas: '1000, 80\n2000, 81' }); t.els.aiProfMeasOk.checked = true; t.els.aiProfMeasOk.onchange();
    CHECK(/TIDAK dapat dipercaya/.test(t.els.aiProfAssess.textContent), 'pengukuran 2 titik: ditandai tidak dapat dipercaya');
    t.els.aiProfBtnCalc.onclick(); CHECK(/DILEWATI — data pengukuran tidak dapat dipercaya/.test(t.els.aiProfResult.textContent), 'hasil: koreksi dilewati karena tidak dapat dipercaya');
    fill(t, { aiProfMeas: '1000, 80\nxx, yy 5\n1500, 2abc' }); t.els.aiProfBtnSave.onclick(); CHECK(/Tidak disimpan: .*pengukuran/.test(t.els.aiProfMsg.textContent) && t.prof.store.list().length === 0, 'baris data rusak: simpan ditolak dengan pesan'); }

  // ---- Bit-Perfect: preamp & Apply diblokir ----
  { const t = build({ state: { byp: 1 } }); await t.ai.onConnect(); await settle();
    fill(t, { aiProfName: 'BP', aiProfBass: '3' }); t.els.aiProfBtnSave.onclick(); t.els.aiProfBtnCalc.onclick();
    CHECK(t.els.aiProfBtnPre.disabled, 'Bit-Perfect: tombol preamp mati');
    CHECK(t.ai.applyPreamp(-2) === false && !t.env.sent.some((l) => l.startsWith('PRE')) && /Bit-Perfect/.test(t.els.aiEqMsg.textContent), 'Bit-Perfect: applyPreamp ditolak, tidak ada PRE terkirim');
    CHECK(t.els.aiBtnApply.disabled, 'Bit-Perfect: Apply EQ tetap mati; Bit-Perfect tidak diubah');
    CHECK(t.dev.executed === 0 && !t.env.sent.some((l) => /^BP|BIT/i.test(l)), 'tidak ada perintah yang mengubah Bit-Perfect'); }

  // ---- preamp: dikirim hanya bila diminta; Manual Override memblokir ----
  { const t = build(); await t.ai.onConnect(); await settle();
    fill(t, { aiProfName: 'Pre', aiProfBass: '6' }); t.els.aiProfBtnSave.onclick(); t.els.aiProfBtnCalc.onclick();
    CHECK(!t.env.sent.some((l) => l.startsWith('PRE')), 'menghitung tidak mengirim preamp');
    const sug = t.prof.ui.last.preamp.suggestDb; CHECK(sug < 0, 'preamp disarankan negatif (' + sug + ')');
    t.els.aiProfBtnPre.onclick(); const pre = t.env.sent.filter((l) => l.startsWith('PRE'));
    CHECK(pre.length === 1 && pre[0] === 'PRE ' + sug.toFixed(1) && t.env.sent[t.env.sent.length - 1] === 'GET_STATE', 'tombol preamp: tepat satu "PRE ' + sug.toFixed(1) + '" + GET_STATE');
    CHECK(/tanpa ACK/.test(t.els.aiLog.textContent), 'log jujur: preamp tanpa ACK protokol AI');
    t.els.aiBtnLock.onclick(); t.env.sent.length = 0; t.els.aiProfBtnPre.onclick();
    CHECK(!t.env.sent.some((l) => l.startsWith('PRE')) && /Manual Override/.test(t.els.aiEqMsg.textContent), 'Manual Override ON: preamp tidak dikirim');
    t.env.connected = false; t.els.aiBtnLock.onclick(); t.env.sent.length = 0; CHECK(t.ai.applyPreamp(-1) === false && t.env.sent.length === 0, 'perangkat terputus: preamp tidak dikirim');
    t.env.connected = true; CHECK(t.ai.applyPreamp(30) === false && t.ai.applyPreamp(NaN) === false, 'preamp di luar ±24 / NaN ditolak'); }

  // ---- setProposal: validasi ----
  { const t = build(); await t.ai.onConnect(); await settle();
    CHECK(t.ai.setProposal([1, 2], 'x') === false && t.ai.setProposal([1.5, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'x') === false && t.ai.setProposal(null) === false, 'setProposal menolak format salah (jumlah, pecahan, null)');
    CHECK(t.ai.setProposal([10, 0, 0, 0, 0, 0, 0, 0, 0, -10], 'x') === true && t.els.aiSldv9.textContent === '-1.0', 'setProposal valid memperbarui slider'); }

  // ---- hapus, aktif, ekspor/impor, muat ulang ----
  { const st = memStorage(); const t = build({ storage: st }); await t.ai.onConnect(); await settle();
    fill(t, { aiProfName: 'Satu', aiProfBass: '2' }); t.els.aiProfBtnSave.onclick(); t.els.aiProfBtnAct.onclick();
    CHECK(t.els.aiProfActive.textContent === 'Profil aktif: Satu' && /TIDAK berubah/.test(t.els.aiProfMsg.textContent), 'jadikan aktif: EQ tidak berubah otomatis (pesan jujur)');
    CHECK(t.dev.executed === 0 && t.env.sent.every((l) => l === 'GET_STATE' || l.startsWith('AI:')), 'memilih/mengaktifkan profil tidak mengirim EQ');
    t.els.aiProfBtnExp.onclick(); const js = t.els.aiProfJson.value; CHECK(/"knightdac": "iem-profile"/.test(js), 'ekspor mengisi JSON');
    t.els.aiProfBtnImp.onclick(); CHECK(t.prof.store.list().length === 2 && /diimpor sebagai profil baru/.test(t.els.aiProfMsg.textContent), 'impor membuat profil baru');
    t.els.aiProfJson.value = 'sampah'; t.els.aiProfBtnImp.onclick(); CHECK(/Impor gagal/.test(t.els.aiProfMsg.textContent) && t.prof.store.list().length === 2, 'impor sampah ditolak');
    const t2 = build({ storage: st }); CHECK(t2.els.aiProfActive.textContent === 'Profil aktif: Satu' && t2.els.aiProfName.value === 'Satu' && t2.els.aiProfBass.value === '2', 'muat ulang halaman: profil aktif & form kembali');
    t.els.aiProfSel.value = t.prof.store.list()[0].id; t.els.aiProfSel.onchange(); t.els.aiProfBtnDel.onclick();
    CHECK(t.prof.store.list().length === 1 && /dihapus/.test(t.els.aiProfMsg.textContent) && t.els.aiProfName.value === '', 'hapus profil: daftar & form dibersihkan'); }

  // ---- bug Fase 5 yang diperbaiki: state.pre dalam 0,1 dB (dibedakan dari versi salah: pre dibaca sebagai dB) ----
  { const t = build({ state: { preEn: 1, pre: -40 } }); await t.ai.onConnect(); await settle();
    t.ai.setProposal([30, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'uji'); CHECK(t.els.aiHeadroom.textContent === '', 'preamp aktif -4 dB + boost +3 dB (jumlah -1 dB): tidak ada peringatan');
    const t2 = build({ state: { preEn: 1, pre: -20 } }); await t2.ai.onConnect(); await settle();
    t2.ai.setProposal([30, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'uji'); CHECK(/preamp/i.test(t2.els.aiHeadroom.textContent), 'preamp aktif -2 dB + boost +3 dB (jumlah +1 dB): peringatan headroom muncul');
    const t3 = build({ state: { preEn: 0, pre: -20 } }); await t3.ai.onConnect(); await settle();
    t3.ai.setProposal([30, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'uji'); CHECK(/-3\.0 dB/.test(t3.els.aiHeadroom.textContent), 'preamp OFF diabaikan: saran -3,0 dB untuk boost +3 dB'); }

  console.log('test_profile_ui: ' + pass + ' lolos, ' + fail + ' gagal');
  process.exit(fail ? 1 : 0);
})();
