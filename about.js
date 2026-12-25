// about.js (Fase 2C) — kartu info Knight: logo di sidebar (button.logo) membuka dialog kecil.
// Murni UI: tidak menyentuh jalur kontrol perangkat/audio. Markup dialog ada statis di index.html (#kdAbout); modul ini hanya mengatur perilaku.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.KnightAbout = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SUPPORT = 'claude/chatgpt/gemini';
  const DEVELOPER = 'Siknight? (Fikry)';

  // Teks versi dari #sideVer (versi firmware, kosong bila belum terhubung) + versi PWA dari <meta name="kd-version">. Tidak mengarang.
  function versionText(fwText, pwaVer) {
    const parts = [];
    if (pwaVer) parts.push('PWA v' + pwaVer);
    const fw = String(fwText || '').trim();
    parts.push(fw ? fw : 'firmware: belum terhubung');
    return parts.join(' • ');
  }

  function mount(o) {
    const doc = o.doc, $ = (id) => doc.getElementById(id);
    const btn = $('kdLogoBtn'), back = $('kdAbout'), close = $('kdAboutClose'), ver = $('kdAboutVer');
    if (!btn || !back || !close) return null;
    let open = false;
    const meta = () => { const m = doc.querySelector('meta[name="kd-version"]'); return m ? m.getAttribute('content') : ''; };
    function show() {
      if (open) return; open = true;
      const side = $('sideVer'); if (ver) ver.textContent = versionText(side ? side.textContent : '', meta());
      back.hidden = false; btn.setAttribute('aria-expanded', 'true');
      try { close.focus(); } catch (e) { /* abaikan */ }
    }
    function hide() {
      if (!open) return; open = false;
      back.hidden = true; btn.setAttribute('aria-expanded', 'false');
      try { btn.focus(); } catch (e) { /* abaikan */ }
    }
    btn.addEventListener('click', show);
    close.addEventListener('click', hide);
    back.addEventListener('click', (ev) => { if (ev.target === back) hide(); });          // klik di luar kartu
    doc.addEventListener('keydown', (ev) => {
      if (!open) return;
      if (ev.key === 'Escape') { ev.preventDefault(); hide(); }
      else if (ev.key === 'Tab') { ev.preventDefault(); try { close.focus(); } catch (e) { /* abaikan */ } }   // satu-satunya elemen fokus di dalam dialog
    });
    return { show, hide, isOpen: () => open };
  }
  return { SUPPORT, DEVELOPER, versionText, mount };
});
