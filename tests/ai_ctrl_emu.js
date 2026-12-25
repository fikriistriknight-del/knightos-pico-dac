// Perangkat palsu bersama (salinan dari test_ai_ctrl.js, Fase 4) untuk tes chat Fase 5B. Meniru semantik serial_ctrl.h secara INDEPENDEN dari ai_ctrl.modelApply.
'use strict';
// ---------- perangkat palsu ----------
function makeDevice(opt) {
  opt = opt || {};
  const dev = {
    connected: opt.connected !== false, sent: [], syncs: 0, dirty: 0,
    state: Object.assign({ t: 'state', sr: 48000, out: 0, test: 0, preset: 0, dirty: 0, names: ['P1:FLAT', 'P2:BASS', 'P3:VOCAL', 'P4:GAMING', 'P5:CUSTOM'], vuEn: 1, vuSens: 100, byp: 0, eqEn: 0, eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preEn: 0, pre: 0, balEn: 0, bal: 0, cfEn: 0, cf: 35, ngtEn: 0, ngt: 50, limEn: 1, limM: 1, limTh: -10, fadeEn: 1, fadeMs: 40, pen: 1, pab: 1, ps: 1, dm: 0, ver: '0.7.1-dev' }, opt.state || {}),
    presets: [0, 1, 2, 3, 4].map((i) => ({ eqEn: i === 1 ? 1 : 0, eq: i === 1 ? [60, 50, 40, 20, 0, 0, 0, 0, 0, 0] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], pre: i === 4 ? 150 : 0, preEn: i === 4 ? 1 : 0 })),
    telemetry: { t: 'vu', l: 500, r: 250, gr: 15, sr: 48000, act: 1, mute: 0, test: 0 }
  };
  dev.fw = JSON.parse(JSON.stringify(dev.state));          // state FIRMWARE terpisah dari state UI (UI diperbarui optimis oleh ai_ctrl)
  const S = () => dev.fw, db = (s) => Math.round(parseFloat(s) * 10), clampi = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const onOff = (s) => s === 'ON';
  function fw(line) {                       // semantik firmware (independen)
    const t = line.trim().toUpperCase().split(/\s+/), c = t[0], s = S();
    if (/^P[1-5]$/.test(c)) { const p = dev.presets[+c[1] - 1]; s.preset = +c[1] - 1; Object.assign(s, { eqEn: p.eqEn, eq: p.eq.slice(), pre: p.pre, preEn: p.preEn }); return; }
    if (c === 'GET_STATE') return;
    if (c === 'EQ') { if (t[1] === 'FLAT') { s.eq = s.eq.map(() => 0); s.eqEn = 0; } else if (t.length >= 3) { for (let i = 0; i < 10 && i + 1 < t.length; i++) s.eq[i] = clampi(db(t[i + 1]), -120, 120); s.eqEn = 1; } else s.eqEn = onOff(t[1]) ? 1 : 0; }
    else if (c === 'EQB') { const b = +t[1] - 1, g = clampi(db(t[2]), -120, 120); s.eq[b] = g; if (g !== 0) s.eqEn = 1; }
    else if (c === 'PRE') { if (t[1] === 'ON' || t[1] === 'OFF') s.preEn = onOff(t[1]) ? 1 : 0; else { s.pre = clampi(db(t[1]), -240, 240); s.preEn = s.pre !== 0 ? 1 : 0; } }
    else if (c === 'BAL') { if (t[1] === 'ON' || t[1] === 'OFF') s.balEn = onOff(t[1]) ? 1 : 0; else { s.bal = clampi(db(t[1]), -60, 60); s.balEn = s.bal !== 0 ? 1 : 0; } }
    else if (c === 'CF') { if (t[1] === 'ON' || t[1] === 'OFF') s.cfEn = onOff(t[1]) ? 1 : 0; else { s.cf = clampi(+t[1], 10, 100); s.cfEn = 1; } }
    else if (c === 'NIGHT') { if (t[1] === 'ON' || t[1] === 'OFF') s.ngtEn = onOff(t[1]) ? 1 : 0; else { s.ngt = clampi(+t[1], 10, 100); s.ngtEn = 1; } }
    else if (c === 'LIM') { if (t[1] === 'OFF') { s.limEn = 0; s.limM = 0; } else if (t[1] === 'HARD') { s.limEn = 1; s.limM = 2; } else { s.limEn = 1; s.limM = 1; } }
    else if (c === 'LIMTH') s.limTh = clampi(db(t[1]), -240, 0);
    else if (c === 'FADE') { if (t[1] === 'ON' || t[1] === 'OFF') s.fadeEn = onOff(t[1]) ? 1 : 0; else { s.fadeMs = clampi(+t[1], 10, 200); s.fadeEn = 1; } }
    else if (c === 'BYP') s.byp = onOff(t[1]) ? 1 : 0;
  }
  dev.io = {
    getState: () => dev.state,
    sendCmd: async (l) => { if (opt.sendFails) throw new Error('usb'); dev.sent.push(l); if (!opt.ignore || !opt.ignore.test(l)) fw(l); },
    sync: () => { dev.syncs++; }, markDirty: () => { dev.dirty++; },
    isConnected: () => dev.connected, getTelemetry: () => dev.telemetry, pwaVersion: 'v0.7.1-dev-f4',
    refresh: opt.noRefresh ? undefined : async () => { dev.sent.push('GET_STATE'); if (opt.refreshNull) return null; dev.state = JSON.parse(JSON.stringify(dev.fw)); return dev.state; }   // seperti index.html: state = msg (objek baru)
  };
  return dev;
}
module.exports = { makeDevice };
