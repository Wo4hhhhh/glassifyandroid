'use strict';
const $ = (s) => document.querySelector(s);
const api = window.glass;
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const idOf = (u) => (u || '').split(':').pop();

const ICON_BACK = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';
const ICON_HEART = '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.6-7-10a4 4 0 017-2.4A4 4 0 0119 10c0 5.4-7 10-7 10z"/></svg>';

const THEMES = {
  cristal:    { accent: '#8be9fd', tint: '18, 22, 34' },
  medianoche: { accent: '#a78bfa', tint: '10, 8, 24' },
  atardecer:  { accent: '#ff9e64', tint: '34, 14, 20' },
  neon:       { accent: '#39ff9c', tint: '4, 16, 12' },
  mono:       { accent: '#ffffff', tint: '12, 12, 12' },
};
const DEFAULTS = {
  theme: 'cristal', accent: '', blur: 40, tintOpacity: 60, artBackground: true,
  vinylSize: 100, spinSpeed: 6, showLyrics: true, lyricsMode: 'vinilo', lyricsSize: 26, lyricsOffset: 0,
  volume: 60, liquidBg: true, bgSpeed: 100, bgQuality: 80, accentFromArt: true,
  material: 'none', alwaysOnTop: false, opacity: 100, widget: false, customCss: '', clientId: '',
};
const SCHEMA = [
  { group: 'Apariencia' },
  { key: 'theme', label: 'Tema', type: 'select', options: Object.keys(THEMES) },
  { key: 'accentFromArt', label: 'Colores desde la portada', type: 'toggle', hint: 'Botones, barra y letra siguen los colores de la portada. Si lo apagas se usa el color de acento de abajo.' },
  { key: 'accent', label: 'Color de acento', type: 'color' },
  { key: 'blur', label: 'Desenfoque del vidrio', type: 'range', min: 0, max: 80, step: 1, unit: 'px' },
  { key: 'tintOpacity', label: 'Opacidad del fondo', type: 'range', min: 0, max: 100, step: 1, unit: '%' },
  { key: 'artBackground', label: 'Fondo con la portada', type: 'toggle' },
  { key: 'liquidBg', label: 'Fondo líquido (como agua)', type: 'toggle', hint: 'La portada fluye detrás de la letra. Si tu equipo no soporta WebGL2 se usa el fondo normal.' },
  { key: 'bgSpeed', label: 'Velocidad del fondo', type: 'range', min: 0, max: 200, step: 5, unit: '%' },
  { key: 'bgQuality', label: 'Calidad del fondo', type: 'range', min: 0, max: 100, step: 5, unit: '%' },
  { group: 'Vinilo y letra' },
  { key: 'vinylSize', label: 'Tamaño del vinilo', type: 'range', min: 50, max: 130, step: 1, unit: '%' },
  { key: 'spinSpeed', label: 'Segundos por vuelta', type: 'range', min: 1.5, max: 12, step: 0.5, unit: 's' },
  { key: 'lyricsMode', label: 'Modo de letra', type: 'select', options: [{ v: 'vinilo', l: 'Vinilo (letra por letra)' }, { v: 'karaoke', l: 'Karaoke' }, { v: 'tipografia', l: 'Tipografía' }, { v: 'metro', l: 'Metro' }, { v: 'flujo', l: 'Flujo' }] },
  { key: 'showLyrics', label: 'Mostrar letra', type: 'toggle' },
  { key: 'lyricsSize', label: 'Tamaño de la letra', type: 'range', min: 14, max: 48, step: 1, unit: 'px' },
  { key: 'lyricsOffset', label: 'Sincronía de la letra', type: 'range', min: -2000, max: 2000, step: 50, unit: 'ms' },
  { group: 'Ventana' },
  { key: 'material', label: 'Material (solo Windows 11)', type: 'select', options: ['none', 'acrylic', 'mica', 'tabbed'] },
  { key: 'opacity', label: 'Opacidad de la ventana', type: 'range', min: 30, max: 100, step: 1, unit: '%' },
  { key: 'alwaysOnTop', label: 'Siempre encima', type: 'toggle' },
  { group: 'Avanzado' },
  { key: 'customCss', label: 'CSS personalizado', type: 'textarea', hint: 'Se aplica al instante. Puedes cambiar cualquier clase: .face, .lyrics .line, .dock…' },
  { key: 'clientId', label: 'Spotify Client ID', type: 'text' },
];

let settings = { ...DEFAULTS };
let saveTimer;
let fxCtl = null;
let fxMode = null;
let lastLines = null;
let lastNote = '';
const MODES = ['vinilo', 'karaoke', 'tipografia', 'metro', 'flujo'];

let artAccent = null;
let artOn = null;
function applyAccent() {
  const t = THEMES[settings.theme] || THEMES.cristal;
  const useArt = settings.accentFromArt && artAccent;
  const acc = useArt ? artAccent : (settings.accent || t.accent);
  document.documentElement.style.setProperty('--accent', acc);
  document.documentElement.style.setProperty('--on', useArt ? artOn : onColor(hexRgb(acc)));
}

function applySettings() {
  const t = THEMES[settings.theme] || THEMES.cristal;
  const r = document.documentElement.style;
  applyAccent();
  r.setProperty('--tint-rgb', t.tint);
  r.setProperty('--tint-a', settings.tintOpacity / 100);
  r.setProperty('--blur', settings.blur + 'px');
  r.setProperty('--vinyl-scale', settings.vinylSize / 100);
  r.setProperty('--lyrics-size', settings.lyricsSize + 'px');
  r.setProperty('--spin', settings.spinSpeed + 's');
  document.body.classList.toggle('no-art-bg', !settings.artBackground);
  document.body.classList.toggle('no-lyrics', !settings.showLyrics);
  document.body.classList.toggle('widget', !!settings.widget);
  $('#custom-css').textContent = settings.customCss || '';
  document.body.classList.toggle('theater', settings.lyricsMode !== 'vinilo' && !settings.widget);
  document.querySelectorAll('#modes button').forEach((b) => b.classList.toggle('on', b.dataset.mode === settings.lyricsMode));
  syncFx();
  if (window.Liquid) syncLiquid();
}

function syncFx() {
  if (!fxCtl) return;
  const m = settings.lyricsMode;
  if (m === 'vinilo' || settings.widget) { fxMode = null; activeIdx = -2; return; }
  if (fxMode === m) return;
  fxMode = m;
  fxCtl.setMode(m);
  if (lastLines) fxCtl.load(lastLines); else fxCtl.clear(lastNote);
}

function setLyricMode(m) {
  update({ lyricsMode: m }, { immediate: true });
  buildSettings();
}

function update(patch, { immediate = false } = {}) {
  settings = { ...settings, ...patch };
  applySettings();
  clearTimeout(saveTimer);
  const send = () => api.setSettings(patch);
  immediate ? send() : (saveTimer = setTimeout(() => api.setSettings(settings), 250));
}

function buildSettings() {
  const body = $('#settings-body');
  body.innerHTML = '';
  for (const f of SCHEMA) {
    if (f.group) { const h = document.createElement('h3'); h.textContent = f.group; body.appendChild(h); continue; }
    const wrap = document.createElement('div');
    wrap.className = 'field' + (f.type === 'toggle' ? ' toggle' : '');
    const label = document.createElement('label');
    const name = document.createElement('span'); name.textContent = f.label;
    label.appendChild(name);
    let input;
    if (f.type === 'range') {
      const val = document.createElement('span'); val.className = 'val';
      const show = () => (val.textContent = input.value + f.unit);
      label.appendChild(val);
      input = Object.assign(document.createElement('input'), { type: 'range', min: f.min, max: f.max, step: f.step, value: settings[f.key] });
      input.addEventListener('input', () => { show(); update({ [f.key]: Number(input.value) }); });
      wrap.append(label, input); show();
    } else if (f.type === 'toggle') {
      input = Object.assign(document.createElement('input'), { type: 'checkbox', className: 'switch', checked: !!settings[f.key] });
      input.addEventListener('change', () => { update({ [f.key]: input.checked }, { immediate: true }); if (f.onChange) f.onChange(input.checked); });
      label.appendChild(input); wrap.appendChild(label);
    } else if (f.type === 'select') {
      input = document.createElement('select');
      for (const o of f.options) { const ov = typeof o === 'string' ? { v: o, l: o } : o; input.appendChild(Object.assign(document.createElement('option'), { value: ov.v, textContent: ov.l, selected: settings[f.key] === ov.v })); }
      input.addEventListener('change', () => { update({ [f.key]: input.value }, { immediate: true }); if (f.key === 'theme') update({ accent: '' }); });
      wrap.append(label, input);
    } else if (f.type === 'color') {
      input = Object.assign(document.createElement('input'), { type: 'color', value: settings.accent || (THEMES[settings.theme] || THEMES.cristal).accent });
      input.addEventListener('input', () => update({ accent: input.value }));
      wrap.append(label, input);
    } else if (f.type === 'textarea') {
      input = Object.assign(document.createElement('textarea'), { value: settings[f.key] || '', spellcheck: false, placeholder: '.face { box-shadow: none; }' });
      input.addEventListener('input', () => update({ [f.key]: input.value }));
      wrap.append(label, input);
    } else {
      input = Object.assign(document.createElement('input'), { type: 'text', value: settings[f.key] || '', spellcheck: false });
      input.addEventListener('change', () => update({ [f.key]: input.value.trim() }, { immediate: true }));
      wrap.append(label, input);
    }
    if (f.hint) { const h = document.createElement('div'); h.className = 'hint'; h.textContent = f.hint; wrap.appendChild(h); }
    body.appendChild(wrap);
  }
}

class ApiError extends Error { constructor(status, retryAfter) { super('HTTP ' + status); this.status = status; this.retryAfter = retryAfter; } }

async function spot(path, opts = {}) {
  const token = await api.getToken();
  if (!token) throw new ApiError(401);
  const { json, ...rest } = opts;
  const headers = { Authorization: 'Bearer ' + token, ...(rest.headers || {}) };
  if (json !== undefined) { rest.body = JSON.stringify(json); headers['Content-Type'] = 'application/json'; }
  const r = await fetch('https://api.spotify.com/v1' + path, { ...rest, headers });
  if (r.status === 204) return null;
  if (!r.ok) throw new ApiError(r.status, Number(r.headers.get('Retry-After')) || 0);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const S = { id: null, uri: null, artists: [], playing: false, progress: 0, stamp: 0, duration: 0, deviceId: null, shuffle: false, repeat: 'off' };
let pollTimer;
let lyricsToken = 0;
let lines = null;
let lineEls = [];
let lineChars = [];
let lvl = [];
let activeIdx = -1;
let rot = 0;
let omega = 0;
let armA = 0;
let flipDeg = 0;
let dragging = false;
let lastT = performance.now();

const fmt = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const position = () => Math.min(S.duration, S.progress + (S.playing ? performance.now() - S.stamp : 0));

function norm(t, dur) {
  return {
    id: t.id, uri: t.uri, name: t.name,
    artists: (t.artists || []).map((a) => ({ id: a.id || idOf(a.uri), name: a.name })),
    album: { id: t.album.id || idOf(t.album.uri), name: t.album.name, images: t.album.images || [] },
    duration_ms: t.duration_ms || dur || 0,
  };
}

function setArt(url) {
  $('#vinyl').style.setProperty('--art', url ? `url("${url}")` : 'none');
  $('#bg-art').style.backgroundImage = url ? `url("${url}")` : '';
}

const colorCache = new Map();
const artImgs = new Map();
let curArt = '';
let liquidOk = false;

function loadArtImage(url) {
  if (artImgs.has(url)) return artImgs.get(url);
  const pr = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  artImgs.set(url, pr);
  if (artImgs.size > 12) artImgs.delete(artImgs.keys().next().value);
  return pr;
}

function syncLiquid() {
  const want = !!(settings.liquidBg && settings.artBackground && liquidOk);
  document.body.classList.toggle('liquid', want);
  window.Liquid.setSpeed(settings.bgSpeed / 100);
  window.Liquid.setQuality(settings.bgQuality / 100);
  if (want) window.Liquid.start(); else window.Liquid.stop();
}

const rgb2hsl = (r, g, b) => {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) {
    s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, s, l];
};
const hsl2rgb = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
};
const rgbCss = (c) => `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})`;
const lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
const relLum = (c) => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
const onColor = (c) => { const L = relLum(c); return 1.05 / (L + .05) >= ((L + .05) / .055) * .8 ? '#ffffff' : '#120a1a'; };
const hexRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [139, 233, 253]; const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const vivid = (c) => { const [h, s, l] = rgb2hsl(c[0], c[1], c[2]); return l < .48 ? hsl2rgb(h, s, .48) : c; };
const mixWhite = (c, k) => c.map((v) => v + (255 - v) * k);

function extractPalette(img) {
  const N = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  g.drawImage(img, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N).data;
  const bins = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  let any = 0;
  for (let i = 0; i < d.length; i += 4) {
    const [h, s, l] = rgb2hsl(d[i], d[i + 1], d[i + 2]);
    const v = Math.max(d[i], d[i + 1], d[i + 2]) / 255;
    if (s < .3 || v < .22 || l > .93) continue;
    const w = s * (.35 + .65 * v);
    const b = bins[Math.floor(h / 15) % 24];
    b.w += w; b.r += d[i] * w; b.g += d[i + 1] * w; b.b += d[i + 2] * w;
    any += w;
  }
  if (any < 4) return { p: [245, 245, 245], s: null };
  const score = bins.map((b, i) => b.w + .6 * (bins[(i + 23) % 24].w + bins[(i + 1) % 24].w));
  const pick = (skipFrom) => {
    let bi = -1, bs = 0;
    score.forEach((v, i) => {
      if (skipFrom != null) { const dd = Math.min((i - skipFrom + 24) % 24, (skipFrom - i + 24) % 24); if (dd < 3) return; }
      if (v > bs) { bs = v; bi = i; }
    });
    return { bi, bs };
  };
  const avg = (i) => {
    let w = 0, r = 0, gg = 0, b = 0;
    [(i + 23) % 24, i, (i + 1) % 24].forEach((k) => { w += bins[k].w; r += bins[k].r; gg += bins[k].g; b += bins[k].b; });
    return [r / w, gg / w, b / w];
  };
  const first = pick(null);
  const p = vivid(avg(first.bi));
  const sec = pick(first.bi);
  const s = sec.bi >= 0 && sec.bs >= first.bs * .25 ? vivid(avg(sec.bi)) : null;
  return { p, s };
}

function paintPalette(pal) {
  const box = $('#fx');
  if (pal) {
    const s2 = pal.s || pal.p;
    box.style.setProperty('--fxc', rgbCss(pal.p));
    box.style.setProperty('--fxc2', rgbCss(s2));
    box.style.setProperty('--fxon', onColor(pal.p));
    const comp = (() => { const [h, s, l] = rgb2hsl(pal.p[0], pal.p[1], pal.p[2]); return hsl2rgb((h + 160) % 360, Math.max(s, .5), Math.max(l, .55)); })();
    window.GlassPalette = [pal.p, pal.s || comp, mixWhite(pal.p, .4), mixWhite(pal.s || comp, .4), [255, 255, 255]].map(rgbCss);
    artAccent = rgbCss(pal.p);
    artOn = onColor(pal.p);
  } else {
    box.style.removeProperty('--fxc'); box.style.removeProperty('--fxc2'); box.style.removeProperty('--fxon');
    window.GlassPalette = null; artAccent = null; artOn = null;
  }
  applyAccent();
  if (fxMode === 'metro' && lastLines) fxCtl.load(lastLines);
}

function artColor(url) {
  if (!url) { paintPalette(null); return; }
  if (colorCache.has(url)) { paintPalette(colorCache.get(url)); return; }
  loadArtImage(url).then((img) => {
    let pal = null;
    if (img) { try { pal = extractPalette(img); } catch {} }
    colorCache.set(url, pal);
    if (curArt === url) paintPalette(pal);
  });
}

function setLiquidArt(url) {
  curArt = url || '';
  if (!url) { liquidOk = false; syncLiquid(); return; }
  loadArtImage(url).then((img) => {
    if (!img || curArt !== url) return;
    liquidOk = window.Liquid.setImage(img);
    syncLiquid();
  });
}

function paintModes() {
  $('#btn-shuffle').classList.toggle('on', !!S.shuffle);
  $('#btn-repeat').classList.toggle('on', S.repeat !== 'off');
  $('#btn-repeat').classList.toggle('one', S.repeat === 'track');
}

function setIdle(msg) {
  S.id = null; S.uri = null; S.artists = []; S.playing = false; S.duration = 0; S.progress = 0;
  document.body.classList.remove('playing');
  $('#title').textContent = 'Nada sonando';
  $('#artist').textContent = msg || 'Abre Spotify y dale play';
  $('#artist').classList.remove('link');
  $('#btn-like').dataset.id = '';
  $('#btn-like').classList.remove('on');
  setArt('');
  setLiquidArt('');
  $('#bi-title').textContent = ''; $('#bi-artist').textContent = ''; $('#bi-album').textContent = '';
  setLyricsNote('♪');
  markPlaying();
}

function onTrack(raw, dur) {
  const t = norm(raw, dur);
  S.id = t.id; S.uri = t.uri; S.duration = t.duration_ms; S.artists = t.artists;
  const img = (t.album.images[0] || {}).url;
  const names = t.artists.map((a) => a.name).join(', ');
  $('#title').textContent = t.name;
  $('#artist').textContent = names;
  $('#artist').classList.toggle('link', !!(t.artists[0] && t.artists[0].id));
  $('#bi-title').textContent = t.name; $('#bi-artist').textContent = names; $('#bi-album').textContent = t.album.name;
  setArt(img);
  artColor(img);
  setLiquidArt(img);
  $('#t-dur').textContent = fmt(S.duration);
  $('#btn-like').dataset.id = t.id;
  document.title = `${t.name} · ${t.artists[0] ? t.artists[0].name : ''}`;
  loadLyrics(t);
  markPlaying();
  ensureSaved([t.id]);
  refreshHearts();
}

async function poll() {
  clearTimeout(pollTimer);
  let delay = 2500;
  try {
    const d = await spot('/me/player?additional_types=track');
    if (!d || !d.item) { if (S.id) setIdle(); }
    else {
      S.progress = d.progress_ms; S.stamp = performance.now(); S.playing = !!d.is_playing;
      S.deviceId = d.device && d.device.id;
      S.shuffle = !!d.shuffle_state; S.repeat = d.repeat_state || 'off';
      paintModes();
      document.body.classList.toggle('playing', S.playing);
      if (d.item.id !== S.id) onTrack(d.item);
      if (d.device && document.activeElement !== $('#vol') && d.device.volume_percent != null) $('#vol').value = d.device.volume_percent;
    }
  } catch (e) {
    if (e.status === 401) { showLogin('Tu sesión expiró, vuelve a iniciar sesión.'); return; }
    if (e.status === 429) delay = Math.max(5, e.retryAfter) * 1000;
  }
  pollTimer = setTimeout(poll, delay);
}
const pollSoon = (ms = 400) => { clearTimeout(pollTimer); pollTimer = setTimeout(poll, ms); };

async function command(fn) {
  try { await fn(); } catch (e) {
    if (e.status === 404) $('#artist').textContent = 'Abre la app de Spotify (PC o celular) y vuelve a intentar';
    else if (e.status === 403) $('#artist').textContent = 'Spotify rechazó el comando (¿Premium?)';
  }
  pollSoon();
}

async function startPlayback(body) {
  await command(async () => {
    try { await spot('/me/player/play', { method: 'PUT', json: body }); }
    catch (e) {
      if (e.status !== 404) throw e;
      const d = await spot('/me/player/devices');
      const list = (d && d.devices) || [];
      const dev = list.find((x) => x.is_active) || list[0];
      if (!dev) throw new ApiError(404);
      await spot('/me/player/play?device_id=' + dev.id, { method: 'PUT', json: body });
    }
  });
}

function parseLrc(txt) {
  const out = [];
  for (const raw of txt.split('\n')) {
    const m = raw.match(/^((?:\[\d+:\d+(?:\.\d+)?\])+)\s*(.*)$/);
    if (!m) continue;
    const text = m[2].replace(/<\d+:\d+(?:\.\d+)?>/g, '').trim();
    for (const tag of m[1].match(/\[(\d+):(\d+(?:\.\d+)?)\]/g)) {
      const [, mm, ss] = tag.match(/\[(\d+):(\d+(?:\.\d+)?)\]/);
      out.push({ t: (Number(mm) * 60 + Number(ss)) * 1000, text: text || '♪' });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

function setLyricsNote(text) {
  const box = $('#lyrics'); box.className = 'lyrics'; box.innerHTML = '';
  lines = null; lineEls = []; lineChars = []; lvl = []; activeIdx = -1;
  const n = document.createElement('div'); n.className = 'note'; n.textContent = text; box.appendChild(n);
  lastLines = null; lastNote = text === '♪' ? '' : text;
  if (fxCtl && fxMode) fxCtl.clear(lastNote);
}

async function loadLyrics(item) {
  const my = ++lyricsToken;
  setLyricsNote('Buscando letra…');
  const first = item.artists[0] ? item.artists[0].name : '';
  const q = new URLSearchParams({
    track_name: item.name, artist_name: first,
    album_name: item.album.name, duration: Math.round(item.duration_ms / 1000),
  });
  let data = null;
  try {
    let r = await fetch('https://lrclib.net/api/get?' + q);
    if (r.ok) data = await r.json();
    else {
      r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams({ track_name: item.name, artist_name: first }));
      if (r.ok) { const list = await r.json(); data = list.find((x) => x.syncedLyrics) || list[0] || null; }
    }
  } catch {}
  if (my !== lyricsToken) return;
  if (data && data.syncedLyrics) renderSynced(parseLrc(data.syncedLyrics));
  else if (data && data.plainLyrics) renderPlain(data.plainLyrics);
  else setLyricsNote('Sin letra disponible para esta canción');
}

function buildLine(text) {
  const d = el('div', 'line');
  const chars = [];
  const starts = [];
  let acc = 0;
  text.split(/(\s+)/).forEach((part) => {
    if (!part) return;
    if (/^\s+$/.test(part)) { d.appendChild(document.createTextNode(' ')); acc += .35; return; }
    const w = el('span', 'w');
    for (const ch of part) {
      const s = el('span', 'c', ch);
      chars.push(s); starts.push(acc);
      acc += /[\p{L}\p{N}]/u.test(ch) ? 1 : .25;
      w.appendChild(s);
    }
    d.appendChild(w);
  });
  return { el: d, chars, starts, total: acc };
}

function renderSynced(parsed) {
  const prepared = window.LyricFX.prepare(parsed, S.duration);
  lastLines = prepared;
  const box = $('#lyrics'); box.className = 'lyrics'; box.innerHTML = '';
  lines = prepared; lineEls = []; lineChars = []; lvl = []; activeIdx = -1;
  prepared.forEach((l) => {
    const b = buildLine(l.text);
    b.el.addEventListener('click', () => command(() => spot('/me/player/seek?position_ms=' + Math.round(l.t), { method: 'PUT' })));
    box.appendChild(b.el); lineEls.push(b.el); lineChars.push(b);
  });
  if (fxMode) fxCtl.load(prepared);
}

function renderPlain(text) {
  const box = $('#lyrics'); box.className = 'lyrics plain'; box.innerHTML = '';
  lines = null; lineEls = []; lineChars = []; lvl = [];
  text.split('\n').forEach((t) => { const d = document.createElement('div'); d.className = 'line'; d.textContent = t || ' '; box.appendChild(d); });
  box.scrollTop = 0;
  lastLines = null; lastNote = 'Esta canción no tiene letra sincronizada. Usa el modo Vinilo para leerla.';
  if (fxCtl && fxMode) fxCtl.clear(lastNote);
}

function syncLyrics(pos) {
  if (!lines || !lines.length) return;
  const p = pos + settings.lyricsOffset;
  let i = -1;
  for (let k = 0; k < lines.length; k++) { if (lines[k].t <= p) i = k; else break; }
  if (i !== activeIdx) {
    const prev = activeIdx;
    activeIdx = i;
    lineEls.forEach((e, k) => { e.classList.toggle('active', k === i); e.classList.toggle('past', k < i); });
    if (prev >= 0 && lineChars[prev]) lineChars[prev].chars.forEach((c) => c.style.removeProperty('--l'));
    lvl = [];
    if (i >= 0) {
      const box = $('#lyrics'), e = lineEls[i];
      box.scrollTo({ top: e.offsetTop - box.clientHeight / 2 + e.clientHeight / 2, behavior: 'smooth' });
    }
  }
  if (i >= 0) {
    const l = lines[i], b = lineChars[i];
    const prog = clamp((p - l.t) / l.dur, 0, 1);
    const cur = prog * (b.total + 1.3);
    for (let k = 0; k < b.chars.length; k++) {
      const v = Math.round(clamp((cur - b.starts[k]) / 1.3, 0, 1) * 50) / 50;
      if (lvl[k] !== v) { lvl[k] = v; b.chars[k].style.setProperty('--l', v); }
    }
  }
}

function facing() { return Math.round(flipDeg / 180) % 2 === 0 ? 1 : -1; }

function setupVinyl() {
  const wrap = $('#vinyl'), flipper = $('#flipper');
  let g = null;
  wrap.addEventListener('pointerdown', (e) => {
    const r = wrap.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (Math.hypot(e.clientX - cx, e.clientY - cy) > r.width / 2) return;
    g = { id: e.pointerId, cx, cy, x: e.clientX, y: e.clientY, a: Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI, moved: false, v: 0, lt: performance.now() };
    wrap.setPointerCapture(e.pointerId);
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 6) g.moved = true;
    if (!g.moved || S.playing) return;
    dragging = true;
    wrap.classList.add('grabbing');
    const a = Math.atan2(e.clientY - g.cy, e.clientX - g.cx) * 180 / Math.PI;
    let da = a - g.a;
    if (da > 180) da -= 360;
    if (da < -180) da += 360;
    g.a = a;
    const f = facing();
    rot += da * f;
    const now = performance.now();
    const dt = Math.max(1, now - g.lt) / 1000;
    g.lt = now;
    g.v = g.v * .6 + (da * f / dt) * .4;
  });
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const was = g;
    g = null;
    wrap.classList.remove('grabbing');
    if (!was.moved) {
      flipDeg += (e.clientX >= was.cx ? 1 : -1) * 180;
      flipper.style.transform = `rotateY(${flipDeg}deg)`;
    } else if (dragging) {
      const stale = performance.now() - was.lt > 90;
      omega = stale ? 0 : clamp(was.v, -1400, 1400);
      dragging = false;
    }
  };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  const arm = $('#arm');
  arm.addEventListener('pointerdown', (e) => e.stopPropagation());
  arm.addEventListener('click', (e) => { e.stopPropagation(); $('#btn-play').click(); });
}

function frame(now) {
  const dt = Math.min(.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  if (S.id) {
    const p = position();
    $('#fill').style.width = (S.duration ? (p / S.duration) * 100 : 0) + '%';
    $('#t-cur').textContent = fmt(p);
    if (fxMode) fxCtl.tick(p + settings.lyricsOffset, dt); else syncLyrics(p);
  } else { $('#fill').style.width = '0%'; $('#t-cur').textContent = '0:00'; $('#t-dur').textContent = '0:00'; }

  if (!dragging) {
    const target = S.playing ? 360 / settings.spinSpeed : 0;
    omega += (target - omega) * (1 - Math.exp(-dt / (S.playing ? .8 : .9)));
    rot += omega * dt;
  }
  $('#spin').style.transform = `rotateZ(${rot}deg)`;

  const prog = S.duration ? position() / S.duration : 0;
  const armTarget = S.id && S.playing ? 22 + prog * 16 : 0;
  armA += (armTarget - armA) * (1 - Math.exp(-dt * 5));
  $('#arm').setAttribute('transform', `rotate(${armA} 112 8)`);

  requestAnimationFrame(frame);
}

const view = { tab: 'now', stack: [] };
let navToken = 0;
const lib = () => $('#lib');

const imgOf = (images, size) => {
  if (!images || !images.length) return '';
  if (size === 'small') return images[images.length - 1].url;
  if (size === 'mid') return images[Math.min(1, images.length - 1)].url;
  return images[0].url;
};

function showTab(name) {
  navToken++;
  view.tab = name; view.stack = [];
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  $('#view-now').classList.toggle('hidden', name !== 'now');
  lib().classList.toggle('hidden', name === 'now');
  if (name === 'liked') nav(renderLiked);
  else if (name === 'playlists') nav(renderPlaylists);
  else if (name === 'artists') nav(renderArtists);
  else if (name === 'search') nav(renderSearch);
}

function nav(fn) { navToken++; view.stack.push(fn); fn(); }
function back() { navToken++; view.stack.pop(); const f = view.stack[view.stack.length - 1]; if (f) f(); }

function goto(fn) {
  if (view.tab === 'now') {
    view.tab = 'browse'; view.stack = [];
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.remove('on'));
    $('#view-now').classList.add('hidden');
    lib().classList.remove('hidden');
  }
  nav(fn);
}

function page({ title, sub, img, round, actions }) {
  const root = lib();
  root.innerHTML = ''; root.scrollTop = 0;
  const head = el('div', 'phead');
  if (view.stack.length > 1) { const b = el('button', 'icon back'); b.innerHTML = ICON_BACK; b.onclick = back; head.appendChild(b); }
  if (img !== undefined) { const c = el('div', 'pcover' + (round ? ' round' : '')); if (img) c.style.backgroundImage = `url("${img}")`; head.appendChild(c); }
  const tx = el('div', 'ptext');
  tx.appendChild(el('h1', null, title));
  if (sub) tx.appendChild(el('p', 'muted', sub));
  head.appendChild(tx);
  if (actions && actions.length) { const a = el('div', 'pact'); actions.forEach((x) => a.appendChild(x)); head.appendChild(a); }
  root.appendChild(head);
  const body = el('div', 'pbody');
  root.appendChild(body);
  return body;
}

function pill(text, fn, alt) { const b = el('button', 'pill' + (alt ? ' alt' : ''), text); b.onclick = fn; return b; }
function notice(container, text) { container.appendChild(el('div', 'notice', text)); }
function fail(container, e) {
  if (e && e.status === 401) { showLogin('Tu sesión expiró, vuelve a iniciar sesión.'); return; }
  if (e && e.status === 403) notice(container, 'Spotify no permite ver esto con tu app (límites del modo desarrollo).');
  else notice(container, 'No se pudo cargar' + (e && e.status ? ' (HTTP ' + e.status + ')' : '') + '.');
}

const savedMap = new Map();
const saveQueue = new Set();
let saveFlushTimer;

function refreshHearts() {
  document.querySelectorAll('.heart[data-id]').forEach((b) => b.classList.toggle('on', !!savedMap.get(b.dataset.id)));
}
function ensureSaved(ids) {
  ids.forEach((id) => { if (id && !savedMap.has(id)) saveQueue.add(id); });
  clearTimeout(saveFlushTimer);
  saveFlushTimer = setTimeout(flushSaved, 120);
}
async function flushSaved() {
  const ids = [...saveQueue];
  saveQueue.clear();
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40);
    try {
      const r = await spot('/me/library/contains?uris=' + chunk.map((x) => encodeURIComponent('spotify:track:' + x)).join(','));
      chunk.forEach((id, k) => savedMap.set(id, !!(r && r[k])));
    } catch {}
  }
  refreshHearts();
}
async function toggleSave(id) {
  if (!id) return;
  const now = !savedMap.get(id);
  savedMap.set(id, now);
  refreshHearts();
  try { await spot('/me/library?uris=' + encodeURIComponent('spotify:track:' + id), { method: now ? 'PUT' : 'DELETE' }); }
  catch { savedMap.set(id, !now); refreshHearts(); }
}
function heartBtn(id) {
  const b = el('button', 'icon heart'); b.innerHTML = ICON_HEART; b.dataset.id = id; b.title = 'Me gusta';
  b.classList.toggle('on', !!savedMap.get(id));
  b.onclick = (e) => { e.stopPropagation(); toggleSave(id); };
  return b;
}
function markPlaying() {
  document.querySelectorAll('.row').forEach((r) => r.classList.toggle('now', !!S.id && r.dataset.id === S.id));
}

function trackRow(t, i, onPlay) {
  const row = el('div', 'row');
  row.dataset.id = t.id;
  row.appendChild(el('div', 'rn', String(i + 1)));
  const cover = el('div', 'rc');
  const small = imgOf(t.album && t.album.images, 'small');
  if (small) cover.style.backgroundImage = `url("${small}")`;
  row.appendChild(cover);
  const rt = el('div', 'rt');
  rt.appendChild(el('div', 'name', t.name));
  const by = el('div', 'by');
  (t.artists || []).forEach((a, k) => {
    if (k) by.appendChild(document.createTextNode(', '));
    const s = el('span', 'lnk', a.name);
    s.onclick = (e) => { e.stopPropagation(); goto(() => renderArtist(a.id)); };
    by.appendChild(s);
  });
  rt.appendChild(by);
  row.appendChild(rt);
  const alb = el('div', 'alb', t.album ? t.album.name : '');
  if (t.album && t.album.id) { alb.classList.add('lnk'); alb.onclick = (e) => { e.stopPropagation(); goto(() => renderAlbum(t.album.id)); }; }
  row.appendChild(alb);
  row.appendChild(heartBtn(t.id));
  row.appendChild(el('div', 'rd', fmt(t.duration_ms || 0)));
  row.onclick = () => onPlay(i);
  if (S.id === t.id) row.classList.add('now');
  return row;
}

function card(img, name, sub, round, onClick) {
  const c = el('button', 'card');
  const im = el('div', 'cimg' + (round ? ' round' : ''));
  if (img) im.style.backgroundImage = `url("${img}")`;
  c.append(im, el('div', 'cname', name), el('div', 'csub', sub || ''));
  c.onclick = onClick;
  return c;
}

function infinite(container, firstPath, pick, nextOf, build, onFail) {
  let next = firstPath, busy = false, done = false;
  const all = [];
  const sentinel = el('div', 'sentinel');
  container.appendChild(sentinel);
  const root = lib();
  const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) more(); }, { root, rootMargin: '300px' });
  async function more() {
    if (busy || done || !next) return;
    busy = true;
    try {
      const d = await spot(next);
      const items = pick(d);
      const n = nextOf(d);
      next = n ? n.replace('https://api.spotify.com/v1', '') : null;
      const start = all.length;
      all.push(...items);
      items.forEach((it, i) => container.insertBefore(build(it, start + i, all), sentinel));
      ensureSaved(items.map((x) => x && x.id && x.type === 'track' ? x.id : null).filter(Boolean));
      if (!next) { done = true; io.disconnect(); sentinel.remove(); }
    } catch (e) {
      done = true; io.disconnect(); sentinel.remove();
      if (onFail) onFail(e); else fail(container, e);
    }
    busy = false;
    if (!done && sentinel.isConnected && sentinel.getBoundingClientRect().top < root.getBoundingClientRect().bottom + 300) more();
  }
  more();
  return all;
}

function renderLiked() {
  let all = [];
  const body = page({ title: 'Canciones que te gustan', sub: 'Tu biblioteca', img: '', actions: [pill('Reproducir', () => all.length && startPlayback({ uris: all.slice(0, 100).map((t) => t.uri) }))] });
  all = infinite(body, '/me/tracks?limit=50', (d) => d.items.map((x) => x.track).filter((t) => t && t.id), (d) => d.next,
    (t, i, list) => { savedMap.set(t.id, true); return trackRow(t, i, (k) => startPlayback({ uris: list.slice(k, k + 100).map((x) => x.uri) })); });
}

function renderPlaylists() {
  const body = page({ title: 'Tus playlists' });
  const grid = el('div', 'grid');
  body.appendChild(grid);
  infinite(grid, '/me/playlists?limit=50', (d) => d.items.filter(Boolean), (d) => d.next,
    (p) => card(imgOf(p.images, 'mid'), p.name, ((p.items && p.items.total != null ? p.items.total : p.tracks && p.tracks.total) != null ? (p.items ? p.items.total : p.tracks.total) + ' canciones · ' : '') + (p.owner ? p.owner.display_name || '' : ''), false, () => goto(() => renderPlaylist(p))));
}

function renderPlaylist(p) {
  const total = p.items && p.items.total != null ? p.items.total : p.tracks ? p.tracks.total : null;
  const body = page({ title: p.name, sub: (p.owner && p.owner.display_name ? 'De ' + p.owner.display_name : '') + (total != null ? ' · ' + total + ' canciones' : ''), img: imgOf(p.images), actions: [pill('Reproducir', () => startPlayback({ context_uri: p.uri }))] });
  infinite(body, `/playlists/${p.id}/items?limit=50`, (d) => d.items.map((x) => x && (x.item || x.track)).filter((t) => t && t.id && t.type !== 'episode'), (d) => d.next,
    (t, i) => trackRow(t, i, () => startPlayback({ context_uri: p.uri, offset: { uri: t.uri } })),
    (e) => {
      if (e.status === 403 || e.status === 404) notice(body, 'Spotify solo deja ver las canciones de tus propias playlists o las colaborativas. Puedes reproducirla completa con el botón.');
      else fail(body, e);
    });
}

function renderArtists() {
  const body = page({ title: 'Artistas que sigues' });
  const grid = el('div', 'grid');
  body.appendChild(grid);
  infinite(grid, '/me/following?type=artist&limit=50', (d) => d.artists.items, (d) => d.artists.next,
    (a) => card(imgOf(a.images, 'mid'), a.name, 'Artista', true, () => goto(() => renderArtist(a.id))));
}

async function renderAlbum(id) {
  const tk = navToken;
  const loading = page({ title: 'Cargando…', img: '' });
  let al;
  try { al = await spot('/albums/' + id); } catch (e) { if (tk === navToken) fail(loading, e); return; }
  if (tk !== navToken) return;
  const year = al.release_date ? al.release_date.slice(0, 4) : '';
  const body = page({
    title: al.name,
    sub: al.artists.map((a) => a.name).join(', ') + (year ? ' · ' + year : '') + ' · ' + al.total_tracks + ' canciones',
    img: imgOf(al.images),
    actions: [pill('Reproducir', () => startPlayback({ context_uri: al.uri }))],
  });
  const album = { id: al.id, name: al.name, images: al.images };
  const tracks = al.tracks.items.filter((t) => t && t.id).map((t) => ({ ...t, album }));
  tracks.forEach((t, i) => body.appendChild(trackRow(t, i, () => startPlayback({ context_uri: al.uri, offset: { uri: t.uri } }))));
  ensureSaved(tracks.map((t) => t.id));
}

async function renderArtist(id) {
  const tk = navToken;
  const loading = page({ title: 'Cargando…', img: '', round: true });
  let a, albums, top, following;
  try {
    a = await spot('/artists/' + id);
    [albums, top, following] = await Promise.all([
      spot('/artists/' + id + '/albums?include_groups=album,single&limit=30').catch(() => null),
      spot('/search?q=' + encodeURIComponent('artist:"' + a.name + '"') + '&type=track&limit=10').catch(() => null),
      spot('/me/library/contains?uris=' + encodeURIComponent('spotify:artist:' + id)).catch(() => null),
    ]);
  } catch (e) { if (tk === navToken) fail(loading, e); return; }
  if (tk !== navToken) return;
  let isF = !!(following && following[0]);
  const fbtn = pill('', async () => {
    isF = !isF; paint();
    try { await spot('/me/library?uris=' + encodeURIComponent('spotify:artist:' + id), { method: isF ? 'PUT' : 'DELETE' }); }
    catch { isF = !isF; paint(); }
  }, true);
  const paint = () => { fbtn.textContent = isF ? 'Siguiendo' : 'Seguir'; fbtn.classList.toggle('on', isF); };
  paint();
  const body = page({ title: a.name, sub: 'Artista', img: imgOf(a.images), round: true, actions: [pill('Reproducir', () => startPlayback({ context_uri: a.uri })), fbtn] });
  const tops = ((top && top.tracks && top.tracks.items) || []).filter((t) => t && t.id && t.artists.some((x) => x.id === id));
  if (tops.length) {
    body.appendChild(el('h3', 'sec', 'Canciones'));
    tops.forEach((t, i) => body.appendChild(trackRow(t, i, (k) => startPlayback({ uris: tops.slice(k).map((x) => x.uri) }))));
    ensureSaved(tops.map((t) => t.id));
  }
  const list = (albums && albums.items) || [];
  if (list.length) {
    body.appendChild(el('h3', 'sec', 'Discografía'));
    const grid = el('div', 'grid');
    list.forEach((al) => grid.appendChild(card(imgOf(al.images, 'mid'), al.name, (al.release_date || '').slice(0, 4) + ' · ' + (al.album_type === 'single' ? 'Sencillo' : 'Álbum'), false, () => goto(() => renderAlbum(al.id)))));
    body.appendChild(grid);
  }
}

function renderSearch() {
  const body = page({ title: 'Buscar' });
  const input = Object.assign(document.createElement('input'), { type: 'text', placeholder: 'Canciones, artistas, álbumes o playlists', spellcheck: false, className: 'sbox' });
  const out = el('div', 'results');
  body.append(input, out);
  let timer, seq = 0;
  const run = async () => {
    const q = input.value.trim();
    const my = ++seq;
    out.innerHTML = '';
    if (!q) return;
    let d;
    try { d = await spot('/search?q=' + encodeURIComponent(q) + '&type=track,artist,album,playlist&limit=10'); } catch (e) { if (my === seq) fail(out, e); return; }
    if (my !== seq) return;
    const tracks = ((d.tracks && d.tracks.items) || []).filter((t) => t && t.id);
    const artists = ((d.artists && d.artists.items) || []).filter(Boolean);
    const albums = ((d.albums && d.albums.items) || []).filter(Boolean);
    const pls = ((d.playlists && d.playlists.items) || []).filter(Boolean);
    if (tracks.length) {
      out.appendChild(el('h3', 'sec', 'Canciones'));
      tracks.forEach((t, i) => out.appendChild(trackRow(t, i, () => startPlayback({ uris: [t.uri] }))));
      ensureSaved(tracks.map((t) => t.id));
    }
    const section = (title, items, mk) => {
      if (!items.length) return;
      out.appendChild(el('h3', 'sec', title));
      const g = el('div', 'grid');
      items.forEach((x) => g.appendChild(mk(x)));
      out.appendChild(g);
    };
    section('Artistas', artists, (a) => card(imgOf(a.images, 'mid'), a.name, 'Artista', true, () => goto(() => renderArtist(a.id))));
    section('Álbumes', albums, (al) => card(imgOf(al.images, 'mid'), al.name, al.artists.map((x) => x.name).join(', '), false, () => goto(() => renderAlbum(al.id))));
    section('Playlists', pls, (p) => card(imgOf(p.images, 'mid'), p.name, p.owner ? p.owner.display_name || '' : '', false, () => goto(() => renderPlaylist(p))));
    if (!tracks.length && !artists.length && !albums.length && !pls.length) notice(out, 'Sin resultados.');
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 350); });
  input.focus();
}

function showLogin(msg) {
  clearTimeout(pollTimer);
  $('#player').classList.add('hidden');
  $('#login').classList.remove('hidden');
  $('#client-id').value = settings.clientId || '';
  $('#redirect-https').value = settings.redirectHttps || '';
  $('#login-msg').textContent = msg || '';
}
function showPlayer() {
  $('#login').classList.add('hidden');
  $('#player').classList.remove('hidden');
  setIdle();
  showTab('now');
  poll();
}

let peekTimer;
function peek() {
  document.body.classList.add('peek');
  clearTimeout(peekTimer);
  peekTimer = setTimeout(() => document.body.classList.remove('peek'), 2500);
}
function setZen(on) {
  document.body.classList.toggle('zen', on);
  if (on) { showTab('now'); $('#settings').classList.add('hidden'); peek(); }
}

async function init() {
  window.Liquid.attach($('#bg-gl'));
  fxCtl = window.LyricFX.mount($('#fx'));
  settings = { ...DEFAULTS, ...(await api.getSettings()) };
  applySettings(); buildSettings();
  document.querySelectorAll('#modes button').forEach((b) => { b.onclick = () => setLyricMode(b.dataset.mode); });
  $('#redirect-uri').textContent = settings.redirectHttps || '(la URL de arriba)';
  $('#redirect-https').addEventListener('input', () => { $('#redirect-uri').textContent = $('#redirect-https').value.trim() || '(la URL de arriba)'; });
  $('#vol').value = settings.volume;
  paintModes();
  setupVinyl();

  $('#btn-zen').onclick = () => setZen(!document.body.classList.contains('zen'));
  window.addEventListener('mousemove', () => { if (document.body.classList.contains('zen')) peek(); });
  $('#btn-fs').onclick = () => api.toggleFullscreen();
  api.onFullscreen((v) => document.body.classList.toggle('fs', v));
  $('#btn-min').onclick = () => api.minimize();
  $('#btn-close').onclick = () => api.close();
  $('#btn-settings').onclick = () => $('#settings').classList.toggle('hidden');
  $('#btn-settings-close').onclick = () => $('#settings').classList.add('hidden');
  $('#btn-widget').onclick = () => { if (!settings.widget) showTab('now'); update({ widget: !settings.widget }, { immediate: true }); $('#settings').classList.add('hidden'); };
  $('#btn-logout').onclick = async () => { await api.logout(); $('#settings').classList.add('hidden'); showLogin(); };

  $('#btn-login').onclick = async () => {
    const id = $('#client-id').value.trim();
    const https = $('#redirect-https').value.trim();
    if (!id) { $('#login-msg').textContent = 'Pega tu Client ID primero.'; return; }
    if (https && !/^https:\/\/\S+$/i.test(https)) { $('#login-msg').textContent = 'La URL de redirección debe empezar con https://'; return; }
    await api.setSettings({ redirectHttps: https });
    settings.redirectHttps = https;
    $('#login-msg').textContent = 'Se abrió tu navegador, autoriza la app y toca "Abrir Glassify"…';
    const res = await api.login(id);
    if (res.ok) { settings.clientId = id; showPlayer(); }
    else $('#login-msg').textContent = 'No se pudo: ' + res.error + (https ? '' : ' · Si Spotify mostró "Insecure redirect URI", usa la URL https (mira el LEEME).');
  };

  document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });

  $('#artist').onclick = () => { if (S.id && S.artists[0] && S.artists[0].id) goto(() => renderArtist(S.artists[0].id)); };
  $('#btn-like').onclick = () => toggleSave($('#btn-like').dataset.id);

  $('#btn-play').onclick = () => {
    const was = S.playing;
    S.progress = position(); S.stamp = performance.now(); S.playing = !was;
    document.body.classList.toggle('playing', S.playing);
    command(() => spot(was ? '/me/player/pause' : '/me/player/play', { method: 'PUT' }));
  };
  $('#btn-next').onclick = () => command(() => spot('/me/player/next', { method: 'POST' }));
  $('#btn-prev').onclick = () => command(() => spot('/me/player/previous', { method: 'POST' }));
  $('#btn-shuffle').onclick = () => { S.shuffle = !S.shuffle; paintModes(); command(() => spot('/me/player/shuffle?state=' + S.shuffle, { method: 'PUT' })); };
  $('#btn-repeat').onclick = () => {
    const order = ['off', 'context', 'track'];
    S.repeat = order[(order.indexOf(S.repeat) + 1) % 3];
    paintModes();
    command(() => spot('/me/player/repeat?state=' + S.repeat, { method: 'PUT' }));
  };
  $('#bar').onclick = (e) => {
    if (!S.duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    const ms = Math.round(((e.clientX - r.left) / r.width) * S.duration);
    S.progress = ms; S.stamp = performance.now();
    command(() => spot('/me/player/seek?position_ms=' + ms, { method: 'PUT' }));
  };
  let volTimer;
  $('#vol').oninput = (e) => {
    const v = Number(e.target.value);
    update({ volume: v });
    clearTimeout(volTimer);
    volTimer = setTimeout(() => {
      command(() => spot('/me/player/volume?volume_percent=' + v, { method: 'PUT' }));
    }, 120);
  };

  window.addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); $('#btn-play').click(); }
    if (e.code === 'ArrowRight') $('#btn-next').click();
    if (e.code === 'ArrowLeft') $('#btn-prev').click();
    if (e.code === 'KeyH') setZen(!document.body.classList.contains('zen'));
    if (e.code === 'Escape') { if (document.body.classList.contains('zen')) setZen(false); else if (document.body.classList.contains('fs')) api.toggleFullscreen(false); }
    if (e.code === 'KeyF' || e.code === 'F11') { e.preventDefault(); api.toggleFullscreen(); }
    if (e.code === 'KeyL') setLyricMode(MODES[(MODES.indexOf(settings.lyricsMode) + 1) % MODES.length]);
  });

  requestAnimationFrame(frame);
  (await api.hasSession()) ? showPlayer() : showLogin(settings.clientId ? 'Glassify ahora reproduce audio y trae tu biblioteca: inicia sesión de nuevo para dar los permisos nuevos.' : '');
}
init();
