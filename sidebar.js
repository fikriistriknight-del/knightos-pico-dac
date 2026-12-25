// sidebar.js (v0.8.0 Fase 3) — sidebar kaca: kapsul ringkas <-> panel terbuka, pencarian menu, penanda aktif yang bergeser, strip aksi.
// Murni UI: tidak menyentuh jalur kontrol perangkat/audio. Markup statis ada di index.html (#side); modul ini hanya mengatur perilaku.
// Navigasi tidak diubah: tombol menu tetap memakai data-go dan handler showTab milik index.html.
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.KnightSide = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const KEY = 'kd.side', STATES = ['open', 'rail'], THEMES = ['dark', 'light', 'mono'];
  const MOBILE_Q = '(max-width: 899px)';

  // ---------- fungsi murni (diuji di tes) ----------
  const isState = (s) => STATES.indexOf(s) >= 0;
  // Di HP panel selalu berbentuk terbuka (laci); pilihan ringkas hanya berlaku di desktop.
  const effectiveState = (pref, mobile) => (mobile ? 'open' : (isState(pref) ? pref : 'open'));
  const nextTheme = (cur) => THEMES[(Math.max(0, THEMES.indexOf(cur)) + 1) % THEMES.length];
  const fold = (s) => { s = String(s == null ? '' : s).toLowerCase(); try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* abaikan */ } return s.trim(); };
  // Cocok bila SEMUA kata pencarian muncul di label (tanpa memandang huruf besar/kecil & aksen). Kosong = semua cocok.
  function matches(label, query) {
    const q = fold(query); if (!q) return true;
    const l = fold(label); return q.split(/\s+/).every((w) => l.indexOf(w) >= 0);
  }
  // Teks status koneksi untuk kartu bawah: hanya dua keadaan yang benar-benar diketahui halaman.
  const connText = (online) => (online ? 'Terhubung' : 'Terputus');
  const cap = (t) => { t = String(t || '').trim().toLowerCase(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };

  // ---------- pemasangan ----------
  // o: { doc, win, storage }
  function mount(o) {
    const doc = o.doc, win = o.win || doc.defaultView, st = o.storage || null, $ = (id) => doc.getElementById(id);
    const side = $('side'), nav = $('nav'), toggle = $('sdToggle'), input = $('navSearch'), sbtn = $('sdSearchBtn'), ind = $('sdInd'), empty = $('navEmpty');
    if (!side || !nav) return null;
    const html = doc.documentElement;
    const get = () => { try { return st && st.getItem(KEY); } catch (e) { return null; } };
    const put = (v) => { try { if (st) { if (v === null) st.removeItem(KEY); else st.setItem(KEY, v); } } catch (e) { /* abaikan */ } };
    const mq = () => { try { return !!(win.matchMedia && win.matchMedia(MOBILE_Q).matches); } catch (e) { return false; } };
    const items = () => Array.prototype.slice.call(nav.querySelectorAll('button[data-go]'));
    const labelOf = (b) => { const s = b.querySelector('span'); return (s ? s.textContent : b.textContent).trim(); };
    let pref = isState(get()) ? get() : null, state = 'open', mobile = mq(), resizeTm = 0;

    // ----- bentuk panel -----
    function renderState() {
      state = effectiveState(pref, mobile);
      side.dataset.state = state; side.dataset.pref = pref || 'open';
      const open = state === 'open';
      if (toggle) {
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        toggle.setAttribute('aria-label', mobile ? 'Tutup menu' : (open ? 'Ciutkan menu' : 'Perluas menu'));
      }
      // Bentuk ringkas: label disembunyikan secara visual, jadi beri tooltip + keluarkan kolom cari dari urutan Tab.
      items().forEach((b) => { if (open) b.removeAttribute('title'); else b.setAttribute('title', labelOf(b)); });
      if (input) { input.tabIndex = open ? 0 : -1; if (open) input.removeAttribute('aria-hidden'); else input.setAttribute('aria-hidden', 'true'); }
      place();
    }
    // Setelah morph lebar selesai, beri tahu grafik/kanvas supaya mengukur ulang (tanpa mengubah perilaku audio).
    function pokeResize() {
      if (!win.setTimeout) return; win.clearTimeout(resizeTm);
      resizeTm = win.setTimeout(() => { try { win.dispatchEvent(new win.Event('resize')); } catch (e) { /* abaikan */ } }, 520);
    }
    function setPref(p) { if (!isState(p)) return; pref = p; put(p); renderState(); pokeResize(); }
    function onToggle() {
      if (mobile) { doc.body.classList.remove('menu-open'); return; }
      setPref(state === 'open' ? 'rail' : 'open');
    }
    function reset() { pref = null; put(null); if (input) input.value = ''; filter(''); renderState(); pokeResize(); }

    // ----- penanda menu aktif (satu elemen yang bergeser) + label vertikal + aria-current -----
    function place() {
      const act = nav.querySelector('button[data-go].active'), vl = $('sdVLabel');
      items().forEach((b) => { if (b === act) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      if (vl) vl.textContent = act ? labelOf(act) : '';
      if (!ind) return;
      if (!act || act.hidden) { ind.dataset.on = '0'; return; }
      const first = ind.dataset.ready !== '1';
      ind.style.height = act.offsetHeight + 'px';
      ind.style.transform = 'translate3d(0,' + act.offsetTop + 'px,0)';
      ind.dataset.on = '1';
      if (first) { ind.dataset.ready = '1'; side.dataset.ind = '1'; }   // tanpa transisi di penempatan pertama
    }

    // ----- pencarian menu -----
    function filter(q) {
      let shown = 0, idx = 0, grpVisible = false, grp = null;
      const flush = () => { if (grp) grp.hidden = !grpVisible; };
      Array.prototype.forEach.call(nav.children, (el) => {
        if (el.classList && el.classList.contains('sd-grp')) { flush(); grp = el; grpVisible = false; return; }
        if (el.tagName === 'BUTTON' && el.dataset.go) {
          const ok = matches(labelOf(el), q); el.hidden = !ok;
          if (ok) { shown++; grpVisible = true; el.style.setProperty('--i', String(Math.min(idx++, 14))); }
        }
      });
      flush();
      if (empty) empty.hidden = shown > 0 || !fold(q);
      place();
      return shown;
    }
    function focusSearch() {
      if (mobile) doc.body.classList.add('menu-open');
      else if (state !== 'open') setPref('open');
      if (input) { input.removeAttribute('aria-hidden'); input.tabIndex = 0; try { input.focus(); } catch (e) { /* abaikan */ } }
    }

    // ----- strip aksi: hanya meneruskan klik ke kontrol yang sudah ada -----
    const click = (id) => { const e = $(id); if (e) e.click(); };
    const bind = (id, fn) => { const e = $(id); if (e) e.addEventListener('click', fn); };
    bind('sdConnect', () => click('btnConnect'));
    bind('sdAbout', () => click('kdLogoBtn'));
    bind('sdTheme', () => {
      const cur = html.dataset.theme, want = nextTheme(cur), b = doc.querySelector('.kd-theme[data-theme="' + want + '"]');
      if (b) b.click();
    });
    if (toggle) toggle.addEventListener('click', onToggle);
    if (sbtn) sbtn.addEventListener('click', focusSearch);
    if (input) {
      input.addEventListener('input', () => filter(input.value));
      input.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); input.value = ''; filter(''); try { input.blur(); } catch (e) { /* abaikan */ } }
        else if (ev.key === 'Enter') { const f = items().filter((b) => !b.hidden)[0]; if (f) { ev.preventDefault(); f.click(); } }
        else if (ev.key === 'ArrowDown') { const f = items().filter((b) => !b.hidden)[0]; if (f) { ev.preventDefault(); try { f.focus(); } catch (e) { /* abaikan */ } } }
      });
    }
    // Panah atas/bawah di antara menu; Home/End ke ujung. Enter/Spasi tetap native (button).
    nav.addEventListener('keydown', (ev) => {
      const k = ev.key; if (['ArrowDown', 'ArrowUp', 'Home', 'End'].indexOf(k) < 0) return;
      const vis = items().filter((b) => !b.hidden), i = vis.indexOf(doc.activeElement); if (!vis.length) return;
      let n = i;
      if (k === 'ArrowDown') n = i < 0 ? 0 : Math.min(vis.length - 1, i + 1); else if (k === 'ArrowUp') n = i <= 0 ? 0 : i - 1; else if (k === 'Home') n = 0; else n = vis.length - 1;
      ev.preventDefault(); try { vis[n].focus(); } catch (e) { /* abaikan */ }
    });
    doc.addEventListener('keydown', (ev) => {
      if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const t = ev.target, tag = t && t.tagName;
      if (ev.key === '/' && !(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable))) { ev.preventDefault(); focusSearch(); }
      else if (ev.key === 'Escape' && mobile && doc.body.classList.contains('menu-open')) doc.body.classList.remove('menu-open');
    });

    // ----- cermin status dari header (tanpa mengarang: hanya membaca yang sudah ditampilkan halaman) -----
    function syncStatus() {
      const dot = $('statusDot'), sub = $('subStatus'), bc = $('btnConnect'), on = !!(dot && dot.classList.contains('online'));
      side.dataset.conn = on ? '1' : '0';
      const s = $('sdStatus'); if (s) { s.textContent = connText(on); if (sub) s.title = sub.textContent.trim(); }
      const c = $('sdConnect'); if (c && bc) { const t = cap(bc.textContent) || 'Hubungkan'; c.setAttribute('aria-label', t); c.title = t; }
      side.dataset.stream = html.classList.contains('fx-streaming') ? '1' : '0';
    }
    const MO = win.MutationObserver;
    if (MO) {
      const obs = (el, opt, fn) => { if (el) new MO(fn).observe(el, opt); };
      obs(nav, { attributes: true, attributeFilter: ['class', 'hidden'], subtree: true }, place);
      obs($('statusDot'), { attributes: true, attributeFilter: ['class'] }, syncStatus);
      obs($('subStatus'), { childList: true, characterData: true, subtree: true }, syncStatus);
      obs($('btnConnect'), { childList: true, characterData: true, subtree: true }, syncStatus);
      obs(html, { attributes: true, attributeFilter: ['class'] }, syncStatus);
    }
    try {
      const m = win.matchMedia && win.matchMedia(MOBILE_Q);
      if (m && m.addEventListener) m.addEventListener('change', () => { mobile = mq(); renderState(); });
    } catch (e) { /* abaikan */ }
    win.addEventListener('resize', place);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(place).catch(() => {});

    filter(''); syncStatus(); renderState();
    return { state: () => state, pref: () => pref, setPref, toggle: onToggle, filter, place, reset, isMobile: () => mobile, focusSearch };
  }
  return { KEY, STATES, THEMES, isState, effectiveState, nextTheme, matches, connText, fold, mount };
});
