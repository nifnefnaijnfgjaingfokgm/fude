// Matching mode: bouncing cards you drag onto their partner, or a still two-column board.
import * as S from './store.js?v=20261129170233';
import { poolSelect, poolFor, focusFirst, clock, games, countField, readCount } from './games.js?v=20261129170233';
const { esc, shuffle } = S;
const toH = s => wanakana.toHiragana(s, { passRomaji: true });
const clean = r => toH(r.replace(/^-|-$/g, ''));

/** Pick n pairs so that every reading on the board fits exactly one item. */
export function makePairs(pool, det, kind, n) {
  const out = [];
  for (const k of focusFirst(pool)) {
    let item;
    if (kind === 'word') {
      const ws = S.gameWords(k.c, det); if (!ws.length) continue;
      const w = ws[Math.random() * Math.min(5, ws.length) | 0];
      item = { show: w.w, read: w.r, all: [toH(w.r)], k, note: w.g[0] };
    } else {
      const rs = k.on.length ? k.on : k.kun; if (!rs.length) continue;
      const full = k.on.length ? S.kana(rs[0]) : rs[0].replace(/^-|-$/g, '').replace('.', '・');
      // Every reading of the kanji counts, with and without its okurigana.
      const all = [...k.on, ...k.kun].flatMap(r => [clean(r).replace('.', ''), clean(r).split('.')[0]]);
      item = { show: k.c, read: full, all: [...new Set(all)], key: clean(rs[0]).replace('.', ''), k, note: k.m.slice(0, 3).join(', ') };
    }
    item.key ??= item.all[0];
    if (out.some(o => o.show === item.show || o.all.includes(item.key) || item.all.includes(o.key))) continue;
    out.push(item);
    if (out.length === n) break;
  }
  return out;
}

const SPEEDS = { slow: 45, medium: 85, fast: 140 }; // pixels per second

/** Cards drift and bounce inside the arena. Drag one onto its partner, or tap one then the other. */
export function bounceBoard(arena, tiles, speed, onDrop) {
  const W = () => arena.clientWidth, H = () => arena.clientHeight, bodies = [];
  for (const el of tiles) {
    const w = el.offsetWidth, h = el.offsetHeight, a = Math.random() * Math.PI * 2;
    let x, y, tries = 0;
    do { x = Math.random() * Math.max(1, W() - w); y = Math.random() * Math.max(1, H() - h); }
    while (tries++ < 200 && bodies.some(b => x < b.x + b.w + 6 && b.x < x + w + 6 && y < b.y + b.h + 6 && b.y < y + h + 6));
    bodies.push({ el, x, y, w, h, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, held: false, gone: false });
  }
  const place = b => b.el.style.transform = `translate(${b.x}px,${b.y}px)`;
  bodies.forEach(place);
  let last = performance.now(), live = true;
  const step = now => {
    if (!live || !arena.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const free = bodies.filter(b => !b.held && !b.gone);
    for (const b of free) {
      // Thrown cards slow back down to the normal speed; stalled ones get going again.
      const v = Math.hypot(b.vx, b.vy);
      if (v > speed * 1.05) { const k = Math.max(speed / v, 1 - dt * 1.5); b.vx *= k; b.vy *= k; }
      else if (v < speed * 0.5) { const a = v ? Math.atan2(b.vy, b.vx) : Math.random() * 7; b.vx = Math.cos(a) * speed; b.vy = Math.sin(a) * speed; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < 0) { b.x = 0; b.vx = Math.abs(b.vx); } else if (b.x > W() - b.w) { b.x = Math.max(0, W() - b.w); b.vx = -Math.abs(b.vx); }
      if (b.y < 0) { b.y = 0; b.vy = Math.abs(b.vy); } else if (b.y > H() - b.h) { b.y = Math.max(0, H() - b.h); b.vy = -Math.abs(b.vy); }
    }
    for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) {
      const a = free[i], b = free[j], ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) { const s = a.x < b.x ? -1 : 1; a.x += s * ox / 2; b.x -= s * ox / 2; if ((a.vx - b.vx) * s < 0) [a.vx, b.vx] = [b.vx, a.vx]; }
      else { const s = a.y < b.y ? -1 : 1; a.y += s * oy / 2; b.y -= s * oy / 2; if ((a.vy - b.vy) * s < 0) [a.vy, b.vy] = [b.vy, a.vy]; }
    }
    free.forEach(place);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);

  const body = el => bodies.find(b => b.el === el);
  const under = held => { // the opposite-side card overlapping the held one the most
    let best = null, area = 0;
    for (const b of bodies) {
      if (b === held || b.gone || b.el.dataset.side === held.el.dataset.side) continue;
      const ox = Math.min(held.x + held.w, b.x + b.w) - Math.max(held.x, b.x), oy = Math.min(held.y + held.h, b.y + b.h) - Math.max(held.y, b.y);
      if (ox > 0 && oy > 0 && ox * oy > area) { area = ox * oy; best = b; }
    }
    return best;
  };
  arena.addEventListener('pointerdown', e => {
    const el = e.target.closest('.bt'), b = el && body(el); if (!b || b.gone || e.button > 0) return;
    e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} el.focus({ preventScroll: true });
    const r = arena.getBoundingClientRect(), dx = e.clientX - r.left - b.x, dy = e.clientY - r.top - b.y, sx = e.clientX, sy = e.clientY;
    let moved = false, target = null; const trail = [[e.clientX, e.clientY, performance.now()]];
    b.held = true; el.classList.add('held');
    const move = ev => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      moved = true; const rr = arena.getBoundingClientRect();
      b.x = Math.min(Math.max(ev.clientX - rr.left - dx, 0), W() - b.w); b.y = Math.min(Math.max(ev.clientY - rr.top - dy, 0), H() - b.h); place(b);
      trail.push([ev.clientX, ev.clientY, performance.now()]); if (trail.length > 5) trail.shift();
      const t = under(b); if (t !== target) { target?.el.classList.remove('target'); target = t; t?.el.classList.add('target'); }
    };
    const up = () => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      b.held = false; el.classList.remove('held'); target?.el.classList.remove('target');
      // Let go mid-swipe and the card flies off in that direction.
      const p = trail[0], q = trail.at(-1), t = Math.max(16, q[2] - p[2]) / 1000;
      b.vx = Math.max(-900, Math.min(900, (q[0] - p[0]) / t)); b.vy = Math.max(-900, Math.min(900, (q[1] - p[1]) / t));
      if (!moved) onDrop(el, null); else if (target) onDrop(el, target.el);
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
  // Keyboard: Enter or Space picks a card, the same as a tap.
  arena.addEventListener('keydown', e => { const el = e.target.closest('.bt'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onDrop(el, null); } });
  arena.addEventListener('click', e => { if (e.detail === 0 && e.target.closest('.bt')) e.preventDefault(); });
  return {
    remove: el => { body(el).gone = true; },
    bump: el => { const b = body(el), a = Math.random() * 7; b.vx = Math.cos(a) * speed * 4; b.vy = Math.sin(a) * speed * 4; },
    stop: () => { live = false; },
  };
}

export async function match({ app, link }) {
  const det = await S.load('details'), last = S.state.settings.matchStyle || 'medium';
  const opt = (v, t) => `<option value="${v}" ${v === last ? 'selected' : ''}>${t}</option>`;
  app.innerHTML = `<div class="stage card" style="text-align:left"><h1>Matching</h1><p class="muted">Pair each kanji with its reading.</p>
    <div class="field"><label for="gk">Match</label><select id="gk"><option value="kanji">Single kanji</option><option value="word">Words</option></select></div>
    ${poolSelect(8)}
    ${countField('Pairs', S.countDefault('match'), 50)}
    <div class="field"><label for="gs">Cards</label><select id="gs">${opt('slow', 'Bouncing, slow')}${opt('medium', 'Bouncing')}${opt('fast', 'Bouncing, fast')}${opt('still', 'Still, in two columns')}</select></div>
    <p><button class="btn main" id="go">Start</button></p></div>`;
  app.querySelector('#go').onclick = () => {
    const v = id => app.querySelector(id).value, kind = v('#gk'), pool = poolFor(v('#gp')), n = readCount(app, S.countDefault('match'), 50), style = v('#gs');
    S.state.settings.matchStyle = style; S.save();
    let lastPairs = null;
    const round = again => {
      const pairs = again && lastPairs ? lastPairs : lastPairs = makePairs(pool, det, kind, n), missed = new Set();
      let pick = null, solved = 0, errors = 0, board = null;
      const card = (i, side, cls) => `<button class="${cls} ${side === 'l' ? 'k' : 'r'}" lang="ja" data-side="${side}" data-i="${i}" aria-pressed="false"
        aria-label="${esc(side === 'l' ? pairs[i].show : 'reading ' + pairs[i].read)}">${esc(side === 'l' ? pairs[i].show : pairs[i].read)}</button>`;
      const body = style === 'still'
        ? `<div class="match-board">${['l', 'r'].map(s => `<div class="match-col" role="group" aria-label="${s === 'l' ? 'Kanji' : 'Readings'}">${shuffle(pairs.map((_, i) => i)).map(i => card(i, s, 'btn match')).join('')}</div>`).join('')}</div>`
        : `<div class="arena" id="arena" style="height:max(min(68vh, 34rem), ${Math.min(88, n * 1.8)}vh)">${shuffle([...pairs.map((_, i) => [i, 'l']), ...pairs.map((_, i) => [i, 'r'])]).map(([i, s]) => card(i, s, 'bt')).join('')}</div>`;
      app.innerHTML = `<div class="stage card ${style === 'still' ? '' : 'wide'}"><p class="row" style="justify-content:space-between"><span class="muted" id="count">0 of ${pairs.length} matched</span><span class="muted" id="time">0:00</span></p>
        ${body}<p class="msg" id="msg" aria-live="polite">${style === 'still' ? 'Pick a kanji, then its reading.' : 'Drag a kanji onto its reading (blue), or the other way round. Tapping one and then the other also works.'}</p></div>`;
      const began = Date.now(), time = app.querySelector('#time'), msg = app.querySelector('#msg');
      const tick = setInterval(() => time.isConnected ? time.textContent = clock(Date.now() - began) : clearInterval(tick), 1000);
      const unpick = () => { pick?.setAttribute('aria-pressed', 'false'); pick = null; };
      // a = the card tapped or dragged; b = the card it was dropped on (null for a tap).
      const attempt = (a, b) => {
        if (a.disabled || b?.disabled) return;
        if (!b) {
          if (a === pick) return unpick();
          if (!pick || pick.dataset.side === a.dataset.side) { unpick(); pick = a; a.setAttribute('aria-pressed', 'true'); return; }
          b = pick;
        }
        unpick();
        if (a.dataset.side === b.dataset.side) return;
        const kan = pairs[(a.dataset.side === 'l' ? a : b).dataset.i];
        if (a.dataset.i === b.dataset.i) {
          for (const x of [a, b]) { x.disabled = true; x.classList.add('right'); board?.remove(x); }
          if (board) setTimeout(() => { a.classList.add('gone'); b.classList.add('gone'); }, 450);
          S.record(kan.k.c, 'match', !missed.has(kan.k.c));
          solved++; S.tell(msg, `${kan.show} ${kan.read}: ${kan.note}`, true);
          app.querySelector('#count').textContent = `${solved} of ${pairs.length} matched`;
          if (solved === pairs.length) { clearInterval(tick); setTimeout(() => msg.isConnected && done(), 900); }
        } else {
          errors++; missed.add(kan.k.c); S.tell(msg, 'Not a match.', false);
          for (const x of [a, b]) { x.classList.add('wrong'); setTimeout(() => x.classList.remove('wrong'), 600); }
          board?.bump(a);
        }
      };
      if (style === 'still') app.querySelector('.match-board').onclick = e => { const t = e.target.closest('.match'); if (t) attempt(t, null); };
      else board = bounceBoard(app.querySelector('#arena'), [...app.querySelectorAll('.bt')], SPEEDS[style], attempt);
      const done = () => {
        board?.stop();
        const ms = Date.now() - began - 900, key = `match-${kind}-${n}-${style}`, best = games()[key], record = pairs.length === n && (!best || ms < best);
        if (record) { games()[key] = ms; S.save(); }
        app.innerHTML = `<div class="stage card"><h1>All matched in ${clock(ms)}</h1><p>${errors} miss${errors === 1 ? '' : 'es'} · ${record ? 'New best time' : best ? `Best: ${clock(best)}` : ''}</p>
          ${missed.size ? `<p>Worth another look:</p><div class="tiles">${[...missed].map(c => `<a class="tile" lang="ja" href="${link(c)}">${esc(c)}</a>`).join('')}</div>` : ''}
          <p class="row" style="justify-content:center"><button class="btn" id="redo">Same pairs again</button><button class="btn main" id="more">New game</button> <a class="btn" href="#/games">Other games</a></p></div>`;
        app.querySelector('#more').onclick = () => round(); app.querySelector('#redo').onclick = () => round(true);
      };
    };
    round();
  };
}
