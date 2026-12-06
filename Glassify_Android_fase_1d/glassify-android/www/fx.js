'use strict';
(() => {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };
  const rng = (a) => () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const letters = (w) => (w.match(/[\p{L}\p{N}]/gu) || []).length;
  const scan = (lines, p) => {
    let i = -1;
    for (let k = 0; k < lines.length; k++) { if (lines[k].t <= p) i = k; else break; }
    return i;
  };
  const wordAt = (line, p) => {
    let j = -1;
    for (let k = 0; k < line.words.length; k++) { if (line.words[k].t0 <= p) j = k; else break; }
    return j;
  };

  function prepare(parsed, duration) {
    return parsed.map((l, k) => {
      const next = parsed[k + 1];
      const span = Math.max(400, (next ? next.t : (duration || l.t + 6000)) - l.t);
      const raw = l.text.split(/\s+/).filter(Boolean);
      const ws = raw.map((w) => Math.max(1, letters(w) + (w.length - letters(w)) * .25));
      const total = (ws.reduce((a, b) => a + b, 0) + Math.max(0, raw.length - 1) * .35) || 1;
      const dur = clamp(total * 75, span * .55, span * .93);
      let cum = 0;
      const words = raw.map((w, i) => {
        const t0 = l.t + dur * cum / total;
        cum += ws[i] + .35;
        const t1 = l.t + dur * Math.min(cum - .35, total) / total;
        return { w, t0, t1, n: letters(w) };
      });
      return { t: l.t, text: l.text, dur, end: l.t + dur, span, words };
    });
  }

  function karaoke(root, lines) {
    const col = el('div', 'kx-col');
    const rows = lines.map((l) => {
      const d = el('div', 'kx-line');
      const ws = l.words.map((w) => {
        const s = el('span', 'kx-w', w.w);
        s.style.setProperty('--p', 0);
        d.appendChild(s);
        d.appendChild(document.createTextNode(' '));
        return s;
      });
      col.appendChild(d);
      return { d, ws, last: ws.map(() => 0) };
    });
    root.appendChild(col);
    let active = -9, curW = -1;
    const setWords = (k, v) => { rows[k].ws.forEach((s, m) => { if (rows[k].last[m] !== v) { rows[k].last[m] = v; s.style.setProperty('--p', v); } s.classList.remove('cur'); }); };
    function layout(i) {
      rows.forEach((r, k) => {
        const o = k - i;
        const a = Math.abs(o);
        r.d.classList.toggle('on', o === 0);
        r.d.style.opacity = o === 0 ? 1 : o === 1 ? .4 : o === 2 ? .18 : o === -1 ? .16 : 0;
        r.d.style.filter = o === 0 ? 'none' : `blur(${Math.min(7, a * 2 + 1.5)}px)`;
        r.d.style.transform = `scale(${o === 0 ? 1 : .9})`;
        if (o < 0) setWords(k, 100);
        else if (o > 0) setWords(k, 0);
      });
      const base = rows[Math.max(i, 0)];
      if (base) col.style.transform = `translateY(${-(base.d.offsetTop + base.d.offsetHeight / 2)}px)`;
    }
    const ro = new ResizeObserver(() => layout(active));
    ro.observe(root);
    return {
      tick(p) {
        const i = scan(lines, p);
        if (i !== active) { active = i; curW = -1; layout(i); }
        if (i < 0) return;
        const l = lines[i], r = rows[i];
        const j = wordAt(l, p);
        l.words.forEach((w, m) => {
          const v = Math.round(clamp((p - w.t0) / Math.max(140, w.t1 - w.t0), 0, 1) * 100);
          if (r.last[m] !== v) { r.last[m] = v; r.ws[m].style.setProperty('--p', v); }
        });
        if (j !== curW) { curW = j; r.ws.forEach((s, m) => s.classList.toggle('cur', m === j)); }
      },
      destroy() { ro.disconnect(); },
    };
  }

  const SMALL = new Set(['with', 'into', 'of', 'to', 'in', 'on', 'at', 'a', 'an', 'the', 'and', 'or', 'for', 'from', 'by', 'as', 'de', 'con', 'en', 'y', 'un', 'una', 'el', 'la', 'del', 'al', 'por', 'para', 'que']);

  function typo(root, lines) {
    const stage = el('div', 'tp-stage');
    root.appendChild(stage);
    let active = -9, shown = null, prev = null, jPrev = -9, lingering = false;

    function plan(line) {
      const r = rng(hash(line.text));
      const n = line.words.length;
      const st = line.words.map((w, i) => {
        const lw = w.w.replace(/[^\p{L}\p{N}']/gu, '').toLowerCase();
        return { small: SMALL.has(lw) && n > 3 && i > 0 && i < n - 1, outline: false, box: false, vert: false };
      });
      let best = -1;
      line.words.forEach((w, i) => { if (!st[i].small && w.n >= 5 && (best < 0 || w.n > line.words[best].n)) best = i; });
      if (best >= 0 && r() < .75) st[best].outline = true;
      const cand = line.words.map((w, i) => i).filter((i) => !st[i].small && !st[i].outline && i > 0 && line.words[i].n >= 2);
      if (cand.length && r() < .8) st[cand[Math.floor(r() * cand.length)]].box = true;
      const last = n - 1;
      if (n >= 4 && line.words[last].n <= 5 && !st[last].outline && r() < 0) { st[last].vert = true; st[last].box = false; }
      const rows = [];
      let row = [], units = 0;
      const budget = n > 8 ? 12.5 : 10.5;
      line.words.forEach((w, i) => {
        if (st[i].vert) return;
        const u = (st[i].small ? w.n * .42 : w.n) + .4;
        if (row.length && units + u > budget) { rows.push(row); row = []; units = 0; }
        row.push(i); units += u;
      });
      if (row.length) rows.push(row);
      return { st, rows, vert: st.findIndex((s) => s.vert) };
    }

    function build(line) {
      const pl = plan(line);
      const poster = el('div', 'tp');
      const rowsEl = el('div', 'tp-rows');
      const words = [];
      pl.rows.forEach((row) => {
        const re = el('div', 'tp-row');
        row.forEach((wi) => {
          const s = el('span', 'tw s-future', line.words[wi].w);
          if (pl.st[wi].small) s.classList.add('sm');
          if (pl.st[wi].outline) s.classList.add('ol');
          if (pl.st[wi].box) s.classList.add('bx');
          words[wi] = s;
          re.appendChild(s);
        });
        rowsEl.appendChild(re);
      });
      const body = el('div', 'tp-body');
      body.appendChild(rowsEl);
      if (pl.vert >= 0) {
        const v = el('span', 'tw vt bx s-future', line.words[pl.vert].w);
        words[pl.vert] = v;
        body.appendChild(v);
      }
      poster.appendChild(body);
      stage.appendChild(poster);
      const obj = { poster, rowsEl, words, pl, line };
      size(obj);
      return obj;
    }

    function size(o) {
      const w = root.clientWidth * .86, h = stage.clientHeight * .72;
      const f = [1, 1.04, .8, .66, .58, .5];
      const hs = o.pl.rows.map((_, ri) => f[Math.min(ri, f.length - 1)]);
      let base = h / ((hs.reduce((a, b) => a + b, 0) || 1) * .98);
      const avail = w - (o.pl.vert >= 0 ? Math.min(w * .14, h * .2) : 0);
      o.pl.rows.forEach((row, ri) => {
        const units = row.reduce((a, wi) => a + (o.pl.st[wi].small ? o.line.words[wi].n * .45 : o.line.words[wi].n * .76) + .32, 0);
        base = Math.min(base, avail / (units * hs[ri]));
      });
      base = clamp(base, 20, 200);
      o.rowsEl.childNodes.forEach((re, ri) => { re.style.fontSize = (base * hs[ri]).toFixed(1) + 'px'; });
      if (o.pl.vert >= 0) o.words[o.pl.vert].style.fontSize = (base * .82).toFixed(1) + 'px';
    }

    function paint(o, j) {
      o.words.forEach((s, wi) => {
        const state = wi < j - 1 ? 'done' : wi === j - 1 ? 'cur' : wi === j ? 'next' : 'future';
        const want = 's-' + state;
        if (!s.classList.contains(want)) {
          s.classList.remove('s-done', 's-cur', 's-next', 's-future');
          s.classList.add(want);
        }
      });
    }

    const ro = new ResizeObserver(() => { if (shown) size(shown); });
    ro.observe(root);

    return {
      tick(p) {
        const i = scan(lines, p);
        if (i !== active) {
          active = i; jPrev = -9; lingering = false;
          if (prev) { prev.poster.remove(); prev = null; }
          if (shown) {
            shown.poster.classList.remove('show');
            shown.poster.classList.add('out');
            const old = shown;
            prev = old;
            setTimeout(() => { if (prev === old) { old.poster.remove(); prev = null; } }, 600);
          }
          shown = null;
          if (i >= 0) {
            shown = build(lines[i]);
            void shown.poster.offsetWidth;
            shown.poster.classList.add('show');
          }
        }
        if (!shown) return;
        const idle = p > lines[i].end + 900;
        if (idle !== lingering) { lingering = idle; shown.poster.classList.toggle('idle', idle); }
        const j = wordAt(lines[i], p) + 1;
        if (j !== jPrev) { jPrev = j; paint(shown, j); }
      },
      destroy() { ro.disconnect(); },
    };
  }

  function metro(root, lines) {
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (tag, attrs) => {
      const e = document.createElementNS(NS, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      return e;
    };
    const svg = mk('svg', { class: 'mt-svg' });
    const defs = mk('defs', {});
    defs.innerHTML = '<filter id="mtglow" x="-150%" y="-150%" width="400%" height="400%"><feGaussianBlur stdDeviation="6"/></filter>';
    const route = mk('g', {});
    svg.append(defs, route);
    root.appendChild(svg);

    const PAL = window.GlassPalette && window.GlassPalette.length ? window.GlassPalette : ['#ff5fa2', '#35d07f', '#5b7bff', '#ffb020', '#a78bfa', '#22d3ee'];
    const GRAY = '#8e93a8';
    const r = rng(7);
    const segs = [];
    const keys = [];
    let prevConn = null;

    lines.forEach((l, k) => {
      const color = PAL[k % PAL.length];
      const widths = l.words.map((w) => Math.max(26, w.n * 8.6 + 12));
      let sx = prevConn ? prevConn[prevConn.length - 1][0] : 0;
      const sy = prevConn ? prevConn[prevConn.length - 1][1] : 0;
      const stations = [];
      l.words.forEach((w, i) => {
        if (i) sx += widths[i - 1] / 2 + widths[i] / 2 + 22;
        stations.push([sx, sy]);
      });
      const path = (prevConn ? prevConn.slice(0, -1) : []).concat(stations);
      const cum = [0];
      for (let m = 1; m < path.length; m++) cum.push(cum[m - 1] + Math.hypot(path[m][0] - path[m - 1][0], path[m][1] - path[m - 1][1]));
      const L = cum[cum.length - 1];
      const off = path.length - stations.length;

      const g = mk('g', { class: 'mt-seg' });
      const d = 'M' + path.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L');
      g.appendChild(mk('path', { d, class: 'mt-base', stroke: color }));
      const over = mk('path', { d, class: 'mt-over', stroke: GRAY, 'stroke-dasharray': '0 ' + (L + 2) });
      g.appendChild(over);
      const dots = [], labels = [];
      stations.forEach((q, i) => {
        const last = i === stations.length - 1;
        const c = mk('circle', { cx: q[0], cy: q[1], r: last ? 8 : 4.5, class: last ? 'mt-ix' : 'mt-st', stroke: last ? '#fff' : color });
        g.appendChild(c); dots.push(c);
        const t = mk('text', { x: q[0], y: q[1] + 28, class: 'mt-lb' });
        t.textContent = l.words[i].w;
        g.appendChild(t); labels.push(t);
      });
      route.appendChild(g);
      segs.push({ g, over, dots, labels, L, color, stations });

      stations.forEach((q, i) => keys.push({ t: l.words[i].t0, x: q[0], y: q[1], seg: k, dist: cum[off + i] }));
      const nextLine = lines[k + 1];
      const lx = stations[stations.length - 1][0];
      const lastT = l.words[l.words.length - 1].t0;
      if (nextLine) {
        const dir = sy > 110 ? -1 : sy < -110 ? 1 : (r() < .5 ? -1 : 1);
        const dy = dir * (40 + Math.round(r() * 3) * 20);
        const ad = Math.abs(dy);
        const conn = [[lx, sy], [lx + 26, sy], [lx + 26 + ad, sy + dy], [lx + 26 + ad + 34, sy + dy]];
        const cc = [0];
        for (let m = 1; m < conn.length; m++) cc.push(cc[m - 1] + Math.hypot(conn[m][0] - conn[m - 1][0], conn[m][1] - conn[m - 1][1]));
        const tTravel = Math.max(l.words[l.words.length - 1].t1, nextLine.t - 900, lastT + 1);
        const tEnd = Math.max(nextLine.t, tTravel + 1);
        keys.push({ t: tTravel, x: lx, y: sy, seg: k, dist: L });
        for (let m = 0; m < 3; m++) keys.push({ t: tTravel + (tEnd - tTravel) * cc[m] / cc[3], x: conn[m][0], y: conn[m][1], seg: k + 1, dist: cc[m] });
        prevConn = conn;
      } else {
        keys.push({ t: lastT + 600, x: lx, y: sy, seg: k, dist: L });
      }
    });

    const marker = mk('g', {});
    marker.appendChild(mk('circle', { r: 15, fill: '#fff', opacity: .6, filter: 'url(#mtglow)' }));
    marker.appendChild(mk('circle', { r: 5.5, fill: '#fff' }));
    route.appendChild(marker);

    let W = root.clientWidth, H = root.clientHeight;
    const ro = new ResizeObserver(() => { W = root.clientWidth; H = root.clientHeight; });
    ro.observe(root);

    let ki = 0, seg = -9, lineIdx = -9, wordIdx = -9, camX = null, camY = 0;

    function setSegs(s) {
      segs.forEach((q, k) => {
        q.g.style.display = Math.abs(k - s) <= 2 ? '' : 'none';
        if (k < s) q.over.setAttribute('stroke-dasharray', (q.L + 2) + ' 0');
        else if (k > s) q.over.setAttribute('stroke-dasharray', '0 ' + (q.L + 2));
      });
    }
    function setWords(i, j) {
      for (let k = Math.max(0, i - 2); k <= Math.min(segs.length - 1, i + 2); k++) {
        const q = segs[k];
        q.labels.forEach((t, m) => {
          const cls = k < i || (k === i && m < j) ? 'mt-lb past' : k === i && m === j ? 'mt-lb cur' : 'mt-lb';
          if (t.getAttribute('class') !== cls) t.setAttribute('class', cls);
          q.dots[m].classList.toggle('past', k < i || (k === i && m < j));
        });
      }
    }

    return {
      tick(p, dt) {
        while (ki + 1 < keys.length && keys[ki + 1].t <= p) ki++;
        while (ki > 0 && keys[ki].t > p) ki--;
        const a = keys[ki], b = keys[ki + 1];
        let x = a.x, y = a.y, dist = a.dist;
        if (b && b.seg === a.seg && b.t - a.t > 1) {
          const f = clamp((p - a.t) / (b.t - a.t), 0, 1);
          x = a.x + (b.x - a.x) * f; y = a.y + (b.y - a.y) * f; dist = a.dist + (b.dist - a.dist) * f;
        }
        if (a.seg !== seg) { seg = a.seg; setSegs(seg); }
        segs[seg].over.setAttribute('stroke-dasharray', dist.toFixed(1) + ' ' + (segs[seg].L + 2));
        const i = scan(lines, p);
        const j = i >= 0 ? wordAt(lines[i], p) : -1;
        if (i !== lineIdx || j !== wordIdx) { lineIdx = i; wordIdx = j; setWords(Math.max(i, 0), j); }
        marker.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        if (camX === null) { camX = x; camY = y; }
        const k = 1 - Math.exp(-dt * 5);
        camX += (x - camX) * k; camY += (y - camY) * k;
        route.setAttribute('transform', `translate(${(W / 2 - camX).toFixed(1)} ${(H / 2 - camY).toFixed(1)})`);
      },
      destroy() { ro.disconnect(); },
    };
  }

  function flow(root, lines) {
    const wrap = el('div', 'fl-wrap');
    root.appendChild(wrap);
    let active = -9, set = null, jPrev = -9, idle = false;

    function build(line) {
      const r = rng(hash(line.text) ^ 0x9e3779b9);
      const box = el('div', 'fl-line');
      const items = line.words.map((w) => {
        const s = el('span', 'fl-w', w.w);
        const ax = (r() * 2 - 1) * 16, ay = (r() * 2 - 1) * 9;
        const f = .8 + r() * .55;
        s.style.fontSize = `calc(var(--fls) * ${f.toFixed(2)})`;
        s.style.fontWeight = r() < .3 ? 900 : 700;
        box.appendChild(s);
        return { s, ax, ay };
      });
      wrap.appendChild(box);
      return { box, items };
    }

    function pose(o, j) {
      o.items.forEach((it, k) => {
        const d = j - k;
        let x, y, sc, b, op;
        if (d < 0) { x = it.ax; y = it.ay; sc = 1.5; b = 16; op = 0; }
        else if (d === 0) { x = it.ax * .5; y = it.ay * .5; sc = 1; b = 0; op = 1; }
        else {
          const q = Math.min(d, 5);
          x = it.ax * (1 + q * .25) - q * 2.5; y = it.ay * (1 + q * .2) - q * 3.2;
          sc = Math.max(.25, 1 - q * .2); b = q * 2.6; op = d > 4 ? 0 : Math.max(0, 1 - q * .24);
        }
        const st = it.s.style;
        st.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}vmin, ${y.toFixed(1)}vmin) scale(${sc.toFixed(2)})`;
        st.filter = `blur(${b.toFixed(1)}px)`;
        st.opacity = op;
        it.s.classList.toggle('cur', d === 0);
      });
    }

    return {
      tick(p) {
        const i = scan(lines, p);
        if (i !== active) {
          active = i; jPrev = -9; idle = false;
          if (set) { const old = set; old.box.classList.add('leave'); setTimeout(() => old.box.remove(), 500); set = null; }
          if (i >= 0) { set = build(lines[i]); pose(set, -1); void set.box.offsetWidth; }
        }
        if (!set) return;
        const nowIdle = p > lines[i].end + 600;
        if (nowIdle !== idle) { idle = nowIdle; set.box.classList.toggle('idle', idle); }
        const j = wordAt(lines[i], p);
        if (j !== jPrev) { jPrev = j; pose(set, j); }
      },
      destroy() {},
    };
  }

  const RENDERERS = { karaoke, tipografia: typo, metro, flujo: flow };

  function mount(root) {
    let mode = 'karaoke', lines = [], impl = null;
    function rebuild() {
      if (impl) impl.destroy();
      impl = null;
      root.innerHTML = '';
      if (lines.length && RENDERERS[mode]) impl = RENDERERS[mode](root, lines);
    }
    return {
      setMode(m) { if (m === mode && impl) return; mode = m; rebuild(); },
      load(l) { lines = l; rebuild(); },
      clear(text) {
        lines = [];
        if (impl) impl.destroy();
        impl = null;
        root.innerHTML = '';
        if (text) root.appendChild(el('div', 'fx-note', text));
      },
      tick(p, dt) { if (impl) impl.tick(p, dt); },
    };
  }

  window.LyricFX = { prepare, mount };
})();
