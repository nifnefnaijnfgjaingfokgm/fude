// Search by drawing: a small pad under the header, and a recognizer that compares the drawing with
// every kanji's KanjiVG strokes. Order, direction and stroke count don't have to be exact.
import * as S from './store.js?v=20261129151552';
import { makeBox } from './draw.js?v=20261129151552';
const NS = 'http://www.w3.org/2000/svg', P = 10, BOX = 109;
const { esc } = S;

/* ---------- Recognizer ---------- */
const sample = (pts, n = P) => {
  // Even spacing along the stroke, n points.
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = d.at(-1); if (!L) return Array.from({ length: n }, () => [...pts[0]]);
  const out = []; let j = 0;
  for (let i = 0; i < n; i++) {
    const t = L * i / (n - 1); while (j < d.length - 2 && d[j + 1] < t) j++;
    const seg = d[j + 1] - d[j] || 1, f = Math.min(1, (t - d[j]) / seg);
    out.push([pts[j][0] + f * (pts[j + 1][0] - pts[j][0]), pts[j][1] + f * (pts[j + 1][1] - pts[j][1])]);
  }
  return out;
};
/** Centre on the bounding box and scale by its longer side (with a floor, so 一 doesn't blow up). */
const norm = strokes => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const sc = Math.max(x1 - x0, y1 - y0, 25), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return strokes.map(s => s.map(([x, y]) => [(x - cx) / sc, (y - cy) / sc]));
};
const raw = strokes => strokes.map(s => s.map(([x, y]) => [x / BOX, y / BOX]));

let templates = null, building = null;
/** Turn every stroke path into points, once. Yields now and then so the page stays responsive. */
export function prepare() {
  return building ??= (async () => {
    const strokes = await S.load('strokes'), path = document.createElementNS(NS, 'path'), out = [], keys = Object.keys(strokes);
    for (let i = 0; i < keys.length; i++) {
      const ss = strokes[keys[i]].map(d => {
        path.setAttribute('d', d); const L = path.getTotalLength();
        return Array.from({ length: P }, (_, j) => { const q = path.getPointAtLength(L * j / (P - 1)); return [q.x, q.y]; });
      });
      out.push({ c: keys[i], n: norm(ss), r: raw(ss) });
      if (i % 200 === 199) await new Promise(r => setTimeout(r));
    }
    return templates = out;
  })();
}

// Distance between two strokes; drawing one backwards costs a little extra.
const sd = (a, b) => {
  let f = 0, r = 0;
  for (let i = 0; i < P; i++) {
    f += Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]);
    r += Math.hypot(a[P - 1 - i][0] - b[i][0], a[P - 1 - i][1] - b[i][1]);
  }
  return Math.min(f, r + 0.6) / P;
};
// Best of: strokes in the drawn order, or each drawn stroke paired with its closest unused one.
const pairCost = (u, t, k) => {
  let ord = 0; for (let i = 0; i < k; i++) ord += sd(u[i], t[i]);
  const used = new Uint8Array(t.length); let free = 0;
  for (let i = 0; i < k; i++) {
    let best = Infinity, bj = -1;
    for (let j = 0; j < t.length; j++) if (!used[j]) { const d = sd(u[i], t[j]); if (d < best) { best = d; bj = j; } }
    used[bj] = 1; free += best;
  }
  return Math.min(ord, free * 1.12);
};
function score(user, t) {
  const n = user.n.length, m = t.n.length;
  // Whole-shape match: both scaled to their own box, so size and position don't matter.
  let whole = Infinity;
  if (Math.abs(n - m) <= Math.max(2, Math.round(m * 0.25))) {
    const k = Math.min(n, m);
    whole = (pairCost(user.n, t.n, k) + Math.abs(n - m) * 0.3) / Math.max(n, m);
  }
  // Still drawing: compare the first strokes in place, in the shared 109×109 box.
  let part = Infinity;
  if (m > n) part = (pairCost(user.r, t.r, n) + (m - n) * 0.012) / n + 0.03;
  return Math.min(whole, part);
}
/** Strokes: arrays of [x, y] in the 109×109 box. Returns the best matching kanji, best first. */
export function recognize(strokes, count = 10) {
  if (!templates || !strokes.length) return [];
  const ss = strokes.map(s => sample(s.length > 1 ? s : [s[0], [s[0][0] + 0.5, s[0][1] + 0.5]]));
  const user = { n: norm(ss), r: raw(ss) };
  return templates.map(t => [t.c, score(user, t)]).filter(x => x[1] < Infinity).sort((a, b) => a[1] - b[1]).slice(0, count).map(x => x[0]);
}

/* ---------- Pad ---------- */
export function setupPad({ button, link }) {
  const pad = document.createElement('div');
  pad.className = 'pad'; pad.id = 'pad'; pad.hidden = true;
  pad.setAttribute('role', 'dialog'); pad.setAttribute('aria-label', 'Search by drawing');
  pad.innerHTML = `<div class="pad-in"><div class="pad-box"></div>
    <div class="pad-side"><p class="muted small" id="pad-tip">Draw a kanji in the box. Stroke order and count help but don't have to be exact.</p>
      <div class="pad-res" id="pad-res" aria-live="polite"></div>
      <p class="row"><button class="btn" id="pad-undo">Undo</button><button class="btn" id="pad-clear">Clear</button><button class="btn" id="pad-close">Close</button></p></div></div>`;
  document.querySelector('header.top').after(pad);
  const svg = makeBox('Drawing pad'); svg.classList.add('pad-svg');
  pad.querySelector('.pad-box').append(svg);
  const res = pad.querySelector('#pad-res'), tip = pad.querySelector('#pad-tip');
  let strokes = [], cur = null, line = null;

  const redraw = () => {
    svg.querySelectorAll('polyline').forEach(e => e.remove());
    for (const s of strokes) { const l = document.createElementNS(NS, 'polyline'); l.setAttribute('points', s.map(p => p.join(',')).join(' ')); svg.append(l); }
  };
  const show = () => {
    if (!strokes.length) { res.innerHTML = ''; return; }
    if (!templates) { res.innerHTML = '<span class="muted small">Getting ready…</span>'; prepare().then(show); return; }
    const hits = recognize(strokes, 10);
    res.innerHTML = hits.length
      ? hits.map(c => `<a class="tile" lang="ja" href="${link(c)}" title="Open ${esc(c)}">${esc(c)}</a>`).join('')
      : '<span class="muted small">No match yet. Keep drawing.</span>';
  };
  const at = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [+p.x.toFixed(1), +p.y.toFixed(1)]; };
  svg.addEventListener('pointerdown', e => {
    if (e.button) return;
    e.preventDefault(); svg.setPointerCapture(e.pointerId);
    cur = [at(e)]; line = document.createElementNS(NS, 'polyline'); svg.append(line);
    line.setAttribute('points', cur[0].join(','));
  });
  svg.addEventListener('pointermove', e => {
    if (!cur) return;
    const p = at(e), q = cur.at(-1);
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.8) return;
    cur.push(p); line.setAttribute('points', cur.map(p => p.join(',')).join(' '));
  });
  const end = () => { if (!cur) return; strokes.push(cur); cur = null; line = null; show(); };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', () => { cur = null; redraw(); });

  pad.querySelector('#pad-undo').onclick = () => { strokes.pop(); redraw(); show(); };
  const clear = () => { strokes = []; redraw(); show(); };
  pad.querySelector('#pad-clear').onclick = clear;
  const close = () => { pad.hidden = true; button.setAttribute('aria-expanded', 'false'); };
  const open = () => { pad.hidden = false; button.setAttribute('aria-expanded', 'true'); prepare(); tip.focus?.(); };
  pad.querySelector('#pad-close').onclick = () => { close(); button.focus(); };
  res.addEventListener('click', e => { if (e.target.closest('a')) { close(); clear(); } });
  pad.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); button.focus(); } });
  button.onclick = () => pad.hidden ? open() : close();
  // A different level means different stroke data.
  return { reset: () => { templates = null; building = null; clear(); } };
}
