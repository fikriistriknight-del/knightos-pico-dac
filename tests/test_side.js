// Tes JS murni Fase 3 v0.8.0: fungsi murni sidebar.js + perilaku mount dengan DOM palsu minimal. BUKAN uji browser.
'use strict';
const S = require('../sidebar.js');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
CHECK(S.KEY === 'kd.side' && S.STATES.join() === 'open,rail', 'kunci kd.side, keadaan open/rail');
CHECK(S.effectiveState('rail', false) === 'rail' && S.effectiveState('rail', true) === 'open' && S.effectiveState(null, false) === 'open' && S.effectiveState('x', false) === 'open', 'HP selalu terbuka; nilai tak dikenal = terbuka');
CHECK(S.nextTheme('dark') === 'light' && S.nextTheme('light') === 'mono' && S.nextTheme('mono') === 'dark' && S.nextTheme('?') === 'light', 'urutan ganti tema dark>light>mono>dark');
CHECK(S.matches('Audio Analyzer', '') && S.matches('Audio Analyzer', 'ANA') && S.matches('Audio Analyzer', 'audio ana') && !S.matches('Audio Analyzer', 'vu'), 'pencarian: kosong=semua, tanpa huruf besar/kecil, semua kata harus cocok');
CHECK(S.matches('Équalizer', 'equal') && S.matches('System Monitoring', 'mon sys'), 'pencarian: aksen diabaikan, urutan kata bebas');
CHECK(S.connText(true) === 'Terhubung' && S.connText(false) === 'Terputus', 'teks status hanya dua keadaan yang diketahui');
// mount: dokumen palsu minimal
function mk() {
  const L = {}; const store = {};
  const el = (id, o) => Object.assign({ id, dataset: {}, style: { setProperty() {} }, attrs: {}, children: [], hidden: false, textContent: '', value: '', classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, getAttribute(k) { return this.attrs[k]; }, addEventListener(t, f) { (L[id + ':' + t] = L[id + ':' + t] || []).push(f); }, click() { (L[id + ':click'] || []).forEach((f) => f({})); }, offsetHeight: 40, offsetTop: 100, querySelector() { return null; }, querySelectorAll() { return []; }, focus() {} }, o);
  const btns = ['ovw', 'vu'].map((g) => { const b = el('b_' + g, { tagName: 'BUTTON' }); b.dataset.go = g; b.querySelector = () => ({ textContent: g === 'vu' ? 'VU Meter' : 'Overview' }); return b; });
  btns[0].classList._s.add('active');
  const side = el('side'), nav = el('nav'); nav.querySelectorAll = () => btns; nav.querySelector = () => btns.find((b) => b.classList.contains('active')) || null; nav.children = btns;
  const ids = { side, nav, sdToggle: el('sdToggle'), sdInd: el('sdInd'), sdVLabel: el('sdVLabel'), navEmpty: el('navEmpty', { hidden: true }), navSearch: el('navSearch') };
  const body = el('body'); const html = el('html', { classList: { contains: () => false } });
  const doc = { getElementById: (i) => ids[i] || null, documentElement: html, body, addEventListener() {}, querySelector: () => null, defaultView: null };
  const win = { document: doc, matchMedia: () => ({ matches: false }), addEventListener() {}, setTimeout: () => 0, clearTimeout() {}, dispatchEvent() {}, Event: function () {} };
  const st = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  return { doc, win, st, ids, btns, body, store };
}
{
  const t = mk(); const api = S.mount({ doc: t.doc, win: t.win, storage: t.st });
  CHECK(api && t.ids.side.dataset.state === 'open' && t.ids.sdToggle.attrs['aria-expanded'] === 'true', 'mount: terbuka bawaan, aria-expanded=true');
  CHECK(t.btns[0].attrs['aria-current'] === 'page' && !('aria-current' in t.btns[1].attrs) && t.ids.sdVLabel.textContent === 'Overview', 'menu aktif: aria-current + label vertikal');
  CHECK(t.ids.sdInd.dataset.on === '1' && t.ids.side.dataset.ind === '1' && /translate3d\(0,100px,0\)/.test(t.ids.sdInd.style.transform), 'penanda ditempatkan di menu aktif');
  t.ids.sdToggle.click();
  CHECK(t.ids.side.dataset.state === 'rail' && t.store['kd.side'] === 'rail' && t.ids.sdToggle.attrs['aria-label'] === 'Perluas menu' && t.btns[0].attrs.title === 'Overview', 'toggle: ringkas, tersimpan, label + tooltip');
  api.reset(); CHECK(t.ids.side.dataset.state === 'open' && !('kd.side' in t.store), 'reset: kembali terbuka dan kunci dihapus');
  CHECK(api.filter('vu') === 1 && t.btns[0].hidden === true && t.btns[1].hidden === false && t.ids.navEmpty.hidden === true, 'filter: hanya yang cocok tampil');
  CHECK(api.filter('zzz') === 0 && t.ids.navEmpty.hidden === false && t.ids.sdInd.dataset.on === '0', 'filter kosong: pesan tampil, penanda disembunyikan');
  api.filter(''); CHECK(t.btns.every((b) => !b.hidden) && t.ids.navEmpty.hidden === true, 'filter dikosongkan: semua kembali');
}
{
  const t = mk(); t.st.setItem('kd.side', 'rail'); t.win.matchMedia = () => ({ matches: true });
  const api = S.mount({ doc: t.doc, win: t.win, storage: t.st });
  CHECK(t.ids.side.dataset.state === 'open' && t.ids.sdToggle.attrs['aria-label'] === 'Tutup menu', 'HP: pilihan ringkas diabaikan, toggle = Tutup menu');
  t.body.classList.add('menu-open'); t.ids.sdToggle.click(); CHECK(!t.body.classList.contains('menu-open') && t.store['kd.side'] === 'rail', 'HP: toggle menutup laci tanpa mengubah pilihan desktop');
}
{
  const t = mk(); t.st.setItem = () => { throw new Error('penuh'); }; let ok = true; try { S.mount({ doc: t.doc, win: t.win, storage: t.st }).setPref('rail'); } catch (e) { ok = false; }
  CHECK(ok, 'gagal menulis storage tidak merusak sidebar');
  CHECK(S.mount({ doc: { getElementById: () => null }, win: {}, storage: null }) === null, 'tanpa #side: mount aman (null)');
}
const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'sidebar.js'), 'utf8');
CHECK(!/sendCmd|transferOut|usb\./i.test(src) && !/localStorage\.setItem\(['"][^k]/.test(src), 'sidebar.js tidak menyentuh USB/perintah dan hanya menulis kunci kd.*');
console.log('test_side: ' + pass + ' lulus, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
