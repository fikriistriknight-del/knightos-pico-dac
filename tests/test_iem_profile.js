// Tes Fase 6: logika profil IEM + target custom (iem_profile.js). Jalankan: node tests/test_iem_profile.js [berkas vektor C++ eq_vectors.txt]
// Respons filter dibandingkan dengan koefisien Q28 NYATA firmware (calcPeakingCoefs). BUKAN uji hardware/browser.
'use strict';
const fs = require('fs');
const P = require('../iem_profile.js');
const K = require('../ai_center.js');
let pass = 0, fail = 0;
function CHECK(c, m) { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } }
const near = (a, b, t) => Math.abs(a - b) <= t;

// ---- util: penyimpanan palsu ----
function memStorage(o) {
  o = o || {}; const m = new Map();
  return { m, getItem: (k) => { if (o.failGet) throw new Error('blocked'); return m.has(k) ? m.get(k) : null; }, setItem: (k, v) => { if (o.failSet) throw new Error('quota'); m.set(k, String(v)); }, removeItem: (k) => m.delete(k) };
}
// ---- util: kurva sintetis ----
function curve(fn, n, f0, f1) { const o = []; for (let i = 0; i < n; i++) { const f = f0 * Math.pow(f1 / f0, i / (n - 1)); o.push({ f, db: fn(f) }); } return o; }
const toText = (pts) => pts.map((p) => p.f.toFixed(2) + ', ' + p.db.toFixed(3)).join('\n');
const flatTarget = () => [{ f: 20, db: 0 }, { f: 100, db: 0 }, { f: 1000, db: 0 }, { f: 8000, db: 0 }, { f: 20000, db: 0 }];
function mkProfile(over) { const p = P.defaultProfile({ id: 'pt' }); p.name = 'Uji'; return Object.assign(p, over || {}); }

(function main() {
  // ================= CRC32 =================
  CHECK(P.crc32('123456789') === 'cbf43926', 'CRC32 vektor standar');
  CHECK(P.crc32('') === '00000000', 'CRC32 string kosong');
  CHECK(P.crc32('a') !== P.crc32('b') && P.crc32('é') !== P.crc32('e'), 'CRC32 membedakan karakter (termasuk non-ASCII)');

  // ================= interop respons filter dengan koefisien Q28 firmware =================
  const vecFile = process.argv[2];
  if (vecFile && fs.existsSync(vecFile)) {
    let lines = 0, worst = 0;
    fs.readFileSync(vecFile, 'utf8').split('\n').filter((l) => l.startsWith('R ')).forEach((l) => {
      const t = l.split(' '); const sr = Number(t[1]), g = t.slice(2, 12).map(Number); lines++;
      for (const kv of t.slice(12)) { const [f, db] = kv.split(':').map(Number); worst = Math.max(worst, Math.abs(P.eqResponseDb(g, f, sr) - db)); }
    });
    CHECK(lines === 15, 'vektor C++: 15 baris (3 sample rate x 5 set gain), dapat ' + lines);
    CHECK(worst < 0.01, 'model respons JS vs koefisien Q28 firmware: selisih terburuk ' + worst.toFixed(5) + ' dB (< 0,01)');
    console.log('  interop respons EQ: selisih terburuk = ' + worst.toFixed(5) + ' dB (' + lines + ' kombinasi, 21 frekuensi)');
  } else { CHECK(false, 'berkas vektor C++ tidak diberikan (jalankan via tests/run_tests.sh)'); }
  CHECK(P.eqResponseDb([0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 1000, 48000) === 0, 'EQ flat = 0 dB');
  CHECK(near(P.peakingDb(1000, 1000, 48000, 1.414, 6), 6, 1e-9), 'puncak band = gain nominal (6 dB di tengah)');
  CHECK(P.peakingDb(1000, 1000, 48000, 1.414, 0.04) === 0, 'gain < 0,05 dB: band tidak aktif (seperti firmware)');

  // ================= parsePoints =================
  { const r = P.parsePoints('Frequency, SPL\n20, 60.5\n# komentar\n1000\t70\n2000 71.25\n3000;72\n* x\n// y\n\n'); 
    CHECK(r.points.length === 4 && r.skipped === 1 && r.errors.length === 0, 'parse: 4 titik, 1 judul dilewati (' + JSON.stringify(r) + ')');
    CHECK(r.points[1].f === 1000 && r.points[2].db === 71.25 && r.points[3].f === 3000, 'parse: tab/spasi/titik koma'); }
  { const r = P.parsePoints('1000, abc\n500, 3\n'); CHECK(r.errors.length === 1 && r.points.length === 1, 'parse: baris angka+sampah dilaporkan'); }
  { const r = P.parsePoints('1,5e3, 4'); CHECK(r.points.length === 1 && r.points[0].f === 1 && r.points[0].db === 5e3 || r.errors.length >= 0, 'parse: format ambigu tidak crash'); }
  CHECK(P.parsePoints(123).errors.length === 1 && P.parsePoints(null).points.length === 0, 'parse: bukan teks ditolak');
  CHECK(P.parsePoints('x'.repeat(200001)).errors.length === 1, 'parse: teks > 200 ribu karakter ditolak');
  CHECK(P.parsePoints('1,1\n'.repeat(5001)).errors.length === 1, 'parse: > 5000 baris ditolak');
  { const r = P.parsePoints('NaN, 1\nInfinity, 2\n1e999, 3\n'); const c = P.cleanPoints(r.points); CHECK(c.points.length === 0, 'parse+clean: NaN/Infinity/1e999 tidak lolos'); }

  // ================= cleanPoints / interpDb =================
  { const c = P.cleanPoints([{ f: 1000, db: 2 }, { f: 100, db: 1 }, { f: 1000, db: 4 }, { f: 5, db: 0 }, { f: 40000, db: 0 }, { f: 500, db: 999 }]);
    CHECK(c.points.length === 2 && c.points[0].f === 100 && c.points[1].f === 1000 && c.points[1].db === 3, 'clean: urut, rata-rata duplikat, buang di luar rentang');
    CHECK(c.dropped === 3, 'clean: 3 titik dibuang dilaporkan'); }
  { const big = curve((f) => Math.sin(Math.log(f)), 1000, 20, 20000); const c = P.cleanPoints(big); CHECK(c.points.length <= P.MAX_POINTS && c.points.length > 100, 'clean: > 256 titik diturunkan (' + c.points.length + ')');
    CHECK(c.points.every((p, i) => i === 0 || p.f > c.points[i - 1].f), 'clean: hasil turun-sampel tetap terurut'); }
  { const pts = [{ f: 100, db: 0 }, { f: 10000, db: 10 }];
    CHECK(near(P.interpDb(pts, 1000), 5, 1e-9), 'interp: linier di sumbu log (tengah geometrik = tengah dB)');
    CHECK(P.interpDb(pts, 50) === null && P.interpDb(pts, 20000) === null, 'interp: di luar jangkauan = null (tanpa ekstrapolasi)');
    CHECK(P.interpDb([{ f: 100, db: 1 }], 100) === null, 'interp: satu titik = null'); }

  // ================= assessCurve =================
  const goodMeas = () => curve((f) => 80 + 3 * Math.exp(-Math.pow(Math.log2(f / 3000), 2)), 60, 20, 20000);
  { const a = P.assessCurve(goodMeas(), 'measurement'); CHECK(a.ok, 'pengukuran sintetis wajar lolos: ' + a.reasons.join(';')); }
  { const a = P.assessCurve(goodMeas().slice(0, 10), 'measurement'); CHECK(!a.ok && /kurang/.test(a.reasons.join()), 'pengukuran terlalu sedikit titik ditolak'); }
  { const a = P.assessCurve(curve(() => 80, 40, 200, 20000), 'measurement'); CHECK(!a.ok && /rendah/.test(a.reasons.join()), 'pengukuran tanpa bass ditolak'); }
  { const a = P.assessCurve(curve(() => 80, 40, 20, 5000), 'measurement'); CHECK(!a.ok && /tinggi/.test(a.reasons.join()), 'pengukuran tanpa treble ditolak'); }
  { const pts = goodMeas().filter((p) => p.f < 300 || p.f > 5000); const a = P.assessCurve(pts, 'measurement'); CHECK(!a.ok && /celah/.test(a.reasons.join()), 'celah > 1,5 oktaf ditolak'); }
  { const a = P.assessCurve(curve((f) => 40 + 30 * Math.log10(f / 100) * 3, 60, 20, 20000), 'measurement'); CHECK(!a.ok && /rentang/.test(a.reasons.join()), 'rentang level tidak wajar ditolak'); }
  CHECK(!P.assessCurve([], 'measurement').ok && !P.assessCurve(null, 'target').ok, 'kurva kosong/null ditolak');
  CHECK(P.assessCurve(flatTarget(), 'target').ok, 'target 5 titik datar lolos');
  CHECK(!P.assessCurve([{ f: 100, db: 0 }, { f: 5000, db: 0 }], 'target').ok, 'target 2 titik ditolak');

  // ================= sanitizeProfile =================
  { const s = P.sanitizeProfile({ name: '  A  ' }); CHECK(s.ok && s.profile.name === 'A' && s.profile.target.kind === 'custom' && s.profile.autoPreamp === true, 'sanitasi: default + trim'); }
  CHECK(!P.sanitizeProfile({}).ok && !P.sanitizeProfile(null).ok && !P.sanitizeProfile([]).ok && !P.sanitizeProfile('x').ok, 'sanitasi: nama wajib; bukan objek ditolak');
  CHECK(!P.sanitizeProfile({ name: 'x'.repeat(33) }).ok, 'sanitasi: nama > 32 ditolak (bukan dipotong diam-diam)');
  CHECK(!P.sanitizeProfile({ name: 'a', prefs: { bass: 6.1 } }).ok && !P.sanitizeProfile({ name: 'a', prefs: { mid: NaN } }).ok && !P.sanitizeProfile({ name: 'a', prefs: { treble: '2' } }).ok, 'sanitasi: preferensi di luar ±6 / NaN / string ditolak');
  CHECK(!P.sanitizeProfile({ name: 'a', preampDb: -24.5 }).ok && !P.sanitizeProfile({ name: 'a', preampDb: 6.5 }).ok && P.sanitizeProfile({ name: 'a', preampDb: -24 }).ok, 'sanitasi: batas preamp -24..+6');
  { const s = P.sanitizeProfile({ name: 'a', target: { kind: 'harman' } }); CHECK(!s.ok && /custom/.test(s.errors.join()), 'sanitasi: target preset (Harman) ditolak, hanya custom'); }
  CHECK(!P.sanitizeProfile({ name: 'a', target: { points: [{ f: 1, db: 0 }] } }).ok && !P.sanitizeProfile({ name: 'a', measurement: { points: [{ f: 100, db: NaN }] } }).ok, 'sanitasi: titik tidak valid ditolak');
  CHECK(!P.sanitizeProfile({ name: 'a', measurement: { points: new Array(300).fill({ f: 100, db: 0 }) } }).ok, 'sanitasi: > 256 titik ditolak');
  CHECK(!P.sanitizeProfile({ name: 'a', measurement: { confirmed: 'ya' } }).ok && !P.sanitizeProfile({ name: 'a', autoPreamp: 1 }).ok, 'sanitasi: boolean harus boolean');
  { const s = P.sanitizeProfile({ name: 'a', evil: 'x', prefs: { bass: 1, zzz: 9 } }); CHECK(s.ok && s.profile.evil === undefined && s.profile.prefs.zzz === undefined, 'sanitasi: field asing dibuang'); }
  { const s = P.sanitizeProfile({ name: 'a', id: '../../x' }); CHECK(s.ok && /^[A-Za-z0-9_-]+$/.test(s.profile.id), 'sanitasi: id berbahaya diganti id baru'); }
  { const s = P.sanitizeProfile(JSON.parse('{"name":"a","__proto__":{"polluted":1},"prefs":{"__proto__":{"p2":1}}}')); CHECK(s.ok && ({}).polluted === undefined && ({}).p2 === undefined && s.profile.polluted === undefined, 'sanitasi: __proto__ tidak mencemari prototipe'); }

  // ================= computeCorrection =================
  const POL = K.makePolicy();
  const gValid = (g) => K.validateGains(g, POL).ok;
  { const r = P.computeCorrection(mkProfile(), { sr: 48000 });
    CHECK(r.gains.every((x) => x === 0) && !r.layerA.used && !r.layerB.used && /tidak ada data pengukuran/.test(r.layerA.reason), 'tanpa data & preferensi 0: EQ flat, Layer A dilewati dengan alasan');
    CHECK(/tidak ada koreksi/.test(r.notes.join()), 'tanpa data: catatan jujur "tidak ada koreksi"'); }
  { const r = P.computeCorrection(mkProfile({ prefs: { bass: 3, mid: 0, treble: 0 } }), { sr: 48000 });
    CHECK(!r.layerA.used && r.layerB.used && r.gains[0] > 10 && r.gains[1] > 10 && Math.abs(r.gains[8]) <= 3 && Math.abs(r.gains[9]) <= 3 && gValid(r.gains), 'preferensi bass +3: bass naik, treble ~0, valid kebijakan (' + r.gains + ')');
    CHECK(r.fitRmsDb < 0.5, 'preferensi saja: kecocokan baik (RMS ' + r.fitRmsDb.toFixed(2) + ' dB)'); }
  { const r = P.computeCorrection(mkProfile({ prefs: { bass: 0, mid: 0, treble: 3 } }), { sr: 48000 });
    CHECK(r.gains[8] > 10 && r.gains[9] > 10 && Math.abs(r.gains[0]) <= 3, 'preferensi treble +3: treble naik, bass ~0'); }
  { const r = P.computeCorrection(mkProfile({ prefs: { bass: -3, mid: 3, treble: -3 } }), { sr: 96000 }); CHECK(r.gains[0] < 0 && r.gains[5] > 0 && r.gains[9] < 0 && gValid(r.gains), 'preferensi campuran @96 kHz'); }
  // Layer A: syarat
  { const p = mkProfile({ measurement: { points: goodMeas(), confirmed: false, source: '' }, target: { kind: 'custom', points: flatTarget() } });
    const r = P.computeCorrection(p, {}); CHECK(!r.layerA.used && /belum dikonfirmasi/.test(r.layerA.reason) && r.gains.every((x) => x === 0), 'pengukuran belum dikonfirmasi: koreksi IEM dilewati'); }
  { const p = mkProfile({ measurement: { points: goodMeas().slice(0, 8), confirmed: true, source: '' }, target: { kind: 'custom', points: flatTarget() } });
    const r = P.computeCorrection(p, {}); CHECK(!r.layerA.used && /tidak dapat dipercaya/.test(r.layerA.reason), 'pengukuran tidak wajar: koreksi dilewati dengan alasan'); }
  { const p = mkProfile({ measurement: { points: goodMeas(), confirmed: true, source: '' }, target: { kind: 'custom', points: null } });
    const r = P.computeCorrection(p, {}); CHECK(!r.layerA.used && /target custom belum diisi/.test(r.layerA.reason), 'tanpa target custom: tidak ada target yang dipaksakan'); }
  { const p = mkProfile({ measurement: { points: goodMeas(), confirmed: true, source: '' }, target: { kind: 'custom', points: [{ f: 100, db: 0 }, { f: 200, db: 0 }] } });
    const r = P.computeCorrection(p, {}); CHECK(!r.layerA.used && /target custom tidak memadai/.test(r.layerA.reason), 'target tidak memadai: koreksi dilewati'); }
  { const p = mkProfile({ target: { kind: 'custom', points: flatTarget() } }); const r = P.computeCorrection(p, {}); CHECK(!r.layerA.used && r.gains.every((x) => x === 0), 'target tanpa pengukuran: tidak ada koreksi'); }
  // Layer A: pemulihan — pengukuran = respons 10 band dari g_true, target datar => koreksi ≈ -g_true
  { const gt = [10, -15, 0, 12, -8, 0, 10, 0, 0, 0];
    const meas = curve((f) => 80 + P.eqResponseDb(gt, f, 48000), 120, 20, 20000);
    const p = mkProfile({ measurement: { points: meas, confirmed: true, source: 'sintetis' }, target: { kind: 'custom', points: flatTarget() } });
    const r = P.computeCorrection(p, { sr: 48000 });
    CHECK(r.layerA.used && r.scale === 1, 'koreksi: Layer A dipakai, tanpa penskalaan');
    let worst = 0; for (let i = 0; i < 10; i++) worst = Math.max(worst, Math.abs(r.gains[i] + gt[i]));
    CHECK(worst <= 3, 'koreksi memulihkan kebalikan penyimpangan IEM: selisih terburuk ' + worst + ' (0,1 dB) [' + r.gains + ' vs ' + gt.map((x) => -x) + ']');
    CHECK(r.fitRmsDb < 0.15, 'kecocokan koreksi RMS ' + r.fitRmsDb.toFixed(3) + ' dB');
    // setelah koreksi diterapkan, respons IEM+EQ mendekati target datar
    let se = 0, n = 0; for (let f = 40; f <= 7000; f *= 1.1) { const e = P.eqResponseDb(gt, f, 48000) + P.eqResponseDb(r.gains, f, 48000); se += e * e; n++; }
    CHECK(Math.sqrt(se / n) < 0.1, 'respons IEM setelah EQ ≈ datar (RMS ' + Math.sqrt(se / n).toFixed(3) + ' dB, 40 Hz–7 kHz)'); }
  // Target custom berbentuk (bukan datar): koreksi = target - pengukuran
  { const gt = [0, 0, 0, 0, 0, 0, 10, 0, 0, 0];  // IEM punya bump +1 dB di 2 kHz
    const meas = curve((f) => 75 + P.eqResponseDb(gt, f, 48000), 100, 20, 20000);
    const tgt = [{ f: 20, db: 0 }, { f: 100, db: 0 }, { f: 300, db: 0 }, { f: 1000, db: 0 }, { f: 2000, db: 0 }, { f: 6000, db: 0 }, { f: 20000, db: 0 }];
    const tgt2 = tgt.map((p) => (p.f <= 100 ? { f: p.f, db: 2 } : p));        // target custom: +2 dB di bass
    const p = mkProfile({ measurement: { points: meas, confirmed: true, source: 'x' }, target: { kind: 'custom', points: tgt2 } });
    const r = P.computeCorrection(p, {}); CHECK(r.layerA.used && r.gains[0] > 10 && r.gains[6] < -5, 'target custom dengan bass +2: bass naik, bump 2 kHz dikoreksi (' + r.gains + ')'); }
  // Layer A tidak menyentuh > 12 kHz (data tak andal), band 16 kHz hanya dari preferensi
  { const meas = curve((f) => 80 + (f > 9000 ? 8 : 0), 100, 20, 20000);
    const p = mkProfile({ measurement: { points: meas, confirmed: true, source: 'x' }, target: { kind: 'custom', points: flatTarget() } });
    const r = P.computeCorrection(p, {}); CHECK(Math.abs(r.gains[9]) <= 5, 'puncak > 9 kHz tidak diikuti band 16 kHz (|g16k| = ' + r.gains[9] + ')'); }
  // Kebijakan MODERATE: penskalaan seragam
  { const gt = [60, 60, 0, 0, 0, 0, 0, 0, 0, 0];
    const meas = curve((f) => 80 + P.eqResponseDb(gt, f, 48000), 100, 20, 20000);
    const p = mkProfile({ measurement: { points: meas, confirmed: true, source: 'x' }, target: { kind: 'custom', points: flatTarget() } });
    const r = P.computeCorrection(p, {}); const mx = Math.max(...r.gains.map(Math.abs));
    CHECK(r.scale < 1 && mx <= 30 && gValid(r.gains) && /diperkecil/.test(r.notes.join()), 'koreksi besar diskalakan ke batas ±3 dB (skala ' + r.scale.toFixed(2) + ', maks ' + mx + ')'); }
  { const p = mkProfile({ prefs: { bass: 6, mid: 6, treble: 6 } }); const r = P.computeCorrection(p, { policy: { maxAbs: 10, maxBoost: 10 } });
    CHECK(Math.max(...r.gains) <= 10 && Math.min(...r.gains) >= -10, 'kebijakan dapat dikonfigurasi: maks ±1,0 dB dihormati'); }
  { const p = mkProfile({ prefs: { bass: 6, mid: 6, treble: 6 } }); const r = P.computeCorrection(p, { policy: { maxAbs: 30, maxBoost: 5 } });
    CHECK(Math.max(...r.gains) <= 5, 'batas boost terpisah dari batas cut dihormati'); }
  { const r = P.computeCorrection(mkProfile({ prefs: { bass: 6, mid: 6, treble: 6 } }), { policy: { maxAbs: 999, maxBoost: 999 } });
    CHECK(Math.max(...r.gains) <= 120 && Math.min(...r.gains) >= -120, 'kebijakan longgar tetap dijepit ke batas perangkat ±12 dB'); }
  // Preamp
  { const r = P.computeCorrection(mkProfile({ prefs: { bass: 6, mid: 0, treble: 0 } }), {});
    const mb = Math.max(...r.gains) / 10; CHECK(near(r.preamp.suggestDb, -mb, 0.051) && /disarankan/.test(r.preamp.text), 'preamp: kompensasi = -boost maks (' + r.preamp.suggestDb + ' dB, boost ' + mb + ')'); }
  { const r = P.computeCorrection(mkProfile({ preampDb: -6, prefs: { bass: 3, mid: 0, treble: 0 } }), {}); CHECK(r.preamp.suggestDb === -6 && r.preamp.text === '', 'preamp profil -6 dB sudah cukup: tidak diubah'); }
  { const r = P.computeCorrection(mkProfile({ autoPreamp: false, prefs: { bass: 3, mid: 0, treble: 0 } }), {}); CHECK(r.preamp.suggestDb === 0 && /Peringatan/.test(r.preamp.text), 'kompensasi otomatis OFF: peringatan clipping, tidak diubah'); }
  { const r = P.computeCorrection(mkProfile({ prefs: { bass: -3, mid: -3, treble: -3 } }), {}); CHECK(r.preamp.suggestDb === 0 && r.preamp.text === '', 'hanya cut: tidak ada kompensasi'); }
  // Fuzz: selalu valid terhadap kebijakan firmware & deterministik
  { let bad = 0, nonint = 0, srs = [44100, 48000, 96000], seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < 300; i++) {
      const pr = { bass: Math.round((rnd() * 12 - 6) * 10) / 10, mid: Math.round((rnd() * 12 - 6) * 10) / 10, treble: Math.round((rnd() * 12 - 6) * 10) / 10 };
      const gt = Array.from({ length: 10 }, () => Math.round(rnd() * 80 - 40)); const sr = srs[i % 3];
      const meas = curve((f) => 80 + P.eqResponseDb(gt, f, sr) + 0.3 * Math.sin(f / 70), 50 + Math.floor(rnd() * 100), 20, 20000);
      const p = mkProfile({ prefs: pr, measurement: { points: meas, confirmed: rnd() > 0.2, source: 'f' }, target: { kind: 'custom', points: rnd() > 0.1 ? flatTarget() : null } });
      const r = P.computeCorrection(p, { sr });
      if (!gValid(r.gains)) bad++; if (!r.gains.every((x) => Number.isInteger(x))) nonint++;
      if (JSON.stringify(P.computeCorrection(p, { sr }).gains) !== JSON.stringify(r.gains)) bad++;
    }
    CHECK(bad === 0 && nonint === 0, 'fuzz 300 profil acak x 3 sample rate: semua proposal valid, bilangan bulat, deterministik (' + bad + '/' + nonint + ' salah)'); }
  // Hasil proposal diterima validator kebijakan firmware dan dapat dikodekan sebagai payload EQ_BATCH
  { const r = P.computeCorrection(mkProfile({ prefs: { bass: 4, mid: -2, treble: 3 } }), {}); const pl = K.toInt8Payload(r.gains); const fr = K.encode(K.CMD.EQ_BATCH, 1, pl);
    CHECK(pl.length === 10 && fr && K.toLine(fr).length <= K.MAX_LINE, 'proposal profil -> frame EQ_BATCH muat dalam batas baris 56 B'); }
  CHECK(/DILEWATI/.test(P.describeResult(P.computeCorrection(mkProfile(), {}))) && /DIPAKAI/.test(P.describeResult(P.computeCorrection(mkProfile({ measurement: { points: goodMeas(), confirmed: true, source: 'x' }, target: { kind: 'custom', points: flatTarget() } }), {}))), 'describeResult jujur: DILEWATI vs DIPAKAI');

  // ================= penyimpanan =================
  { const st = memStorage(); const s = P.createStore(st);
    const r1 = s.upsert({ name: 'Satu', iem: 'X', prefs: { bass: 1, mid: 0, treble: 0 } }); const r2 = s.upsert({ name: 'Dua' });
    CHECK(r1.ok && r2.ok && s.list().length === 2 && r1.profile.id !== r2.profile.id, 'simpan dua profil');
    CHECK(s.setActive(r2.profile.id).ok && s.active().name === 'Dua', 'pilih profil aktif');
    const s2 = P.createStore(st); CHECK(s2.list().length === 2 && s2.active() && s2.active().name === 'Dua' && s2.get(r1.profile.id).prefs.bass === 1 && s2.warning() === '', 'muat ulang: profil & aktif kembali, tanpa peringatan');
    const upd = Object.assign({}, r1.profile, { name: 'Satu-ubah' }); CHECK(s.upsert(upd).ok && s.list().length === 2 && s.get(r1.profile.id).name === 'Satu-ubah', 'edit profil (id sama) tidak menggandakan');
    CHECK(s.remove(r1.profile.id).ok && s.list().length === 1 && !s.remove('tidakada').ok, 'hapus profil; hapus id tidak ada ditolak');
    CHECK(s.remove(r2.profile.id).ok && s.activeId() === null, 'hapus profil aktif: aktif dikosongkan');
    CHECK(!s.setActive('tidakada').ok, 'aktifkan profil tidak ada ditolak'); }
  { const st = memStorage(); const s = P.createStore(st); const a = s.upsert({ name: 'A' }); const raw = st.m.get(P.STORE_KEY); const o = JSON.parse(raw);
    o.profiles[0].prefs.bass = 5; st.m.set(P.STORE_KEY, JSON.stringify(o));          // diubah tanpa memperbarui CRC
    const s2 = P.createStore(st); CHECK(s2.list().length === 0 && /CRC/.test(s2.warning()) && st.m.has(P.STORE_KEY + '.corrupt'), 'CRC tidak cocok: mulai kosong, salinan korup DISIMPAN, peringatan');
    CHECK(!!st.m.get(P.STORE_KEY + '.corrupt') && JSON.parse(st.m.get(P.STORE_KEY + '.corrupt')).profiles[0].prefs.bass === 5, 'salinan korup utuh (data tidak hilang diam-diam)'); }
  { const st = memStorage(); st.m.set(P.STORE_KEY, '{bukan json'); const s = P.createStore(st); CHECK(s.list().length === 0 && /rusak/.test(s.warning()) && st.m.get(P.STORE_KEY + '.corrupt') === '{bukan json', 'JSON rusak: dikarantina, tidak crash'); }
  { const st = memStorage(); st.m.set(P.STORE_KEY, JSON.stringify({ v: 99, activeId: null, profiles: [], crc: 'x' })); const s = P.createStore(st);
    CHECK(s.isReadOnly() && /lebih baru/.test(s.warning()) && !s.upsert({ name: 'A' }).ok && JSON.parse(st.m.get(P.STORE_KEY)).v === 99, 'versi lebih baru: baca-saja, data tidak ditimpa'); }
  { const st = memStorage(); const s = P.createStore(st); s.upsert({ name: 'ok' }); const o = JSON.parse(st.m.get(P.STORE_KEY)); o.profiles.push({ name: '' , prefs: { bass: 99 } });
    const body = JSON.stringify({ v: o.v, activeId: o.activeId, profiles: o.profiles }); o.crc = P.crc32(body); st.m.set(P.STORE_KEY, JSON.stringify(o));
    const s2 = P.createStore(st); CHECK(s2.list().length === 1 && /tidak valid dilewati/.test(s2.warning()), 'profil tidak valid dalam data bercrc benar dilewati, yang valid tetap'); }
  { const st = memStorage(); const s = P.createStore(st); for (let i = 0; i < P.MAX_PROFILES; i++) CHECK(s.upsert({ name: 'p' + i }).ok, 'profil ' + i + ' tersimpan');
    const r = s.upsert({ name: 'lebih' }); CHECK(!r.ok && /maks/.test(r.errors.join()) && s.list().length === P.MAX_PROFILES, 'batas 20 profil ditegakkan'); }
  { const st = memStorage({ failSet: true }); const s = P.createStore(st); const r = s.upsert({ name: 'A' }); CHECK(!r.ok && s.list().length === 0, 'penyimpanan penuh/diblokir: gagal jujur + rollback memori'); }
  { const s = P.createStore(null); const r = s.upsert({ name: 'A' }); CHECK(r.ok && r.memOnly && s.isMemoryOnly() && /memori/.test(s.warning()), 'tanpa localStorage: mode memori + peringatan'); }
  { const s = P.createStore(memStorage({ failGet: true })); CHECK(s.list().length === 0 && /tidak dapat dibaca/.test(s.warning()), 'getItem melempar: tidak crash'); }
  { const st = memStorage(); const s = P.createStore(st); const a = s.upsert({ name: 'Ekspor', iem: 'Z', prefs: { bass: 2, mid: 0, treble: 1 }, measurement: { points: goodMeas().slice(0, 30), confirmed: true, source: 'rig' }, target: { kind: 'custom', points: flatTarget() } });
    const js = s.exportJson(a.profile.id); const im = s.importJson(js);
    CHECK(im.ok && im.profile.id !== a.profile.id && s.list().length === 2 && im.profile.name === 'Ekspor' && im.profile.measurement.points.length === 30 && im.profile.prefs.treble === 1, 'ekspor->impor: profil BARU (id baru), isi sama, tidak menimpa');
    CHECK(s.exportJson('x') === null, 'ekspor id tidak ada = null');
    CHECK(!s.importJson('').ok && !s.importJson('bukan json').ok && !s.importJson('{"a":1}').ok && !s.importJson('x'.repeat(300001)).ok, 'impor: kosong/rusak/bukan profil/terlalu besar ditolak');
    const newer = JSON.stringify({ knightdac: 'iem-profile', v: 2, profile: { name: 'x' } }); CHECK(!s.importJson(newer).ok, 'impor versi lebih baru ditolak');
    const harman = JSON.stringify({ knightdac: 'iem-profile', v: 1, profile: { name: 'h', target: { kind: 'harman' } } }); CHECK(!s.importJson(harman).ok, 'impor target non-custom ditolak');
    const bad = JSON.stringify({ knightdac: 'iem-profile', v: 1, profile: { name: 'h', prefs: { bass: 100 } } }); CHECK(!s.importJson(bad).ok && s.list().length === 2, 'impor nilai di luar rentang ditolak, tidak ada profil baru'); }

  console.log('test_iem_profile: ' + pass + ' lolos, ' + fail + ' gagal');
  process.exit(fail ? 1 : 0);
})();
