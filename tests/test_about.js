// Tes Fase 2C (JS murni, DOM palsu mini): about.js — buka/tutup kartu info logo (tombol, Esc, klik luar), fokus, aria-expanded, teks versi.
// Ini BUKAN uji browser/jsdom nyata; uji halaman asli ada di test_about_dom.js (butuh jsdom).
'use strict';
const About = require('../about.js');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };

function el(id) { const L = {}; return { id, hidden: false, attrs: {}, text: '', focused: 0, on(t, f) { (L[t] = L[t] || []).push(f); }, addEventListener(t, f) { this.on(t, f); },
  fire(t, ev) { (L[t] || []).forEach((f) => f(Object.assign({ target: this, preventDefault() { this.def = true; } }, ev))); },
  setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, focus() { doc.active = this; this.focused++; }, get textContent() { return this.text; }, set textContent(v) { this.text = v; } }; }
let doc;
function make(o) {
  o = o || {}; const els = {}; ['kdLogoBtn', 'kdAbout', 'kdAboutClose', 'kdAboutVer', 'sideVer'].forEach((i) => { els[i] = el(i); });
  els.kdLogoBtn.attrs['aria-expanded'] = 'false'; els.kdAbout.hidden = true; els.sideVer.text = o.fw === undefined ? '' : o.fw;
  const dl = {};
  doc = { active: null, getElementById: (i) => (o.missing === i ? null : els[i] || null), querySelector: (q) => (q.indexOf('kd-version') >= 0 && o.pwa !== null ? { getAttribute: () => o.pwa || '0.8.0-dev' } : null),
    addEventListener(t, f) { (dl[t] = dl[t] || []).push(f); }, key(k) { const ev = { key: k, def: false, preventDefault() { this.def = true; } }; (dl.keydown || []).forEach((f) => f(ev)); return ev; } };
  const api = About.mount({ doc }); return { els, api };
}

// teks versi (murni)
CHECK(About.versionText('FW v1.2.3', '0.8.0-dev') === 'PWA v0.8.0-dev • FW v1.2.3', 'versi: PWA + firmware dari #sideVer');
CHECK(About.versionText('', '0.8.0-dev') === 'PWA v0.8.0-dev • firmware: belum terhubung', 'versi: firmware kosong -> "belum terhubung" (tidak dikarang)');
CHECK(About.versionText('  ', '') === 'firmware: belum terhubung', 'versi: tanpa meta PWA tidak memalsukan angka');
CHECK(About.DEVELOPER === 'Siknight? (Fikry)' && About.SUPPORT === 'claude/chatgpt/gemini', 'konstanta developer & support');

{ // buka lewat tombol logo
  const { els, api } = make({ fw: 'FW v1.0.0' });
  CHECK(api && !api.isOpen() && els.kdAbout.hidden === true, 'awal: tertutup');
  els.kdLogoBtn.fire('click');
  CHECK(api.isOpen() && els.kdAbout.hidden === false && els.kdLogoBtn.attrs['aria-expanded'] === 'true', 'klik logo: dialog terbuka, aria-expanded=true');
  CHECK(els.kdAboutVer.text === 'PWA v0.8.0-dev • FW v1.0.0', 'teks versi terisi dari #sideVer saat dibuka');
  CHECK(doc.active === els.kdAboutClose, 'fokus pindah ke tombol tutup');
  const tab = doc.key('Tab'); CHECK(tab.def === true && doc.active === els.kdAboutClose, 'Tab ditahan di dalam dialog');
  els.kdLogoBtn.fire('click'); CHECK(api.isOpen(), 'klik ganda tidak merusak keadaan');
  els.kdAboutClose.fire('click');
  CHECK(!api.isOpen() && els.kdAbout.hidden === true && els.kdLogoBtn.attrs['aria-expanded'] === 'false' && doc.active === els.kdLogoBtn, 'tombol TUTUP: tertutup, fokus kembali ke logo');
}
{ // Esc
  const { els, api } = make(); els.kdLogoBtn.fire('click');
  const e = doc.key('Escape'); CHECK(e.def === true && !api.isOpen() && els.kdAbout.hidden, 'Esc menutup');
  const e2 = doc.key('Escape'); CHECK(e2.def === false, 'Esc saat tertutup tidak dicegat (tidak mengganggu halaman)');
  const e3 = doc.key('Tab'); CHECK(e3.def === false, 'Tab saat tertutup tidak dicegat');
}
{ // klik luar vs klik di dalam kartu
  const { els, api } = make(); els.kdLogoBtn.fire('click');
  els.kdAbout.fire('click', { target: { id: 'isi-kartu' } }); CHECK(api.isOpen(), 'klik di dalam kartu tidak menutup');
  els.kdAbout.fire('click', { target: els.kdAbout }); CHECK(!api.isOpen(), 'klik di luar kartu (latar) menutup');
}
{ // elemen hilang / tanpa meta
  CHECK(make({ missing: 'kdAbout' }).api === null, 'elemen dialog hilang -> mount null, tidak melempar galat');
  const { els } = make({ pwa: null }); els.kdLogoBtn.fire('click'); CHECK(els.kdAboutVer.text === 'firmware: belum terhubung', 'tanpa meta versi: tidak mengarang');
}
console.log('test_about: ' + pass + ' lolos, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
