'use strict';
// Reemplazo en Android del puente window.glass de la versión de escritorio.
(() => {
  const DEEP = 'com.glassify.app://callback';
  const SCOPES = [
    'user-read-playback-state', 'user-modify-playback-state', 'user-read-currently-playing',
    'user-library-read', 'user-library-modify', 'playlist-read-private', 'playlist-read-collaborative',
    'user-follow-read', 'user-follow-modify', 'user-top-read',
  ].join(' ');
  const MOBILE = {
    theme: 'rojo', accent: '', accentFromArt: false, tintOpacity: 70,
    artBackground: true, liquidBg: true, lyricsMode: 'tipografia', lyricsSize: 22,
  };
  const plugins = (window.Capacitor && window.Capacitor.Plugins) || {};
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const random = () => b64(crypto.getRandomValues(new Uint8Array(48)));

  const redirectNow = () => { const s = read('glass.settings'); return (s && s.redirectHttps) || DEEP; };

  let waiting = null;
  let exchanging = false;
  let refreshing = null;

  async function tokenRequest(params) {
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.error_description || data.error || 'HTTP ' + r.status); e.code = data.error; throw e; }
    return data;
  }

  function saveTokens(d, clientId, oldRefresh) {
    write('glass.auth', { clientId, access: d.access_token, refresh: d.refresh_token || oldRefresh, expires: Date.now() + (d.expires_in - 60) * 1000 });
  }

  const finish = (res) => { if (waiting) { waiting(res); waiting = null; } };

  async function handleCallback(url) {
    if (!url || !url.startsWith(DEEP)) return;
    const q = new URL(url).searchParams;
    const pk = read('glass.pkce');
    if (!pk || q.get('state') !== pk.state) return;
    localStorage.removeItem('glass.pkce');
    exchanging = true;
    try {
      if (!q.get('code')) throw new Error(q.get('error') || 'Sin autorización');
      const d = await tokenRequest({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: pk.redirect || DEEP, client_id: pk.clientId, code_verifier: pk.verifier });
      saveTokens(d, pk.clientId);
      write('glass.settings', { ...read('glass.settings'), clientId: pk.clientId });
      finish({ ok: true });
    } catch (e) { finish({ ok: false, error: e.message }); }
    exchanging = false;
    if (plugins.Browser) plugins.Browser.close().catch(() => {});
  }

  if (plugins.App) plugins.App.addListener('appUrlOpen', (e) => handleCallback(e.url));
  if (plugins.Browser) plugins.Browser.addListener('browserFinished', () => {
    setTimeout(() => { if (!exchanging && read('glass.pkce')) finish({ ok: false, error: 'Inicio de sesión cancelado' }); }, 5000);
  });

  // Si Android cerró la app mientras estabas en el navegador, el enlace llega al arrancar.
  const booted = (async () => {
    if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));
    try { const l = plugins.App && await plugins.App.getLaunchUrl(); if (l) await handleCallback(l.url); } catch {}
  })();

  window.glass = {
    async getSettings() { await booted; return { ...MOBILE, ...read('glass.settings'), widget: false }; },
    async setSettings(patch) { write('glass.settings', { ...read('glass.settings'), ...patch }); },
    async redirectUri() { return redirectNow(); },
    async hasSession() { const a = read('glass.auth'); return !!(a && a.refresh); },
    async login(clientId) {
      try {
        if (!plugins.Browser || !plugins.App) return { ok: false, error: 'El login solo funciona dentro de la app de Android' };
        const verifier = random(), state = random();
        const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
        const redirect = redirectNow();
        write('glass.pkce', { verifier, state, clientId, redirect });
        const done = new Promise((resolve) => { finish({ ok: false, error: 'Reintentando' }); waiting = resolve; });
        await plugins.Browser.open({ url: 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
          response_type: 'code', client_id: clientId, scope: SCOPES, redirect_uri: redirect, state,
          code_challenge_method: 'S256', code_challenge: challenge,
        }) });
        return await done;
      } catch (e) { return { ok: false, error: e.message }; }
    },
    async logout() { localStorage.removeItem('glass.auth'); },
    async getToken() {
      const a = read('glass.auth');
      if (!a) return null;
      if (Date.now() < a.expires) return a.access;
      if (!refreshing) {
        refreshing = tokenRequest({ grant_type: 'refresh_token', refresh_token: a.refresh, client_id: a.clientId })
          .then((d) => { saveTokens(d, a.clientId, a.refresh); return d.access_token; })
          .catch((e) => { if (e.code === 'invalid_grant') { localStorage.removeItem('glass.auth'); return null; } throw e; })
          .finally(() => { refreshing = null; });
      }
      return refreshing;
    },
    minimize() {}, close() {}, toggleFullscreen() {}, onFullscreen() {},
  };
})();
