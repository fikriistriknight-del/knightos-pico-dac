// Emulator perangkat Knight-DAC untuk tes AI Center: aturan sama dengan src/serial_ctrl.h aiHandle. BUKAN hardware.
'use strict';
const K = require('../ai_center.js');
// ---------- timer manual ----------
function makeClock() {
  let now = 0, id = 0; const timers = new Map();
  return {
    setTimer: (f, ms) => { const i = ++id; timers.set(i, { at: now + ms, f }); return i; },
    clearTimer: (i) => timers.delete(i),
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let best = null;
        for (const [i, t] of timers) if (t.at <= end && (!best || t.at < best.t.at)) best = { i, t };
        if (!best) break;
        now = best.t.at; timers.delete(best.i); best.t.f();
      }
      now = end;
    },
    pendingTimers: () => timers.size
  };
}

// ---------- emulator perangkat (aturan sama dengan aiHandle) ----------
function makeDevice(o) {
  o = o || {};
  const d = {
    started: false, lastSeq: 0, lastReply: null, eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], prev: null, bp: !!o.bp,
    executed: 0, anaOn: false, anaUnits: 20, dropReplies: 0, corruptNext: false, ana: true, policyMaxAbs: o.policyMaxAbs || 30, replies: [], received: []
  };
  d.reset = () => { d.started = false; d.lastReply = null; };
  d.sendReply = (frame) => {
    if (d.dropReplies > 0) { d.dropReplies--; return; }
    let f = frame.slice();
    if (d.corruptNext) { f[f.length - 1] ^= 1; d.corruptNext = false; }
    d.replies.push(K.toLine(f));
  };
  d.onLine = (line) => {
    d.received.push(line);
    const b = K.fromHex(line.slice(3)); const r = b ? K.decode(b) : { err: K.NACK.FORMAT };
    if (r.err) { d.sendReply(K.encode(K.CMD.NACK, b && b.length > 3 ? b[3] : 0, [b && b.length > 2 ? b[2] : 0, r.err])); return; }
    const reply = (cmd, pl, cache) => { const fr = K.encode(cmd, r.seq, pl); if (cache) d.lastReply = fr; d.sendReply(fr); };
    if (r.cmd === K.CMD.SYNC) { d.started = true; d.lastSeq = r.seq; d.lastReply = null; reply(K.CMD.ACK, [r.cmd], true); return; }
    let v = !d.started ? 'new' : (r.seq === d.lastSeq ? 'dup' : (r.seq === ((d.lastSeq + 1) & 255) ? 'new' : 'bad'));
    if (v === 'dup' && d.lastReply) { d.sendReply(d.lastReply); return; }
    if (v === 'bad') { reply(K.CMD.NACK, [r.cmd, K.NACK.SEQ], false); return; }
    let nack = 0;
    switch (r.cmd) {
      case K.CMD.PING: break;
      case K.CMD.EQ_BATCH: {
        if (r.payload.length !== 10) { nack = K.NACK.LEN; break; }
        const g = r.payload.map((x) => (x > 127 ? x - 256 : x));
        if (d.bp) { nack = K.NACK.BITPERFECT; break; }
        if (g.some((x) => x < -120 || x > 120)) { nack = K.NACK.RANGE; break; }
        if (g.some((x) => x > 30 || x < -d.policyMaxAbs)) { nack = K.NACK.POLICY; break; }
        d.prev = d.eq.slice(); d.eq = g; d.executed++; break;
      }
      case K.CMD.EQ_RESTORE: {
        if (d.bp) { nack = K.NACK.BITPERFECT; break; }
        if (!d.prev) { nack = K.NACK.NOSNAPSHOT; break; }
        const cur = d.eq; d.eq = d.prev; d.prev = cur; d.executed++; break;
      }
      case K.CMD.ANA_CFG: {
        if (r.payload.length !== 2 || r.payload[0] > 1 || r.payload[1] < 10 || r.payload[1] > 25) { nack = K.NACK.RANGE; break; }
        d.anaOn = r.payload[0] === 1; d.anaUnits = r.payload[1]; break;
      }
      case K.CMD.ANA_GET: {
        d.started = true; d.lastSeq = r.seq;
        // analyzer DEFAULT OFF (seperti firmware): flag enabled/valid hanya bila dinyalakan lewat ANA_CFG
        const flags = d.anaOn ? 0x0D : 0x00;
        reply(K.CMD.ANA_DATA, [flags, 0x34, 0x12, 0x00, 0x40, 100, 90, 65, 0xC0, 3, 42], true); return;
      }
      default: nack = K.NACK.CMD;
    }
    d.started = true; d.lastSeq = r.seq;
    if (nack) reply(K.CMD.NACK, [r.cmd, nack], true); else reply(K.CMD.ACK, [r.cmd], true);
  };
  return d;
}
module.exports = { makeClock, makeDevice };
