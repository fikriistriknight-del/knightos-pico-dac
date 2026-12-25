// settings.js — halaman Setting (tampilan web saja; tidak menyentuh perangkat/audio).
(function () {
  'use strict';
  const d = document, root = d.documentElement, $ = (i) => d.getElementById(i);
  const get = (k, def) => { try { const v = localStorage.getItem(k); return v === null ? def : v; } catch (e) { return def; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const del = (k) => { try { localStorage.removeItem(k); } catch (e) {} };
  // Daftar putih: hanya ini yang dibackup/restore/reset. API key sengaja TIDAK termasuk.
  const KEYS = ['kd.theme','kd.knobs','kd.vuview','kd.vuresp','kd.vusens','kd.page','kd.fx','kd.glow','kd.side','eqMode',
    'kd.lang','kd.hint','kd.accent','kd.size','kd.start','kd.bg','kd.bgimg','kd.anim','kd.clear','kd.blur'];
  const PAGES = [['last','Halaman terakhir'],['ovw','Overview'],['ctl','Audio Control'],['eq','Equalizer'],['ana','Audio Analyzer'],['vu','VU Meter'],['sys','System Monitoring'],['oled','OLED'],['pre','Presets'],['ai','AI Center'],['set','Setting']];
  const start = get('kd.start', 'last');
  if (start !== 'last' && PAGES.some((p) => p[0] === start)) set('kd.page', start);

  const BG0 = { mode: 'theme', c1: '#0a0f1e', c2: '#3b2a6b', angle: 160, blur: 0, dim: 30 };
  let bg = BG0; try { bg = Object.assign({}, BG0, JSON.parse(get('kd.bg', '{}'))); } catch (e) {}
  const hex = (v) => /^#[0-9a-f]{6}$/i.test(v);

  const card = $('kdSetCard'), box = d.createElement('div');
  box.className = 'kd-set';
  const opts = (l) => l.map((o) => '<option value="' + o[0] + '">' + o[1] + '</option>').join('');
  const range = (id, label, min, max) => '<label><span>' + label + '</span><input type="range" id="' + id + '" min="' + min + '" max="' + max + '"></label>';
  box.innerHTML =
    '<h3>Bahasa dan halaman</h3>' +
    '<label><span>Bahasa</span><select id="stLang">' + opts([['id','Indonesia'],['en','English']]) + '</select></label>' +
    '<label><span>Halaman awal</span><select id="stStart">' + opts(PAGES) + '</select></label>' +
    '<label><span>Sembunyikan teks petunjuk</span><input type="checkbox" id="stHint"></label>' +
    '<h3>Warna dan teks</h3>' +
    '<label><span>Warna aksen</span><input type="color" id="stAccent"></label>' +
    '<button type="button" class="btn btn-sm" id="stAccentOff">Pakai warna tema</button>' +
    '<label><span>Ukuran teks</span><select id="stSize">' + opts([['0.9','Kecil'],['1','Normal'],['1.12','Besar'],['1.25','Sangat besar']]) + '</select></label>' +
    '<h3>Background</h3>' +
    '<label><span>Jenis</span><select id="stBg">' + opts([['theme','Bawaan tema'],['color','Warna'],['grad','Gradasi'],['photo','Foto sendiri']]) + '</select></label>' +
    '<label><span>Warna 1</span><input type="color" id="stC1"></label><label><span>Warna 2</span><input type="color" id="stC2"></label>' +
    range('stAngle', 'Arah gradasi', 0, 360) +
    '<label><span>Pilih foto</span><input type="file" id="stPhoto" accept="image/*"></label>' +
    range('stBlur', 'Blur', 0, 24) + range('stDim', 'Gelap', 0, 85) +
    '<h3>Kaca dan animasi</h3>' +
    range('stClear', 'Tingkat bening', 0, 100) + range('stGlassBlur', 'Blur kaca', 0, 24) +
    '<label><span>Kecepatan animasi</span><select id="stAnim">' + opts([['fast','Cepat'],['normal','Normal'],['smooth','Halus'],['off','Mati']]) + '</select></label>' +
    '<h3>Backup</h3>' +
    '<div class="row-flex"><button type="button" class="btn" id="stBackup">Simpan backup</button><button type="button" class="btn" id="stRestoreBtn">Pulihkan backup</button><input type="file" id="stRestore" accept=".json,application/json" hidden></div>' +
    '<div class="note" id="stMsg" role="status"></div>';
  card.insertBefore(box, $('kdResetLocal').parentNode);
  const msg = (t) => { $('stMsg').textContent = t; };

  // Tema dipindah dari header ke sini (tombol aslinya, jadi perilakunya sama).
  const tb = $('themeBar'), tr = d.createElement('div');
  tr.className = 'row-flex'; tr.innerHTML = '<span class="note" style="margin:0">Tema</span>'; tr.appendChild(tb);
  card.insertBefore(tr, $('fxBar').parentNode);

  // ---- background ----
  const layer = d.createElement('div'); layer.id = 'kdBg'; layer.setAttribute('aria-hidden', 'true'); layer.innerHTML = '<i></i><b></b>'; d.body.appendChild(layer);
  function drawBg() {
    const img = get('kd.bgimg', ''), pic = layer.firstChild;
    const c1 = hex(bg.c1) ? bg.c1 : BG0.c1, c2 = hex(bg.c2) ? bg.c2 : BG0.c2;
    let css = '';
    if (bg.mode === 'color') css = c1;
    else if (bg.mode === 'grad') css = 'linear-gradient(' + (+bg.angle || 0) + 'deg,' + c1 + ',' + c2 + ')';
    else if (bg.mode === 'photo' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img)) css = 'url("' + img + '") center/cover';
    layer.hidden = !css; pic.style.background = css; root.classList.toggle('kd-custombg', !!css);
    pic.style.filter = bg.blur > 0 ? 'blur(' + (+bg.blur) + 'px)' : '';
    layer.lastChild.style.opacity = (+bg.dim || 0) / 100;
  }
  const bind = (id, key) => { const el = $(id); el.value = bg[key]; el.oninput = () => { bg[key] = el.value; set('kd.bg', JSON.stringify(bg)); drawBg(); }; };
  [['stBg','mode'],['stC1','c1'],['stC2','c2'],['stAngle','angle'],['stBlur','blur'],['stDim','dim']].forEach((p) => bind(p[0], p[1]));
  $('stPhoto').onchange = () => {
    const f = $('stPhoto').files[0]; if (!f) return;
    const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => {
      const s = Math.min(1, 1280 / Math.max(im.width, im.height)), c = d.createElement('canvas');
      c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      if (!set('kd.bgimg', c.toDataURL('image/jpeg', .8))) return msg('Foto terlalu besar untuk disimpan.');
      bg.mode = 'photo'; $('stBg').value = 'photo'; set('kd.bg', JSON.stringify(bg)); drawBg(); msg('Foto dipasang.');
    };
    im.onerror = () => msg('File itu bukan gambar yang bisa dibuka.');
    im.src = url;
  };

  // ---- aksen & ukuran ----
  function accent(v) {
    if (!hex(v)) { root.style.removeProperty('--accent'); root.style.removeProperty('--accent-fg'); return; }
    const n = parseInt(v.slice(1), 16), lum = .299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255);
    root.style.setProperty('--accent', v); root.style.setProperty('--accent-fg', lum > 140 ? '#000000' : '#ffffff');
  }
  $('stAccent').value = hex(get('kd.accent', '')) ? get('kd.accent') : '#7ea6ff';
  $('stAccent').oninput = () => { set('kd.accent', $('stAccent').value); accent($('stAccent').value); };
  $('stAccentOff').onclick = () => { del('kd.accent'); accent(''); };
  const size = (v) => root.style.setProperty('--kd-zoom', ['0.9','1','1.12','1.25'].indexOf(v) >= 0 ? v : '1');
  $('stSize').value = get('kd.size', '1');
  $('stSize').onchange = () => { set('kd.size', $('stSize').value); size($('stSize').value); };

  // ---- kaca & animasi ----
  const num = (k, def, max) => { const n = parseFloat(get(k, def)); return n >= 0 && n <= max ? n : def; };
  const glass = () => {
    root.style.setProperty('--kd-a', (0.9 - num('kd.clear', 55, 100) * 0.0045).toFixed(3));
    root.style.setProperty('--kd-blur', num('kd.blur', 12, 24) + 'px');
    const a = get('kd.anim', 'normal');
    root.style.setProperty('--kd-dur', a === 'fast' ? '.35s' : a === 'smooth' ? '.7s' : '.55s');
    root.classList.toggle('kd-noanim', a === 'off');
  };
  $('stClear').value = num('kd.clear', 55, 100); $('stGlassBlur').value = num('kd.blur', 12, 24); $('stAnim').value = get('kd.anim', 'normal');
  [['stClear','kd.clear'],['stGlassBlur','kd.blur'],['stAnim','kd.anim']].forEach((p) => { $(p[0]).oninput = () => { set(p[1], $(p[0]).value); glass(); }; });
  glass();
  // Pembiasan SVG hanya didukung Chromium; peramban lain memakai blur biasa.
  if (/Chrome\//.test(navigator.userAgent)) {
    const box2 = d.createElement('div');
    box2.innerHTML = '<svg width="0" height="0" aria-hidden="true" style="position:absolute"><filter id="kdLens" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.02" numOctaves="1" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="14" xChannelSelector="R" yChannelSelector="G"/></filter></svg>';
    d.body.appendChild(box2.firstChild); root.classList.add('kd-refract');
  }

  // ---- petunjuk: peringatan bahaya & catatan status (ber-id) tetap tampil ----
  const DANGER = /bahaya|peringatan|awas|hati-hati|risiko|rusak|jangan|panas|volume (keras|tinggi)|telinga|warning|danger/i;
  d.querySelectorAll('.note:not([id])').forEach((n) => {
    if (!n.closest('.row-flex') && !n.querySelector('input,button,select') && !n.classList.contains('warn') && !DANGER.test(n.textContent)) n.classList.add('kd-hint');
  });
  $('stHint').checked = get('kd.hint', '') === 'off';
  const hint = () => root.classList.toggle('kd-nohint', $('stHint').checked);
  $('stHint').onchange = () => { set('kd.hint', $('stHint').checked ? 'off' : 'on'); hint(); };

  // ---- halaman awal & bahasa ----
  $('stStart').value = start;
  $('stStart').onchange = () => set('kd.start', $('stStart').value);
  $('stLang').value = get('kd.lang', 'id');
  $('stLang').onchange = () => { set('kd.lang', $('stLang').value); location.reload(); };

  // ---- backup ----
  $('stBackup').onclick = () => {
    const data = {}; KEYS.forEach((k) => { const v = get(k, null); if (v !== null) data[k] = v; });
    const a = d.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'knightos-web', data: data })], { type: 'application/json' }));
    a.download = 'knightos-setting.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); msg('Backup disimpan.');
  };
  $('stRestoreBtn').onclick = () => $('stRestore').click();
  $('stRestore').onchange = () => {
    const f = $('stRestore').files[0]; if (!f) return;
    f.text().then((t) => {
      const o = JSON.parse(t); if (!o || o.app !== 'knightos-web' || !o.data) throw 0;
      KEYS.forEach((k) => { del(k); if (typeof o.data[k] === 'string') set(k, o.data[k]); });
      location.reload();
    }).catch(() => msg('File backup tidak cocok. Pengaturan tidak diubah.'));
  };

  $('kdResetLocal').addEventListener('click', () => setTimeout(() => location.reload(), 600));
  drawBg(); accent(get('kd.accent', '')); size(get('kd.size', '1')); hint();

  // ---- English: terjemahan label yang cocok persis ----
  if (get('kd.lang', 'id') !== 'en') return;
  root.lang = 'en';
  const EN = {};
  ('Kontrol=Control|Pantau=Monitor|Perangkat=Device|Cari menu=Search menu|Terputus=Disconnected|Terhubung=Connected|HUBUNGKAN=CONNECT|PUTUSKAN=DISCONNECT|' +
   'Koneksi perangkat=Device connection|Format audio=Audio format|Transfer USB=USB transfer|Kesehatan buffer=Buffer health|Status DSP=DSP status|Preset aktif=Active preset|' +
   'INFORMASI PERANGKAT=DEVICE INFORMATION|Keluaran DAC=DAC output|Mode aman=Safe mode|Suhu chip=Chip temperature|Heap bebas=Free heap|Beban CPU=CPU load|Laju audio PCM=PCM audio rate|' +
   'TAMPILAN WEB (LOKAL)=WEB APPEARANCE (LOCAL)|Tema=Theme|Efek animasi=Animation effects|Penuh=Full|Hemat=Lite|Mati=Off|Lembut=Soft|RESET PENGATURAN TAMPILAN WEB=RESET WEB APPEARANCE|' +
   'Bahasa dan halaman=Language and pages|Bahasa=Language|Halaman awal=Start page|Halaman terakhir=Last page|Sembunyikan teks petunjuk=Hide hint text|Warna dan teks=Colour and text|Warna aksen=Accent colour|Pakai warna tema=Use theme colour|' +
   'Ukuran teks=Text size|Kecil=Small|Besar=Large|Sangat besar=Extra large|Jenis=Type|Bawaan tema=Theme default|Warna=Colour|Gradasi=Gradient|Foto sendiri=My photo|Warna 1=Colour 1|Warna 2=Colour 2|Arah gradasi=Gradient angle|Pilih foto=Choose photo|Gelap=Dim|Kaca dan animasi=Glass and animation|Tingkat bening=Clarity|Blur kaca=Glass blur|Kecepatan animasi=Animation speed|Cepat=Fast|Halus=Smooth|Simpan backup=Save backup|Pulihkan backup=Restore backup')
    .split('|').forEach((p) => { const a = p.split('='); EN[a[0]] = a[1]; });
  const tr1 = (n) => { const t = n.nodeValue.trim(); if (Object.prototype.hasOwnProperty.call(EN, t)) n.nodeValue = n.nodeValue.replace(t, EN[t]); };
  const walk = (el) => {
    if (el.nodeType === 3) return tr1(el);
    if (el.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA)$/.test(el.tagName)) return;
    if (el.placeholder && EN[el.placeholder]) el.placeholder = EN[el.placeholder];
    el.childNodes.forEach(walk);
  };
  walk(d.body);
  new MutationObserver((l) => l.forEach((m) => { if (m.type === 'characterData') tr1(m.target); else m.addedNodes.forEach(walk); }))
    .observe(d.body, { subtree: true, childList: true, characterData: true });
})();
