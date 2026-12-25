// Tes Fase 2: inti spektrum 32 band (spectrum.js): pemetaan bin FFT -> band log, fall-off/peak-hold, prediksi EQ, deteksi dukungan browser.
// Logika murni tanpa DOM. BUKAN uji browser nyata (lihat tests/test_spectrum_dom.js untuk jsdom dengan capture palsu).
'use strict';
const path = require('path');
const root = path.join(__dirname, '..');
const P = require(path.join(root, 'iem_profile.js')), S = require(path.join(root, 'spectrum.js'));
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const near = (a, b, t) => Math.abs(a - b) <= t;

// ---- tepi & pusat band ----
const e = S.bandEdges(), c = S.bandCenters();
CHECK(S.N_BANDS === 32 && e.length === 33 && c.length === 32, '32 band, 33 tepi');
CHECK(near(e[0], 20, 1e-9) && near(e[32], 20000, 1e-6), 'tepi 20 Hz..20 kHz');
let ratioOk = true; for (let i = 1; i < e.length; i++) if (!near(e[i] / e[i - 1], Math.pow(1000, 1 / 32), 1e-9)) ratioOk = false;
CHECK(ratioOk, 'rasio antar tepi konstan (sumbu log)');
CHECK(c.every((f, i) => f > e[i] && f < e[i + 1]) && c[0] < c[1], 'pusat band di dalam band, naik');
CHECK(S.bandOf(1000) === 18 && S.bandOf(20) === 0 && S.bandOf(19999) === 31 && S.bandOf(19.9) === -1 && S.bandOf(20000) === -1 && S.bandOf(NaN) === -1, 'bandOf: batas dan di luar cakupan');

// ---- bin -> band: satu nada di tiap pusat band harus jatuh ke band yang benar ----
function toneSpectrum(sr, fft, f, db) { const a = new Float32Array(fft / 2).fill(-100); a[Math.round(f / (sr / fft))] = db; return a; }
for (const sr of [44100, 48000, 96000]) {
  const map = S.makeMap(sr, S.FFT_SIZE), out = new Float32Array(32), argmax = () => { let b = 0; for (let i = 1; i < 32; i++) if (out[i] > out[b]) b = i; return b; };
  CHECK(map.n === 32 && Array.from(map.lo).every((v) => v >= 1), 'peta ' + sr + ': tak ada band kosong/DC');
  // nada tepat di bin pertama tiap band yang punya bin sendiri -> band itu; (resolusi bin 11,7 Hz @96k tidak memisahkan band terbawah: itu batas FFT, bukan galat)
  let ok1 = true, bad1 = [], cnt = 0;
  for (let k = 0; k < 32; k++) { if (map.fr[k] >= 0) continue; cnt++; S.binsToBands(map, toneSpectrum(sr, S.FFT_SIZE, map.lo[k] * sr / S.FFT_SIZE, -6), out); if (argmax() !== k) { ok1 = false; bad1.push(k + '->' + argmax()); } }
  CHECK(ok1 && cnt >= 24, 'nada di bin tiap band yang punya bin (' + cnt + ' band) @' + sr + (bad1.length ? ' (salah: ' + bad1.join(',') + ')' : ''));
  if (sr === 96000) continue;
  let allOk = true, bad = [];
  for (let k = 0; k < 32; k++) { S.binsToBands(map, toneSpectrum(sr, S.FFT_SIZE, c[k], -6), out); if (argmax() !== k) { allOk = false; bad.push(k + '->' + argmax()); } }
  CHECK(allOk, 'nada di pusat tiap band terdeteksi di band yang benar @' + sr + (bad.length ? ' (salah: ' + bad.join(',') + ')' : ''));
}
{ // spektrum datar -> semua band sama (rata-rata daya tidak mengubah nilai datar), termasuk band sempit (interpolasi)
  const map = S.makeMap(48000, S.FFT_SIZE), out = new Float32Array(32), flat = new Float32Array(S.FFT_SIZE / 2).fill(-30);
  S.binsToBands(map, flat, out);
  CHECK(Array.from(out).every((v) => near(v, -30, 0.01)), 'spektrum datar -30 dB -> semua band -30 dB');
  // rata-rata DAYA: dua bin 0 dB dan -inf-ish dalam satu band lebar -> sekitar -3 dB, bukan rata-rata dB
  const sp = new Float32Array(S.FFT_SIZE / 2).fill(-200); const k = 28, a = map.lo[k]; sp[a] = 0; sp[a + 1] = 0;
  S.binsToBands(map, sp, out); const n = map.hi[k] - map.lo[k], want = 10 * Math.log10(2 / n);
  CHECK(near(out[k], want, 0.05), 'band lebar memakai rata-rata daya (' + out[k].toFixed(2) + ' vs ' + want.toFixed(2) + ')');
  // nilai buruk -> lantai, tidak menyebar NaN
  const bad = new Float32Array(S.FFT_SIZE / 2).fill(-Infinity); bad[100] = NaN; S.binsToBands(map, bad, out);
  CHECK(Array.from(out).every((v) => v === S.DB_FLOOR), '-Infinity / NaN -> lantai -80 dB');
  const hot = new Float32Array(S.FFT_SIZE / 2).fill(20); S.binsToBands(map, hot, out);
  CHECK(Array.from(out).every((v) => v === S.DB_TOP), 'nilai di atas 0 dB dijepit ke 0');
  const m32 = S.makeMap(32000, S.FFT_SIZE); S.binsToBands(m32, new Float32Array(S.FFT_SIZE / 2).fill(-20), out);
  CHECK(out[31] === S.DB_FLOOR && out[0] === -20 && m32.lo[31] === -1, 'sample rate 32 kHz: band di atas Nyquist = lantai, bawah tetap terbaca');
}

// ---- bar: naik seketika, turun halus, peak-hold ----
{
  const st = S.makeBars(4), inp = new Float32Array([0, -10, -80, -40]), F = S.DB_FLOOR;
  S.stepBars(st, inp, 0.016, true);
  CHECK(st.level[0] === 0 && st.level[1] === -10 && st.level[2] === F && st.peak[0] === 0, 'naik: langsung ke input; peak ikut');
  S.stepBars(st, new Float32Array([-80, -80, -80, -80]), 0.1, true);
  CHECK(near(st.level[0], -S.OPT.fall * 0.1, 1e-4) && st.level[0] > -10, 'turun: fall-off ' + S.OPT.fall + ' dB/dtk (bukan jatuh langsung)');
  CHECK(st.peak[0] === 0, 'peak tertahan selama hold');
  for (let i = 0; i < 6; i++) S.stepBars(st, new Float32Array(4).fill(-80), 0.1, true);   // total 0,7 dtk > hold 0,6
  CHECK(st.peak[0] < 0 && st.peak[0] > st.level[0] - 0.001 && st.peak[0] >= st.level[0], 'setelah hold: peak jatuh perlahan, tidak di bawah level');
  for (let i = 0; i < 400; i++) S.stepBars(st, new Float32Array(4).fill(-80), 0.1, true);
  CHECK(Array.from(st.level).every((v) => v === F) && Array.from(st.peak).every((v) => v === F), 'akhirnya semua kembali ke lantai');
  S.stepBars(st, new Float32Array([-5, -5, -5, -5]), 0.016, false);
  CHECK(st.level[0] === -5 && st.peak[0] === F, 'reduced motion (smooth=false): ikut input langsung, tanpa peak');
  S.stepBars(st, new Float32Array([-60, -60, -60, -60]), 0.001, false);
  CHECK(st.level[0] === -60, 'reduced motion: turun juga langsung');
  const s2 = S.makeBars(1); S.stepBars(s2, new Float32Array([-50]), 5, true); S.stepBars(s2, new Float32Array([-55]), 0.001, true);
  CHECK(s2.level[0] >= -55 && s2.level[0] <= -50, 'fall-off tidak pernah melewati input');
}

// ---- prediksi EQ ----
CHECK(S.predictDb(-30, 6) === -24 && S.predictDb(-3, 12) === 0 && S.predictDb(-79, -12) === S.DB_FLOOR, 'prediksi = level + gain EQ, dijepit -80..0');
{
  const gains = [60, 40, 20, 0, 0, -20, 0, 0, 30, -50], bf = c;
  const on = S.eqAt(P, gains, 1, 48000, bf), off = S.eqAt(P, gains, 0, 48000, bf);
  CHECK(on.every((v, i) => near(v, P.eqResponseDb(gains, bf[i], 48000), 1e-4)), 'eqAt = KnightProfile.eqResponseDb (model koefisien firmware, interop di test_eq_curve)');
  CHECK(Array.from(off).every((v) => v === 0), 'EQ mati -> prediksi flat 0 dB');
  CHECK(on.some((v) => Math.abs(v) > 3), 'gain uji menghasilkan kurva bermakna');
  const a = S.eqAt(P, gains, 1, 44100, [1000]), b = S.eqAt(P, gains, 1, 96000, [16000]);
  CHECK(Number.isFinite(a[0]) && Number.isFinite(b[0]), 'sample rate lain tetap terhingga');
}
{ const cur = new Float32Array([0, 10]), goal = new Float32Array([5, 10]); let r = 1, n = 0; while (r > 0 && n++ < 500) r = S.easeArr(cur, goal, 0.2); CHECK(r === 0 && cur[0] === 5 && n < 200, 'easeArr konvergen tepat ke tujuan'); }
CHECK(S.peakBand(new Float32Array([-60, -20, -50, -20.5])) === 1, 'peakBand memilih band terkuat');

// ---- dukungan browser: pesan jelas ----
{
  const none = S.support({ navigator: {} }), insec = S.support({ isSecureContext: false, navigator: {} });
  const ok = S.support({ navigator: { mediaDevices: { getDisplayMedia() {} } }, AudioContext: function () {} });
  const noAc = S.support({ navigator: { mediaDevices: { getDisplayMedia() {} } } });
  CHECK(!none.ok && none.why === 'unsupported' && /tidak mendukung/.test(none.msg) && /Chrome/.test(none.msg), 'tanpa getDisplayMedia: pesan jelas (bukan diam)');
  CHECK(!insec.ok && insec.why === 'insecure' && /HTTPS/.test(insec.msg), 'konteks tidak aman: pesan HTTPS');
  CHECK(ok.ok === true && !ok.msg, 'didukung: ok');
  CHECK(!noAc.ok, 'tanpa AudioContext: tidak didukung');
  const m = (n) => S.errMsg({ name: n });
  CHECK(/ditolak/.test(m('NotAllowedError')) && /ditolak/.test(m('AbortError')) && /Tidak ada sumber/.test(m('NotFoundError')) && /Capture gagal \(Foo\)/.test(m('Foo')) && /Capture gagal/.test(S.errMsg(null)), 'pesan galat per jenis');
}

console.log('test_spectrum: ' + pass + ' lolos, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
