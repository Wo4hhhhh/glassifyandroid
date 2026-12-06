'use strict';
// Ajustes de la interfaz para Android. Se carga después de app.js y reutiliza sus funciones.
(() => {
  // Tema rojo y fuera las opciones que solo existen en escritorio
  THEMES.rojo = { accent: '#e50008', tint: '0, 0, 0' };
  SCHEMA.find((f) => f.key === 'theme').options.unshift('rojo');
  const desktopOnly = ['material', 'opacity', 'alwaysOnTop', 'vinylSize'];
  for (let i = SCHEMA.length - 1; i >= 0; i--) {
    if (desktopOnly.includes(SCHEMA[i].key) || SCHEMA[i].group === 'Ventana') SCHEMA.splice(i, 1);
  }

  const PAGES = ['tipografia', 'vinilo', 'karaoke', 'metro', 'flujo'];
  const baseApply = applySettings;
  applySettings = () => {
    baseApply();
    document.querySelectorAll('#dots button').forEach((b) => b.classList.toggle('on', b.dataset.mode === settings.lyricsMode));
  };
  document.querySelectorAll('#dots button').forEach((b) => { b.onclick = () => setLyricMode(b.dataset.mode); });

  // Deslizar el hero cambia de vista
  let start = null;
  const hero = $('#hero');
  hero.addEventListener('touchstart', (e) => {
    start = e.target.closest('#vinyl') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  hero.addEventListener('touchend', (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
    start = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const i = Math.max(0, PAGES.indexOf(settings.lyricsMode));
    setLyricMode(PAGES[(i + (dx < 0 ? 1 : PAGES.length - 1)) % PAGES.length]);
  }, { passive: true });

  const baseArt = setArt;
  setArt = (url) => {
    baseArt(url);
    document.documentElement.style.setProperty('--art', url ? `url("${url}")` : 'none');
  };

  // Reproductor completo: tocar la letra, la portada o el título
  const isFull = () => document.body.classList.contains('lyrics-full');
  const full = (on) => {
    if (on) { $('#view-now').scrollTop = 0; $('#settings').classList.add('hidden'); }
    document.body.classList.toggle('lyrics-full', on);
  };
  $('#hero').addEventListener('click', (e) => {
    if (e.target.closest('#vinyl')) return;
    e.stopPropagation();
    full(!isFull());
  }, true);
  const openFromDock = (e) => {
    if (isFull()) return;
    e.stopPropagation();
    if (view.tab !== 'now') showTab('now');
    full(true);
  };
  $('#mini-art').addEventListener('click', openFromDock);
  $('.dock .mt').addEventListener('click', openFromDock, true);

  // Navegación
  const paintNav = (key) => document.querySelectorAll('#bottom button').forEach((b) => b.classList.toggle('on', b.dataset.nav === key));
  const NAV_OF = { now: 'home', liked: 'library', playlists: 'library', artists: 'library', search: 'explore' };
  const baseTab = showTab;
  showTab = (name) => {
    full(false);
    $('#settings').classList.add('hidden');
    baseTab(name);
    paintNav(NAV_OF[name]);
  };
  const baseGoto = goto;
  goto = (fn) => { full(false); baseGoto(fn); };
  const actions = { home: () => showTab('now'), library: () => showTab('playlists'), explore: () => showTab('search'), profile: () => $('#btn-settings').click() };
  document.querySelectorAll('#bottom button').forEach((b) => { b.onclick = () => actions[b.dataset.nav](); });
  $('#btn-search').onclick = () => showTab('search');

  // Por Tus Gustos
  async function topTracks(limit) {
    try {
      const d = await spot('/me/top/tracks?time_range=short_term&limit=' + limit);
      if (d && d.items.length) return d.items;
    } catch {}
    const d = await spot('/me/tracks?limit=' + limit);
    return d.items.map((x) => x.track).filter((t) => t && t.id);
  }
  const playFrom = (list, i) => startPlayback({ uris: list.slice(i).map((t) => t.uri) });

  // Mismo género que lo que suena: primero tus me gusta, luego recomendaciones.
  const genreCache = new Map();
  let likedCache = null;
  let recSeq = 0;
  let recList = [];
  const searchItems = async (q, type) => {
    const d = await spot('/search?q=' + encodeURIComponent(q) + '&type=' + type + '&limit=10');
    return ((d && d[type + 's'] && d[type + 's'].items) || []).filter((x) => x && x.id);
  };
  async function liked() {
    if (!likedCache) {
      const d = await spot('/me/tracks?limit=50');
      likedCache = d.items.map((x) => x.track).filter((t) => t && t.id);
    }
    return likedCache;
  }
  async function byGenre(artist) {
    if (genreCache.has(artist.id)) return genreCache.get(artist.id);
    const info = await spot('/artists/' + artist.id).catch(() => null);
    const genre = info && info.genres && info.genres[0];
    const [peers, found, mine] = await Promise.all([
      genre ? searchItems('genre:"' + genre + '"', 'artist').catch(() => []) : [],
      searchItems(genre ? 'genre:"' + genre + '"' : 'artist:"' + artist.name + '"', 'track').catch(() => []),
      liked().catch(() => []),
    ]);
    const ids = new Set([artist.id, ...peers.map((a) => a.id)]);
    const same = mine.filter((t) => t.artists.some((a) => ids.has(a.id)));
    const seen = new Set();
    const list = [...same.slice(0, 10), ...found].filter((t) => !seen.has(t.id) && seen.add(t.id));
    const res = { genre, list };
    if (list.length) genreCache.set(artist.id, res);
    return res;
  }

  function paintRecs(list, label) {
    recList = list;
    const row = $('#recs');
    row.innerHTML = ''; row.scrollLeft = 0;
    $('#recs-sub').textContent = label;
    list.filter((t) => t.id !== S.id).forEach((t) => row.appendChild(card(imgOf(t.album.images, 'mid'), t.name, t.artists.map((a) => a.name).join(', '), false, () => playFrom(list, list.indexOf(t)))));
    if (!list.length) notice(row, 'Escucha algo en Spotify y aquí aparecerá.');
  }

  async function loadRecs(artist) {
    const my = ++recSeq;
    try {
      let res = artist && artist.id ? await byGenre(artist) : null;
      let label = res ? (res.genre ? 'Porque escuchas ' + res.genre : 'Más de ' + artist.name) : '';
      if (!res || !res.list.length) { res = { list: await topTracks(10) }; label = 'Lo que más escuchas'; }
      if (my === recSeq) paintRecs(res.list, label);
    } catch (e) { if (my === recSeq) { $('#recs').innerHTML = ''; fail($('#recs'), e); } }
  }

  const baseTrack = onTrack;
  onTrack = (raw, dur) => {
    baseTrack(raw, dur);
    $('#explicit').classList.toggle('hidden', !raw.explicit);
    loadRecs(S.artists[0]);
  };

  function renderTop() {
    const body = page({ title: 'Por Tus Gustos', sub: $('#recs-sub').textContent });
    const list = recList;
    list.forEach((t, i) => body.appendChild(trackRow(t, i, () => playFrom(list, i))));
    ensureSaved(list.map((t) => t.id));
  }
  $('#btn-all').onclick = () => goto(renderTop);

  const baseShow = showPlayer;
  showPlayer = () => { baseShow(); loadRecs(); };

  // Botón atrás de Android
  const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (App) App.addListener('backButton', () => {
    if (!$('#settings').classList.contains('hidden')) $('#settings').classList.add('hidden');
    else if (isFull()) full(false);
    else if (view.stack.length > 1) back();
    else if (view.tab !== 'now' && !$('#player').classList.contains('hidden')) showTab('now');
    else App.minimizeApp();
  });
})();

