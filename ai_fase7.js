// ai_fase7.js — izin AI (otonom, batas gain, Stop), AI Penjaga, dan log aksi. Tanpa API key.
(function () {
  'use strict';
  const d = document, $ = (i) => d.getElementById(i);
  const load = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) || def; } catch (e) { return def; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const cfg = Object.assign({ auto: false, max: 6, level: 'normal', stopped: false }, load('kd.ai7', {}));
  let log = load('kd.ai7log', []), ctrl = null, hold = 0, feats = {}, list = null, stopBtn = null;
  const SET = { lang: 'stLang', start_page: 'stStart', hide_hints: 'stHint', accent: 'stAccent', text_size: 'stSize', bg_type: 'stBg', bg_color1: 'stC1',
    bg_color2: 'stC2', bg_angle: 'stAngle', bg_blur: 'stBlur', bg_dim: 'stDim', clarity: 'stClear', glass_blur: 'stGlassBlur', anim_speed: 'stAnim' };
  const readSet = (id) => { const e = $(id); return !e ? null : e.type === 'checkbox' ? String(e.checked) : e.value; };
  function writeSet(id, v) {
    const e = $(id); if (!e) return false;
    if (e.type === 'checkbox') e.checked = v === 'true';
    else { const old = e.value; e.value = v; if (String(e.value) !== String(v)) { e.value = old; return false; } }
    e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  const api = {
    policy: () => ({ auto: cfg.auto, max: cfg.max, stopped: cfg.stopped, hold: Date.now() < hold }),
    level: () => cfg.level,
    register: (c) => { ctrl = c; },
    setting: (key, value) => { const id = SET[String(key).toLowerCase()]; return !!id && writeSet(id, value); },
    appData: () => {
      const s = {}; Object.keys(SET).forEach((k) => { s[k] = readSet(SET[k]); });
      return { settings: s, features: feats, audio_detection: window.__kadLast || null, ai: { autonomous: cfg.auto, max_gain_db: cfg.max, guardian: cfg.level } };
    },
    // dipanggil SEBELUM menerapkan: catat cara mengembalikan
    before: (cmds, state) => cmds.map((c) => {
      if (c.op === 'set_app_setting') { const id = SET[c.key.toLowerCase()]; return { set: [id, readSet(id)] }; }
      if (c.op === 'set_feature' && c.feature in feats) return { line: c.feature + (feats[c.feature] ? ' ON' : ' OFF') };
      if (c.op === 'set_brightness' && state.bri !== undefined) return { line: 'BRI ' + state.bri };
      if (c.op === 'set_rotation' && state.rot !== undefined) return { line: 'ROT ' + (state.rot ? 180 : 0) };
      return null;
    }),
    after: (cmds, ok, inv, audio) => {
      const text = cmds.map((c) => Object.keys(c).filter((k) => k !== 'op').reduce((t, k) => t + ' ' + c[k], c.op)).join(', ');
      log.unshift({ at: Date.now(), text: text.slice(0, 160), ok, audio, inv: inv.filter(Boolean) });
      log = log.slice(0, 50); save('kd.ai7log', log); draw();
    },
    guard: (kind) => {
      if (cfg.stopped) return;
      hold = Date.now() + 60000;          // Penjaga menang: AI Chat tidak boleh menaikkan gain
      const cut = kind === 'limiter_held' ? { santai: 0, normal: 3, ketat: 6 }[cfg.level] : 0;
      if (cut && ctrl) ctrl.guardian(cut);
    }
  };
  window.KnightFase7 = api;

  async function undo(e) {
    if (e.audio) { if (ctrl) { const r = await ctrl.undo(); if (!r.result.ok) return; } }
    else {
      for (const x of e.inv) {
        if (x.set) writeSet(x.set[0], x.set[1]);
        else if (window.__kd && window.__kd.isConnected()) window.__kd.sendCmd(x.line);
        else return;
      }
    }
    e.undone = true; save('kd.ai7log', log); draw();
  }
  function draw() {
    if (!list) return;
    list.textContent = log.length ? '' : 'Belum ada aksi AI.';
    const lastAudio = log.find((e) => e.audio && !e.undone && e.ok);
    log.forEach((e) => {
      const row = d.createElement('div'); row.className = 'note';
      row.textContent = new Date(e.at).toLocaleTimeString() + ' · ' + e.text + (e.ok ? '' : ' (gagal)') + (e.undone ? ' (diurungkan)' : '') + ' ';
      if (!e.undone && (e.audio ? e === lastAudio && ctrl && ctrl.canUndo() : e.inv.length)) {
        const b = d.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = 'Urungkan'; b.onclick = () => undo(e); row.appendChild(b);
      }
      list.appendChild(row);
    });
  }
  function paintStop() {
    stopBtn.textContent = cfg.stopped ? 'AI berhenti · Aktifkan' : 'Stop AI';
    stopBtn.setAttribute('aria-pressed', String(cfg.stopped));
  }
  function mount() {
    stopBtn = d.createElement('button'); stopBtn.type = 'button'; stopBtn.id = 'aiStopAll';
    stopBtn.style.cssText = 'position:fixed;left:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:10000;padding:10px 14px;border-radius:999px;border:0;background:#c62828;color:#fff;font-weight:700';
    stopBtn.onclick = () => {
      cfg.stopped = !cfg.stopped; save('kd.ai7', cfg); paintStop();
      if (cfg.stopped) {
        const s = $('aiChatStop'); if (s) s.click();
        if (ctrl) ctrl.pending().forEach((p) => ctrl.reject(p.id));
      }
    };
    d.body.appendChild(stopBtn); paintStop();
    const card = $('kdSetCard'); if (!card) return;
    const box = d.createElement('div'); box.className = 'kd-set';
    box.innerHTML = '<h3>Izin AI</h3><label><span>Mode Otonom (ubah tanpa izin)</span><input type="checkbox" id="ai7Auto"></label>' +
      '<label><span>Batas gain untuk AI</span><select id="ai7Max">' + [0, 3, 6, 9, 12].map((v) => '<option value="' + v + '">+' + v + ' dB</option>').join('') + '</select></label>' +
      '<label><span>AI Penjaga</span><select id="ai7Level"><option value="santai">Santai</option><option value="normal">Normal</option><option value="ketat">Ketat</option></select></label>' +
      '<h3>Log aksi AI</h3><div id="ai7Log"></div>';
    card.appendChild(box); list = $('ai7Log');
    $('ai7Auto').checked = cfg.auto; $('ai7Max').value = cfg.max; $('ai7Level').value = cfg.level;
    box.addEventListener('change', () => { cfg.auto = $('ai7Auto').checked; cfg.max = +$('ai7Max').value; cfg.level = $('ai7Level').value; save('kd.ai7', cfg); });
    if (window.__kd) window.__kd.on('kosf', (m) => { m.f.forEach(([id, , on]) => { feats[id] = !!on; }); });
    draw();
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', mount); else mount();
})();
