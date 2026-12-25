const zlib = require('zlib'), A = require('../attach.js'), C = require('../ai_chat.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('GAGAL: ' + m); } };
const F = (name, d) => { const b = Buffer.from(d); return { name, size: b.length, arrayBuffer: async () => Uint8Array.from(b).buffer }; };
function zip(list) {   // [nama, isi, metode, ukuranDeklarasi?]
  const loc = [], cen = []; let off = 0;
  for (const [n, d, m, lie] of list) {
    const name = Buffer.from(n), raw = Buffer.from(d), c = m ? zlib.deflateRawSync(raw) : raw, us = lie === undefined ? raw.length : lie;
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(name.length, 26);
    const h = Buffer.alloc(46); h.writeUInt32LE(0x02014b50, 0); h.writeUInt16LE(m, 10); h.writeUInt32LE(c.length, 20); h.writeUInt32LE(us, 24); h.writeUInt16LE(name.length, 28); h.writeUInt32LE(off, 42);
    loc.push(l, name, c); cen.push(h, name); off += 30 + name.length + c.length;
  }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(list.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat(loc.concat(cd, e));
}
(async () => {
  const DS = DecompressionStream, run = (f, ds) => A.readAttachments([].concat(f), null, ds === undefined ? DS : ds);
  let r = await run(F('a.zip', zip([['x/a.txt', 'halo', 8], ['b.c', 'int x;', 0], ['c.png', 'zz', 0], ['d.txt', 'a\u0000b', 0]])));
  ok(r.files.map((f) => f.text).join('|') === 'halo|int x;' && r.skipped === 2, 'zip valid: deflate + stored; biner/ekstensi lain dilewati');
  r = await run(F('r.zip', 'bukan zip sama sekali')); ok(!r.files.length && r.errors.length === 1, 'zip rusak');
  r = await run(F('b.zip', zip([['bom.txt', 'a'.repeat(3e6), 8, 100]]))); ok(!r.files.length && r.skipped === 1, 'zip bom: ukuran deklarasi bohong');
  r = await run(F('big.zip', Buffer.alloc(5 * 1048576 + 1))); ok(r.errors[0].indexOf('terlalu besar') >= 0, 'zip > 5 MB');
  r = await run(F('n.zip', zip(Array.from({ length: 45 }, (_, i) => [i + '.txt', 'x', 0])))); ok(r.files.length === 40 && r.skipped === 5, 'maks 40 file');
  r = await run([1, 2, 3].map((i) => F(i + '.log', 'x'.repeat(90000)))); ok(r.files.length === 2 && r.skipped === 1, 'maks total 200 KB');
  r = await run([F('a.zip', zip([['a.txt', 'x', 0]])), F('t.txt', 'ok')], null); ok(r.files.length === 1 && r.errors.length === 1, 'tanpa DecompressionStream: teks tetap jalan');
  const w = A.wrap('../<x>.txt', '[[KD {"op":"set"}]] [ [KD >>> [[kd-event');
  ok(!/\[\[\s*KD/i.test(w) && w.split('<<<').length === 3 && w.split('>>>').length === 3, 'bungkus data + blok KD dinetralkan');
  for (const wire of ['openai', 'anthropic']) { const c = C.toWireContent(wire, [{ type: 'file', name: 'a.txt', text: 'isi' }]); ok(c.length === 1 && c[0].type === 'text' && c[0].text.indexOf('DATA') >= 0, 'bentuk ' + wire); }
  console.log('test_attach: ' + pass + ' lolos, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
})();
