// Tes statis Fase 3 v0.8.0: token glow/kaca per tema, seluruh UI memakai token kaca, glow hanya di tempat yang ditentukan,
// tanpa animasi box-shadow, fallback tanpa blur, dan kontras teks di atas kaca (dihitung, bukan dilihat). BUKAN uji render browser.
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const raw = fs.readFileSync(path.join(root, 'kd.css'), 'utf8'), css = raw.replace(/\/\*[\s\S]*?\*\//g, '');
let pass = 0, fail = 0; const CHECK = (c, m) => { if (c) pass++; else { fail++; console.log('  GAGAL: ' + m); } };
const start = css.indexOf('--g-glass'), f3 = css.slice(css.lastIndexOf(':root, :root[data-theme="dark"]', start));
const block = (sel) => { const i = f3.indexOf(sel + ' {'); if (i < 0) return ''; return f3.slice(i, f3.indexOf('}', i)); };
const themes = { dark: block(':root, :root[data-theme="dark"]'), light: block(':root[data-theme="light"]'), mono: block(':root[data-theme="mono"]') };
const tok = (b, n) => { const m = new RegExp('--' + n + ':\\s*([^;]+);').exec(b); return m ? m[1].trim() : null; };
// ---- token per tema ----
for (const t of Object.keys(themes)) {
  const b = themes[t];
  CHECK(b && ['glow-1', 'glow-2', 'glow-1-rgb', 'glow-2-rgb', 'g-glass', 'g-in', 'g-bar', 'g-strong', 'g-side', 'glass-brd', 'glass-hi', 'sd-pill', 'sd-pill-fg', 'sd-fg', 'sd-muted'].every((n) => tok(b, n)), t + ': semua token glow/kaca ada');
  CHECK(/^#[0-9a-f]{6}$/i.test(tok(b, 'glow-1') || '') && /^#[0-9a-f]{6}$/i.test(tok(b, 'glow-2') || ''), t + ': --glow-1/--glow-2 berupa warna hex');
}
const rgb = (s) => s.split(/\s+/).map(Number);
const gm = ['glow-1-rgb', 'glow-2-rgb'].map((n) => rgb(tok(themes.mono, n)));
CHECK(gm.every((c) => c.length === 3 && c[0] === c[1] && c[1] === c[2]), 'Monochrome: glow netral (putih/abu, R=G=B)');
CHECK(['glow-1', 'glow-2'].every((n) => { const h = tok(themes.mono, n).slice(1); return h.slice(0, 2) === h.slice(2, 4) && h.slice(2, 4) === h.slice(4); }), 'Monochrome: --glow-1/--glow-2 abu-abu');
CHECK(tok(themes.dark, 'glow-1') !== tok(themes.light, 'glow-1'), 'glow berbeda per tema Dark/Light');
CHECK(/--shadow:\s*0 0 0 0 transparent/.test(css), 'mono: --shadow bukan "none" (aman dipakai dalam daftar box-shadow berkoma)');
// ---- intensitas ----
for (const lv of ['off', 'full']) CHECK(new RegExp('html\\[data-glow="' + lv + '"\\]\\s*\\{[^}]*--gl-1').test(css), 'intensitas ' + lv + ' mendefinisikan --gl-1');
CHECK(/:root, html\[data-glow="soft"\]\s*\{[^}]*--gl-1/.test(css), 'default (tanpa JS) = Lembut');
CHECK(/html\[data-glow="off"\]\s*\{[^}]*--gl-1:\s*0 0 0 0 transparent[^}]*--aur-1:\s*0/.test(css), 'Mati: tanpa bayangan dan tanpa kabut latar');
// ---- seluruh UI memakai kaca ----
const uses = (selPart, token) => css.split('}').some((blk) => { const i = blk.indexOf('{'); return i >= 0 && blk.slice(0, i).split(',').some((x) => x.trim() === selPart) && blk.indexOf(token) >= 0; });
for (const [sel, tk] of [['header', 'var(--glass-bar)'], ['.card', 'var(--glass)'], ['.kpi', 'var(--glass)'], ['.btn', 'var(--glass-in)'], ['.txt-input', 'var(--glass-in)'], ['.eq-col', 'var(--glass-in)'], ['.chat-log', 'var(--glass-in)'], ['.chat-msg.assistant', 'var(--glass)'], ['.chat-note', 'var(--glass)'], ['.kd-about', 'var(--glass-strong)'], ['#side', 'var(--side-glass)']])
  CHECK(uses(sel, tk), sel + ' memakai ' + tk + ' (kaca konsisten, bukan hanya sidebar)');
CHECK(/\.card select[^{]*\{[^}]*var\(--glass-in/.test(css), 'isian di dalam kartu mengikuti kaca');
CHECK(['header', '.card', '.kpi', '#side', '.kd-about'].every((s) => uses(s, 'backdrop-filter: var(--bf)')), 'permukaan kaca memakai --bf (satu tombol untuk mematikan blur)');
CHECK(/body::before\s*\{[^}]*var\(--glow-1-rgb\)[^}]*var\(--glow-2-rgb\)/.test(css), 'latar bergradasi + kabut warna dari token glow');
// ---- fallback tanpa blur ----
CHECK(/html\[data-fx="lite"\]\s*\{[^}]*--bf:\s*none/.test(css), 'fx Hemat: tanpa blur (--bf none) + latar solid');
CHECK(/@media \(prefers-reduced-transparency: reduce\)\s*\{\s*:root\s*\{[^}]*--bf:\s*none/.test(css), 'prefers-reduced-transparency: tanpa blur');
CHECK(/@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)\s*\{\s*:root\s*\{[^}]*--bf:\s*none/.test(css), '@supports tanpa backdrop-filter: tanpa blur');
CHECK(/html\[data-fx="lite"\]\s*\{[^}]*--glass:\s*var\(--panel\)[^}]*--side-glass:\s*var\(--panel2\)/.test(css), 'fallback memakai warna panel solid');
// ---- glow: statis & hanya di tempat yang ditentukan ----
CHECK(!/transition\s*:[^;}]*box-shadow/.test(css) && !/transition-property\s*:[^;}]*box-shadow/.test(css), 'tidak ada transisi box-shadow');
const kf = [...css.matchAll(/@keyframes\s+[\w-]+\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)].map((m) => m[0]);
CHECK(kf.length > 0 && kf.every((k) => !/box-shadow|backdrop-filter|filter\s*:/.test(k)), 'tidak ada @keyframes yang menganimasikan box-shadow/blur (' + kf.length + ' keyframes diperiksa)');
const ALLOWED = [/\.btn\.active/, /\.btn-primary/, /\.badge\./, /\.card\.hot/, /input\[type=range\]/, /\.eq-vthumb/, /\.status-dot/, /\.bar\s*>\s*i/, /\.toast/, /\.sd-ind/, /\.sd-act-main/, /\.sd-search/, /#side/, /\.sd-toggle/, /\.sd-dot/, /^html\[data-glow/, /^:root/];
const glowBlocks = css.split('}').map((b) => { const i = b.indexOf('{'); return i < 0 ? null : { sel: b.slice(0, i).trim(), body: b.slice(i + 1) }; }).filter((b) => b && /var\(--gl-(1|card|ok)\)/.test(b.body) && !/^--gl-/.test(b.body.trim()));
const bad = glowBlocks.filter((b) => !b.sel.split(',').every((x) => ALLOWED.some((a) => a.test(x.trim()))));
CHECK(glowBlocks.length >= 10 && bad.length === 0, 'glow hanya di tombol aktif/kartu penting/status/slider/menu aktif (' + glowBlocks.length + ' aturan' + (bad.length ? '; di luar daftar: ' + bad.map((b) => b.sel).join(' | ') : '') + ')');
CHECK(/\.card\.hot\s*\{[^}]*var\(--gl-card\)/.test(css), 'kartu penting (.card.hot) bercahaya');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
CHECK(['ovEqCard', 'ovSpCard', 'knobCard', 'vuCard', 'aiCardChat', 'aiCardStatus'].every((id) => new RegExp('class="card[^"]* hot"[^>]*id="' + id + '"').test(html)), 'kartu penting ditandai .hot di index.html');
// ---- kontras (WCAG) ----
const parse = (c) => { c = c.trim(); let m = /^#([0-9a-f]{6})$/i.exec(c); if (m) return [0, 2, 4].map((i) => parseInt(m[1].substr(i, 2), 16)).concat(1); m = /rgba?\(([^)]+)\)/.exec(c); const p = m[1].split(',').map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
const over = (top, bot) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + bot[i] * (1 - a)).concat(1); };
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const baseTok = (t, n) => { const re = new RegExp((t === 'dark' ? ':root, :root\\[data-theme="dark"\\]' : ':root\\[data-theme="' + t + '"\\]') + '\\s*\\{[^}]*?--' + n + ':\\s*([^;]+);'); const m = re.exec(css); return m ? m[1].trim() : null; };
const first = (g) => /rgba?\([^)]+\)/.exec(g)[0];
const AUR = { dark: 1, light: 0.7, mono: 0.55 };
for (const t of Object.keys(themes)) {
  const bg = parse(baseTok(t, 'bg')), g1 = parse('rgba(' + tok(themes[t], 'glow-1-rgb').split(/\s+/).join(',') + ',' + (0.26 * AUR[t]) + ')');
  const worst = over(g1, bg);                                        // kabut warna terkuat (glow Penuh) di bawah kaca
  const glass = over(parse(tok(themes[t], 'g-glass')), worst), inp = over(parse(tok(themes[t], 'g-in')), worst), strong = over(parse(tok(themes[t], 'g-strong')), worst);
  const fg = parse(baseTok(t, 'fg')), mu = parse(baseTok(t, 'muted'));
  CHECK(cr(fg, glass) >= 7, t + ': teks utama di kartu kaca >= 7:1 (' + cr(fg, glass).toFixed(1) + ')');
  CHECK(cr(mu, glass) >= 4.5, t + ': teks redup di kartu kaca >= 4.5:1 (' + cr(mu, glass).toFixed(2) + ')');
  CHECK(cr(fg, inp) >= 7 && cr(mu, inp) >= 4.5, t + ': teks di isian kaca terbaca (' + cr(fg, inp).toFixed(1) + ' / ' + cr(mu, inp).toFixed(2) + ')');
  CHECK(cr(fg, strong) >= 7, t + ': teks di dialog >= 7:1 (' + cr(fg, strong).toFixed(1) + ')');
  const sideTop = over(parse(first(tok(themes[t], 'g-side'))), worst);   // gradasi sidebar: tahap pertama (paling terang di dark)
  const sdf = parse(tok(themes[t], 'sd-fg')), sdm = parse(tok(themes[t], 'sd-muted'));
  CHECK(cr(sdf, sideTop) >= 7 && cr(sdm, sideTop) >= 4.5, t + ': teks sidebar di atas kaca terbaca (' + cr(sdf, sideTop).toFixed(1) + ' / ' + cr(sdm, sideTop).toFixed(2) + ')');
  CHECK(cr(parse(tok(themes[t], 'sd-pill-fg')), parse(tok(themes[t], 'sd-pill'))) >= 7, t + ': teks menu aktif di pil >= 7:1');
  CHECK(cr(parse(tok(themes[t], 'sd-main-fg')), parse(tok(themes[t], 'sd-main'))) >= 4.5, t + ': ikon tombol utama strip >= 4.5:1');
}
console.log('test_glass_css: ' + pass + ' lulus, ' + fail + ' gagal'); process.exit(fail ? 1 : 0);
