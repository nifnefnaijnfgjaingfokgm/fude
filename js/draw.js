// Stroke diagrams, stroke animation and stroke checking. KanjiVG uses a 109 x 109 grid.
const NS = 'http://www.w3.org/2000/svg', SIZE = 109, N = 24;
const el = (tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

export function makeBox(label) {
  const svg = el('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'stroke-box', role: 'img', 'aria-label': label });
  svg.append(el('path', { class: 'guide', d: `M54.5 0V${SIZE}M0 54.5H${SIZE}` }));
  return svg;
}
export function drawStatic(svg, strokes, numbers = false) {
  svg.querySelectorAll('path.s,text').forEach(e => e.remove());
  strokes.forEach((d, i) => {
    const p = el('path', { class: 's', d }); svg.append(p);
    if (numbers) { const s = p.getPointAtLength(0), t = el('text', { x: Math.max(1, s.x - 6), y: Math.max(6, s.y - 1) }); t.textContent = i + 1; svg.append(t); }
  });
}
let run = 0;
export async function animate(svg, strokes) {
  const me = ++run;
  svg.querySelectorAll('path.s,text').forEach(e => e.remove());
  strokes.forEach(d => svg.append(el('path', { class: 's ghost', d })));
  // With reduced motion, strokes appear one at a time instead of being drawn.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const d of strokes) {
    if (me !== run || !svg.isConnected) return;
    const p = el('path', { class: 's', d }); svg.append(p);
    if (still) { await new Promise(r => setTimeout(r, 550)); continue; }
    const len = p.getTotalLength();
    p.style.strokeDasharray = len; p.style.strokeDashoffset = len;
    const dur = 180 + len * 7, a = p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: dur, easing: 'ease-in-out', fill: 'forwards' });
    // Timer rather than a.finished, so a background tab cannot stall the sequence.
    await new Promise(r => setTimeout(r, dur + 90));
    a.cancel(); p.style.strokeDasharray = 'none'; p.style.strokeDashoffset = 0;
  }
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function resample(pts, n = N) {
  let total = 0; for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1], pts[i]);
  if (!total) return Array.from({ length: n }, () => [...pts[0]]);
  const step = total / (n - 1), out = [[...pts[0]]]; let acc = 0, prev = pts[0];
  for (let i = 1; i < pts.length;) {
    const d = dist(prev, pts[i]);
    if (d > 0 && acc + d >= step) { const t = (step - acc) / d; prev = [prev[0] + t * (pts[i][0] - prev[0]), prev[1] + t * (pts[i][1] - prev[1])]; out.push(prev); acc = 0; }
    else { acc += d; prev = pts[i++]; }
  }
  while (out.length < n) out.push([...pts.at(-1)]);
  return out.slice(0, n);
}
function samplePath(d) {
  const p = el('path', { d }), len = p.getTotalLength();
  return { len, pts: Array.from({ length: N }, (_, i) => { const q = p.getPointAtLength(len * i / (N - 1)); return [q.x, q.y]; }) };
}
const mean = (a, b) => a.reduce((s, p, i) => s + dist(p, b[i]), 0) / a.length;
const centred = pts => { const x = pts.reduce((s, p) => s + p[0], 0) / pts.length, y = pts.reduce((s, p) => s + p[1], 0) / pts.length; return pts.map(p => [p[0] - x, p[1] - y]); };

/** Compare a drawn stroke with the expected one. Returns '' if fine, or the reason it is not. */
export function checkStroke(userPts, d) {
  const { len, pts } = samplePath(d), u = resample(userPts);
  // Length over every third point, so a shaky hand does not read as a longer stroke.
  const coarse = u.filter((_, i) => i % 3 === 0 || i === N - 1);
  let ulen = 0; for (let i = 1; i < coarse.length; i++) ulen += dist(coarse[i - 1], coarse[i]);
  const pos = mean(u, pts), shape = mean(centred(u), centred(pts)), back = mean(centred([...u].reverse()), centred(pts));
  if (dist(pts[0], pts.at(-1)) > len * 0.3 && back < shape * 0.6 && mean([...u].reverse(), pts) < 20) return 'Right place, wrong direction.';
  if (ulen < len * 0.45 - 3) return 'Too short.';
  if (ulen > len * 1.8 + 10) return 'Too long.';
  if (pos > 20) return 'Wrong place. This may be out of order.';
  if (shape > 6.5 + len * 0.09) return 'The shape is off.';
  return '';
}

/** Interactive practice. opts: {guide, snap (default on), onMessage(text, ok), onDone({mistakes, hints})}
 *  Returns controls: restart(keepCounts), hint, undo (clear last stroke), setGuide(on), setSnap(on). */
export function practice(svg, strokes, opts) {
  let at = 0, mistakes = 0, hints = 0, missed = 0, pts = null, live = null, done = [];
  const clear = () => svg.querySelectorAll('path.s,text').forEach(e => e.remove());
  const ghosts = () => { svg.querySelectorAll('.ghost').forEach(e => e.remove()); if (opts.guide) svg.prepend(...strokes.map(d => el('path', { class: 's ghost', d }))); svg.prepend(svg.querySelector('path.guide')); };
  const start = (keep = false) => {
    clear(); at = missed = 0; done = []; pts = live = null; if (!keep) mistakes = hints = 0;
    ghosts();
    opts.onMessage(`Stroke 1 of ${strokes.length}`, null);
  };
  const point = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * SIZE, (e.clientY - r.top) / r.height * SIZE]; };
  const hint = () => {
    if (at >= strokes.length) return;
    hints++; svg.querySelectorAll('.hint').forEach(e => e.remove());
    const h = el('path', { class: 's hint', d: strokes[at] }); svg.append(h);
    const s = h.getPointAtLength(0), t = el('text', { x: s.x - 5, y: Math.max(6, s.y - 2), class: 'hint' }); t.textContent = '●'; svg.append(t);
  };
  const finishStroke = () => {
    if (!pts) return;
    const got = pts; pts = null; live?.remove(); live = null;
    const why = got.length < 2 ? 'Too short.' : checkStroke(got, strokes[at]);
    if (why) { mistakes++; if (++missed >= 2 && opts.autoHint !== false) hint(); return opts.onMessage(why, false); }
    svg.querySelectorAll('.hint').forEach(e => e.remove());
    // Snap correct: the stroke is redrawn in its proper shape. Off: your own stroke stays.
    const p = opts.snap === false ? el('path', { class: 's good mine', d: 'M' + got.map(q => q.map(n => n.toFixed(1)).join(' ')).join('L') }) : el('path', { class: 's good', d: strokes[at] });
    svg.append(p); done.push(p); at++; missed = 0;
    if (at === strokes.length) { opts.onMessage(mistakes || hints ? `Done, with ${mistakes} retr${mistakes === 1 ? 'y' : 'ies'}.` : 'Perfect!', true); opts.onDone?.({ mistakes, hints }); }
    else opts.onMessage(`Good. Stroke ${at + 1} of ${strokes.length}`, true);
  };
  svg.onpointerdown = e => {
    if (at >= strokes.length || pts) return;
    e.preventDefault(); try { svg.setPointerCapture(e.pointerId); } catch {}
    pts = [point(e)]; live = el('path', { class: 's user' }); svg.append(live);
  };
  svg.onpointermove = e => {
    if (!pts) return;
    for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) pts.push(point(c));
    live.setAttribute('d', 'M' + pts.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L'));
  };
  svg.onpointerup = svg.onpointercancel = finishStroke;
  const undo = () => {
    if (!done.length || at >= strokes.length) return false;
    done.pop().remove(); at--; missed = 0; svg.querySelectorAll('.hint').forEach(e => e.remove());
    opts.onMessage(`Stroke ${at + 1} of ${strokes.length}`, null); return true;
  };
  start();
  return { restart: start, hint, undo, setGuide: on => { opts.guide = on; ghosts(); }, setSnap: on => { opts.snap = on; } };
}
