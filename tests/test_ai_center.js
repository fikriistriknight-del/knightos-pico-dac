// Tes Fase 5: inti AI Center (ai_center.js). Jalankan: node tests/test_ai_center.js [berkas vektor C++]
// Perangkat diemulasikan dengan aturan yang SAMA dengan src/serial_ctrl.h aiHandle (seq, duplikat, SYNC, Bit-Perfect, kebijakan).
// Ini BUKAN uji hardware: USB/WebUSB nyata dan firmware di Pico BELUM DIUJI.
'use strict';
const fs = require('fs');
const K = require('../ai_center.js');
let pass = 0, fail = 0;
function CHECK(c, m) { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } }

const { makeClock, makeDevice } = require('./ai_emu.js');
// Menyambungkan klien <-> perangkat: baris dikirim sinkron; balasan diumpankan balik ke klien setelah send selesai.
function rig(devOpts) {
  const clk = makeClock(), dev = makeDevice(devOpts);
  const client = K.createClient({
    send: (line) => { dev.onLine(line); while (dev.replies.length) { const l = dev.replies.shift(); client.onLine(l); } },
    setTimer: clk.setTimer, clearTimer: clk.clearTimer, rand: () => 200
  });
  client.setConnected(true);
  return { clk, dev, client };
}
const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

(async () => {
  // ================= CRC / frame =================
  CHECK(K.crc16([49, 50, 51, 52, 53, 54, 55, 56, 57]) === 0x29B1, 'CRC16-CCITT-FALSE vektor standar');
  { let bad = 0;
    for (let len = 0; len <= 24; len++) {
      const pl = Array.from({ length: len }, (_, i) => (i * 37 + len) & 255); const fr = K.encode(0x10, 77, pl);
      const d = K.decode(fr); if (d.err || d.cmd !== 0x10 || d.seq !== 77 || d.payload.join() !== pl.join()) bad++;
      for (let i = 0; i < fr.length; i++) for (let bit = 0; bit < 8; bit++) { const c = fr.slice(); c[i] ^= 1 << bit; if (!K.decode(c).err) bad++; }
      if (!K.decode(fr.slice(0, -1)).err || !K.decode(fr.concat([0])).err) bad++;
    }
    CHECK(bad === 0, 'roundtrip + semua flip bit + potong/lebih: ' + bad + ' kegagalan'); }
  CHECK(K.encode(1, 0, new Array(25).fill(0)) === null, 'payload > 24 ditolak encoder');
  CHECK(K.fromHex('0') === null && K.fromHex('ZZ') === null && K.fromHex('') === null && K.fromHex('00A5ff').join() === '0,165,255', 'hex valid/tidak valid');
  CHECK(K.toLine(K.encode(K.CMD.EQ_BATCH, 1, new Array(10).fill(0))).length <= K.MAX_LINE, 'baris EQ_BATCH muat batas FIFO 56 B');

  // ================= interop dengan C++ =================
  const vecFile = process.argv[2] || '.build-tests/ai_vectors.txt';
  if (fs.existsSync(vecFile)) {
    const lines = fs.readFileSync(vecFile, 'utf8').split('\n').filter(Boolean);
    const t = [[0x01, 0, 0], [0x02, 200, 0], [0x10, 1, 10], [0x10, 255, 10], [0x21, 7, 2], [0x80, 9, 1], [0x81, 3, 2]];
    const frames = lines.filter((l) => l.startsWith('FRAME ')).map((l) => l.slice(6));
    CHECK(frames.length === t.length, 'jumlah vektor C++ = ' + frames.length);
    let bad = 0;
    frames.forEach((h, i) => {
      const [cmd, seq, len] = t[i]; const pl = Array.from({ length: len }, (_, k) => (k * 29 + cmd + 130) & 255);
      if (K.toHex(K.encode(cmd, seq, pl)) !== h) { bad++; console.log('  beda: ' + h + ' vs ' + K.toHex(K.encode(cmd, seq, pl))); }
      const d = K.decode(K.fromHex(h)); if (d.err || d.cmd !== cmd || d.seq !== seq) bad++;
    });
    CHECK(bad === 0, 'frame JS identik byte-per-byte dengan C++ (' + bad + ' beda)');
    const ana = lines.find((l) => l.startsWith('ANA ')).slice(4); const a = K.decodeAna(K.fromHex(ana));
    CHECK(a && a.enabled && !a.autoOff && a.clipFlag && a.valid && a.clipFrames === 3 && a.seq === 42 && a.bass === 100 && a.mid === 90 && a.treble === 65, 'payload analyzer C++ terbaca benar');
    CHECK(a && Math.abs(a.rms - 0x1234 / 32768) < 1e-9 && Math.abs(a.peak - 0.5) < 1e-9 && Math.abs(a.corr - (-64 / 127)) < 1e-9, 'skala RMS/puncak/korelasi');
    CHECK(a && Math.abs(a.crestDb - (20 * Math.log10(0.5) - 20 * Math.log10(0x1234 / 32768))) < 1e-9, 'crest factor = puncak/RMS (dB)');
  } else { CHECK(false, 'vektor C++ tidak ada: ' + vecFile + ' (jalankan lewat tests/run_tests.sh)'); }
  CHECK(K.decodeAna([1, 2, 3]) === null, 'payload analyzer salah panjang -> null');

  // ================= klien: SYNC, ACK =================
  { const { client, dev } = rig();
    const r = await client.request(K.CMD.PING, []);
    CHECK(r.ok && dev.received.length === 2, 'request pertama didahului SYNC (frame terkirim=' + dev.received.length + ')');
    CHECK(K.decode(K.fromHex(dev.received[0].slice(3))).cmd === K.CMD.SYNC, 'frame pertama = SYNC');
    CHECK(K.decode(K.fromHex(dev.received[1].slice(3))).seq === 201, 'seq pertama setelah SYNC(200) = 201');
    const r2 = await client.request(K.CMD.PING, []); CHECK(r2.ok && dev.received.length === 3, 'permintaan berikutnya tanpa SYNC'); }
  // perangkat sudah punya sesi lain (reload PWA): SYNC tetap diterima pada seq apa pun
  { const { client, dev } = rig(); dev.started = true; dev.lastSeq = 17;
    const r = await client.request(K.CMD.PING, []); CHECK(r.ok, 'sesi perangkat lama (lastSeq=17) -> SYNC lalu ACK'); }

  // ================= EQ batch lewat klien =================
  { const { client, dev } = rig(); const g = [10, 0, -5, 0, 0, 0, 0, 0, 0, 20];
    const r = await client.request(K.CMD.EQ_BATCH, K.toInt8Payload(g));
    CHECK(r.ok && dev.eq.join() === g.join() && dev.executed === 1, 'EQ batch diterapkan sekali (negatif int8 benar)');
    const z = await client.request(K.CMD.EQ_BATCH, K.toInt8Payload(new Array(10).fill(0))); CHECK(z.ok && dev.eq.every((x) => x === 0), 'reset EQ = batch nol');
    const rs = await client.request(K.CMD.EQ_RESTORE, []); CHECK(rs.ok && dev.eq.join() === g.join(), 'restore mengembalikan EQ sebelumnya');
    const bad = await client.request(K.CMD.EQ_BATCH, K.toInt8Payload([31, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    CHECK(!bad.ok && bad.reason === 'nack' && bad.nack === K.NACK.POLICY && /MODERATE/.test(bad.text) && dev.eq.join() === g.join(), '+3,1 dB ditolak firmware (policy), EQ tidak berubah'); }
  { const { client, dev } = rig({ bp: true }); const g = [10, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const r = await client.request(K.CMD.EQ_BATCH, K.toInt8Payload(g));
    CHECK(!r.ok && r.nack === K.NACK.BITPERFECT && /Bit-Perfect/.test(r.text) && dev.executed === 0, 'Bit-Perfect: NACK 8, tidak ada perubahan');
    const r2 = await client.request(K.CMD.EQ_RESTORE, []); CHECK(!r2.ok && r2.nack === K.NACK.BITPERFECT, 'Bit-Perfect: restore juga ditolak'); }
  { const { client } = rig(); const r = await client.request(K.CMD.EQ_RESTORE, []); CHECK(!r.ok && r.nack === K.NACK.NOSNAPSHOT, 'restore tanpa snapshot -> NACK 9'); }
  { const { client } = rig(); const r = await client.request(0x7F, []); CHECK(!r.ok && r.nack === K.NACK.CMD && /tidak dikenal/.test(r.text), 'perintah tak dikenal -> NACK 5'); }

  // ================= timeout / retry / duplikat =================
  { const { clk, client, dev } = rig(); await client.request(K.CMD.PING, []);
    dev.dropReplies = 2; const p = client.request(K.CMD.EQ_BATCH, K.toInt8Payload([10, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    await settle(); clk.advance(300); await settle(); clk.advance(300); await settle(); const r = await p;
    CHECK(r.ok && dev.executed === 1, 'ACK hilang 2x: berhasil lewat retry, dieksekusi TEPAT SEKALI (executed=' + dev.executed + ')');
    CHECK(client.stats.retries === 2, 'retry = 2 (' + client.stats.retries + ')'); }
  { const { clk, client, dev } = rig(); await client.request(K.CMD.PING, [])
    ; dev.dropReplies = 99; const p = client.request(K.CMD.EQ_BATCH, K.toInt8Payload([10, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    for (let i = 0; i < 5; i++) { await settle(); clk.advance(300); } const r = await p;
    CHECK(!r.ok && r.reason === 'timeout' && client.stats.retries === K.MAX_RETRY, 'semua balasan hilang: timeout setelah 3 retry');
    CHECK(/status tidak pasti/.test(K.resultText('EQ', r)), 'teks hasil jujur: status tidak pasti');
    CHECK(dev.executed === 1 && !client.isSynced(), 'perintah dieksekusi sekali; klien menandai sesi perlu SYNC');
    dev.dropReplies = 0; const n = dev.received.length; const r2 = await client.request(K.CMD.PING, []);
    CHECK(r2.ok && K.decode(K.fromHex(dev.received[n].slice(3))).cmd === K.CMD.SYNC, 'setelah timeout: SYNC ulang lalu normal kembali'); }
  { const { clk, client, dev } = rig(); await client.request(K.CMD.PING, []);
    dev.corruptNext = true; const p = client.request(K.CMD.PING, []); await settle(); clk.advance(300); await settle(); const r = await p;
    CHECK(r.ok && client.stats.crcBad === 1, 'balasan ber-CRC salah diabaikan lalu retry berhasil'); }
  { const { client, dev } = rig(); await client.request(K.CMD.PING, []); dev.reset();   // firmware reboot di tengah sesi
    const r = await client.request(K.CMD.EQ_BATCH, K.toInt8Payload([10, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    CHECK(r.ok && dev.executed === 1, 'firmware reset: tetap berhasil'); }
  { const { client, dev } = rig(); await client.request(K.CMD.PING, []); dev.lastSeq = 90;   // perangkat melompat seq -> NACK 4 -> SYNC otomatis
    const r = await client.request(K.CMD.EQ_BATCH, K.toInt8Payload([10, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    CHECK(r.ok && dev.executed === 1, 'NACK seq -> SYNC otomatis -> perintah diulang sekali dan dieksekusi sekali'); }

  // ================= batas FIFO, antrean, koalesensi, putus =================
  { const { client } = rig(); const r = await client.request(K.CMD.PING, new Array(24).fill(1));
    CHECK(!r.ok && r.reason === 'too_long', 'baris > 56 B tidak dikirim (FIFO vendor 64 B)'); }
  { // balasan TERTUNDA (USB nyata asinkron): tiga polling saat satu masih berjalan -> satu frame, tiga hasil
    const clk = makeClock(), dev = makeDevice(); dev.anaOn = true; let client; const sentLines = [];
    client = K.createClient({ send: (l) => { sentLines.push(l); dev.onLine(l); }, setTimer: clk.setTimer, clearTimer: clk.clearTimer, rand: () => 200 });
    client.setConnected(true);
    const flush = () => { while (dev.replies.length) client.onLine(dev.replies.shift()); };
    const pSync = client.request(K.CMD.PING, []); flush(); await pSync; sentLines.length = 0;
    const ps = [client.request(K.CMD.ANA_GET, [], { coalesceKey: 'ana' }), client.request(K.CMD.ANA_GET, [], { coalesceKey: 'ana' }), client.request(K.CMD.ANA_GET, [], { coalesceKey: 'ana' })];
    CHECK(sentLines.length === 1 && client.pending() === 1, 'polling ANA_GET dikoalesensi: 1 frame terkirim, 1 pekerjaan (frame=' + sentLines.length + ')');
    flush(); const rs = await Promise.all(ps);
    CHECK(rs.every((r) => r.ok && r.ana && r.ana.valid && r.ana.clipFrames === 3), 'ketiga pemanggil mendapat hasil yang sama'); }
  { const { client, dev } = rig(); await client.request(K.CMD.PING, []);
    const g1 = [10, 0, 0, 0, 0, 0, 0, 0, 0, 0], g2 = [0, 20, 0, 0, 0, 0, 0, 0, 0, 0];
    const p1 = client.request(K.CMD.EQ_BATCH, K.toInt8Payload(g1)), p2 = client.request(K.CMD.EQ_BATCH, K.toInt8Payload(g2)); await Promise.all([p1, p2]);
    CHECK(dev.eq.join() === g2.join() && dev.executed === 2, 'antrean berurutan: perintah terakhir yang berlaku'); }
  { const clk = makeClock(); const sent = []; const c = K.createClient({ send: (l) => sent.push(l), setTimer: clk.setTimer, clearTimer: clk.clearTimer, rand: () => 5 });
    c.setConnected(true); const p = c.request(K.CMD.PING, []); const p2 = c.request(K.CMD.PING, []); c.setConnected(false);
    const [a, b] = await Promise.all([p, p2]);
    CHECK(!a.ok && a.reason === 'disconnected' && !b.ok && clk.pendingTimers() === 0, 'putus USB: semua permintaan gagal "disconnected", tanpa timer menggantung');
    const r = await c.request(K.CMD.PING, []); CHECK(!r.ok && r.reason === 'disconnected', 'request saat putus ditolak'); }
  { const clk = makeClock(); const c = K.createClient({ send: () => {}, setTimer: clk.setTimer, clearTimer: clk.clearTimer, rand: () => 5 }); c.setConnected(true);
    const p = c.request(K.CMD.PING, []); for (let i = 0; i < 6; i++) { await settle(); clk.advance(300); } const r = await p;
    CHECK(!r.ok && r.reason === 'sync_failed', 'firmware tanpa protokol AI (tak membalas SYNC): gagal "sync_failed", bukan menggantung'); 
    CHECK(/GAGAL/.test(K.resultText('X', r)), 'teks gagal'); }

  // ================= kebijakan EQ =================
  { const p = K.DEFAULT_POLICY, z = new Array(10).fill(0);
    CHECK(K.validateGains(z, p).ok, 'nol valid');
    let g = z.slice(); g[3] = 30; CHECK(K.validateGains(g, p).ok, '+3,0 boleh'); g[3] = 31; CHECK(K.validateGains(g, p).code === 'policy' && K.validateGains(g, p).band === 3, '+3,1 ditolak policy');
    g[3] = -30; CHECK(K.validateGains(g, p).ok, '-3,0 boleh'); g[3] = -31; CHECK(K.validateGains(g, p).code === 'policy', '-3,1 ditolak');
    g[3] = 121; CHECK(K.validateGains(g, p).code === 'range', '>12 dB: range'); g[3] = 1.5; CHECK(K.validateGains(g, p).code === 'int', 'bukan integer');
    CHECK(K.validateGains(z.slice(0, 9), p).code === 'count' && K.validateGains(null, p).code === 'count', 'jumlah band');
    const wide = K.makePolicy({ maxAbs: 60, maxBoost: 50 }); g = z.slice(); g[0] = 50; g[1] = -60; CHECK(K.validateGains(g, wide).ok, 'kebijakan dapat dikonfigurasi (agresivitas lebih tinggi)');
    g[0] = 51; CHECK(!K.validateGains(g, wide).ok, 'batas boost terkonfigurasi berlaku'); }
  { const c = K.clampToPolicy([100, -100, 5, 0, NaN, 31, -31, 30, -30, 120], K.DEFAULT_POLICY);
    CHECK(c.gains.join() === '30,-30,5,0,0,30,-30,30,-30,30' && c.clipped === 5 && K.validateGains(c.gains).ok, 'clamp ke kebijakan + hitung band terpotong (' + c.gains + ' / ' + c.clipped + ')'); }
  { const s = K.scaleGains([30, -30, 10, -5, 0, 1, 2, 3, 4, 5], 50);
    CHECK(s.join() === '15,-15,5,-3,0,1,1,2,2,3', 'strength 50% simetris, setengah menjauhi nol (' + s + ')');
    CHECK(K.scaleGains([30, -30], 0).every((x) => x === 0 && !Object.is(x, -0)), 'strength 0% = flat (tanpa -0)');
    CHECK(K.scaleGains([30, -30], 100).join() === '30,-30' && K.scaleGains([30], 250).join() === '30' && K.scaleGains([30], -5).join() === '0', 'strength dijepit 0..100'); }
  { const a = K.headroomAdvice([30, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0); CHECK(a.warn && a.suggestPreampDb === -3 && /preamp/.test(a.text), 'boost +3 dB: saran preamp -3 dB');
    CHECK(!K.headroomAdvice([-30, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0).warn && !K.headroomAdvice([30, 0, 0, 0, 0, 0, 0, 0, 0, 0], -3).warn, 'tanpa boost / sudah dikompensasi: tanpa peringatan'); }
  CHECK(K.toInt8Payload([-30, 30, -1, 0]).join() === '226,30,255,0', 'int8 two\'s complement');

  // ================= model status & analyzer: jujur =================
  { const s = K.statusModel({ byp: 1, sr: 96000, ps: 1, ld: 423, lv: 1, late: 0, und: 0 }, { connected: true, linkOk: true, internet: false });
    CHECK(s.eqBlocked && /Bit-Perfect/.test(s.eqBlockedText) && s.internet === 'OFFLINE' && s.cloud === 'OFFLINE' && !s.cloudActive && /OFF/.test(s.ai), 'offline + Bit-Perfect: cloud OFFLINE, AI tidak berpura-pura aktif');
    CHECK(s.sampleRate === '96.0 kHz' && s.dspLoad === '42.3%' && s.lateUnder === 'late 0 • underrun 0', 'status perangkat');
    const s2 = K.statusModel({}, { connected: true, linkOk: true, internet: true });
    CHECK(!s2.cloudActive && /BELUM DIKONFIGURASI/.test(s2.cloud) && !s2.eqBlocked, 'online tanpa Cloud AI: "belum tersedia", bukan "aktif"');
    CHECK(K.statusModel({}, { connected: false }).device === 'TERPUTUS' && K.statusModel({}, { connected: true, linkOk: false }).link.indexOf('TIDAK MERESPONS') === 0, 'status putus / link AI tak merespons');
    CHECK(K.statusModel({}, { connected: true, cloud: { status: 'connected' } }).cloudActive, 'cloud aktif HANYA bila status connected'); }
  { const v = K.analyzerView(K.decodeAna([0x0D, 0x34, 0x12, 0, 0x40, 100, 90, 65, 0xC0, 3, 1]), {});
    CHECK(v.valid && v.bassPct === 39 && v.midPct === 35 && v.treblePct === 25 && v.bassPct + v.midPct + v.treblePct >= 99 && /CLIPPING/.test(v.clip) && v.rms.endsWith('dB'), 'tampilan analyzer');
    CHECK(K.analyzerView(null, {}).status === 'TIDAK AKTIF' && K.analyzerView(null, { polling: true }).status === 'MENUNGGU DATA', 'tanpa data');
    CHECK(/OTOMATIS/.test(K.analyzerView(K.decodeAna([0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).status), 'auto-off firmware ditampilkan');
    CHECK(K.analyzerView(K.decodeAna([0x00, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).status === 'MATI', 'analyzer mati');
    const sil = K.decodeAna([0x09, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); CHECK(sil.rmsDb === -Infinity && sil.crestDb === null && K.analyzerView(sil).rms === '-∞', 'hening: -∞ dan crest tidak dihitung'); }
  CHECK(K.resultText('EQ', { ok: true }) === 'EQ: DITERIMA firmware' && /DITOLAK firmware/.test(K.resultText('EQ', { ok: false, reason: 'nack', text: 'x' })) && /terputus/.test(K.resultText('EQ', { ok: false, reason: 'disconnected' })), 'teks hasil');

  console.log('test_ai_center: ' + pass + ' lolos, ' + fail + ' gagal');
  process.exit(fail ? 1 : 0);
})();
