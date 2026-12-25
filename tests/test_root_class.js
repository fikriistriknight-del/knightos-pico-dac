// Fase 8 (lapis 1, statis): tiap class yang dipasang JS ke <html>/<body> tidak boleh punya aturan CSS yang menyembunyikan elemen itu.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const html = read('index.html');
const sources = fs.readdirSync(root).filter((f) => f.endsWith('.js')).map((f) => [f, read(f)]);
sources.push(['index.html', (html.match(/<script\b[^>]*>[\s\S]*?<\/script>/g) || []).join('\n')]);

function scan(src) {
  const names = ['documentElement', '\\.body'];
  // alias: const h = doc.documentElement / document.body
  for (const m of src.matchAll(/\b([A-Za-z_$][\w$]*)\s*=\s*(?:[\w$]+\.)?(?:documentElement|body)\b(?!\.)/g)) names.push('(?<![\\w$.])' + m[1].replace(/\$/g, '\\$'));
  const re = '(?:' + names.join('|') + ')';
  const found = [], dynamic = [];
  for (const m of src.matchAll(new RegExp(re + '\\.classList\\.(add|toggle|replace)\\(([^)]*)\\)', 'g'))) {
    const args = m[2].split(',').map((s) => s.trim());
    const list = m[1] === 'toggle' ? args.slice(0, 1) : m[1] === 'replace' ? args.slice(1) : args;
    for (const a of list) { const s = /^(['"`])([\w-]+)\1$/.exec(a); if (s) found.push(s[2]); else dynamic.push(m[0]); }
  }
  for (const m of src.matchAll(new RegExp(re + '(?:\\.className\\s*\\+?=|\\.setAttribute\\(\\s*[\'"]class[\'"])', 'g'))) dynamic.push(m[0]);
  return { found, dynamic };
}
function harmful(css, cls) {
  const bad = [], clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/(?:^|;)\s*(?:opacity\s*:\s*0(?![.\d]*[1-9])|display\s*:\s*none|visibility\s*:\s*hidden)/.test(m[2])) continue;
    for (const sel of m[1].split(',')) {
      const subject = sel.trim().split(/\s*[>+~]\s*|\s+/).pop();
      if (/::?(before|after)/.test(subject)) continue;
      if (!new RegExp('\\.' + cls + '(?![\\w-])').test(subject.replace(/:not\([^)]*\)/g, ''))) continue;
      if (/^(?:html|body|:root|\.|\[|:)/.test(subject)) bad.push(sel.trim());
    }
  }
  return bad;
}
const css = read('kd.css') + '\n' + (html.match(/<style\b[^>]*>[\s\S]*?<\/style>/g) || []).join('\n').replace(/<\/?style[^>]*>/g, '');
const all = new Set();
for (const [f, src] of sources) {
  const r = scan(src);
  CHECK(r.dynamic.length === 0, f + ': class <html>/<body> harus literal agar bisa diperiksa: ' + r.dynamic.join(' | '));
  r.found.forEach((c) => all.add(c));
}
for (const m of html.matchAll(/<(?:html|body)\b[^>]*\bclass="([^"]*)"/g)) m[1].split(/\s+/).filter(Boolean).forEach((c) => all.add(c));
CHECK(all.has('ai-working') && all.has('menu-open'), 'pemindai menemukan class yang diketahui: ' + [...all].join(', '));
for (const c of all) { const b = harmful(css, c); CHECK(b.length === 0, 'class "' + c + '" di <html>/<body> menyembunyikan halaman: ' + b.join(', ')); }
// uji pemindai sendiri: bug lama harus tertangkap
CHECK(scan("doc.documentElement.classList.toggle('chat-busy', busy)").found[0] === 'chat-busy', 'mendeteksi pola bug lama');
CHECK(scan("const h = doc.documentElement; h.classList.add('x')").found[0] === 'x', 'mendeteksi lewat alias');
CHECK(harmful(css, 'chat-busy').length > 0, 'CSS .chat-busy dikenali berbahaya bila dipasang di <html>');
console.log('test_root_class: ' + pass + ' lulus, ' + fail + ' gagal');
process.exit(fail ? 1 : 0);
