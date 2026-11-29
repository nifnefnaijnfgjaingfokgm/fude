// Word search and memory: two more games built on the same kanji and words.
import * as S from './store.js?v=20261129170233';
import { poolSelect, poolFor, focusFirst, clock, games, countField, readCount, restore } from './games.js?v=20261129170233';
import { makePairs } from './match.js?v=20261129170233';
const { esc, shuffle } = S;
const toH = s => wanakana.toHiragana(s, { passRomaji: true });
const pickOne = a => a[Math.random() * a.length | 0];

/* ---------- Word search ---------- */
const DIRS = {
  straight: [[0, 1], [1, 0]],
  diag: [[0, 1], [1, 0], [1, 1], [-1, 1]],
  all: [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]],
};

/** Candidate words. script 'kanji': the grid holds the written word; 'kana': it holds the reading. */
export function searchWords(pool, det, script) {
  const seen = new Set(), out = [];
  for (const k of focusFirst(pool)) for (const w of S.gameWords(k.c, det, k.c === pool.focus ? 12 : 3).slice(0, k.c === pool.focus ? 12 : 6)) {
    const r = toH(w.r), s = script === 'kanji' ? w.w : r, ch = [...s];
    const ok = script === 'kanji'
      ? /^[㐀-鿿々]+$/.test(w.w) && ch.length >= 2 && ch.length <= 4
      : /[㐀-鿿]/.test(w.w) && /^[ぁ-ゖー]+$/.test(r) && ch.length >= 3 && ch.length <= 7;
    if (!ok || seen.has(s) || s === [...ch].reverse().join('')) continue;
    seen.add(s); out.push({ w: w.w, r, g: w.g[0], c: k.c, s, ch });
  }
  out.focus = pool.focus; return out;
}

/** Hide up to n words in a size×size grid. Empty squares are null. */
export function buildSearch(words, n, size, dirs) {
  let best = null;
  for (let attempt = 0; attempt < 25; attempt++) {
    const g = Array(size * size).fill(null), placed = [];
    const has = w => words.focus && w.w.includes(words.focus);
    for (const w of shuffle(words).sort((a, b) => has(b) - has(a))) {
      if (placed.length === n) break;
      const len = w.ch.length;
      // Skip words that sit inside another one (経済 and 経済学), so every find is unambiguous.
      if (len > size || placed.some(p => p.s.includes(w.s) || w.s.includes(p.s))) continue;
      for (let t = 0; t < 150; t++) {
        const [dr, dc] = pickOne(dirs), r = Math.random() * size | 0, c = Math.random() * size | 0;
        const er = r + dr * (len - 1), ec = c + dc * (len - 1);
        if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
        const cells = w.ch.map((_, i) => (r + dr * i) * size + c + dc * i);
        if (!cells.every((x, i) => g[x] === null || g[x] === w.ch[i])) continue;
        cells.forEach((x, i) => g[x] = w.ch[i]);
        placed.push({ ...w, cells });
        break;
      }
    }
    if (!best || placed.length > best.placed.length) best = { g, placed };
    if (placed.length === n) break;
  }
  return best;
}

export async function wordsearch({ app, link }) {
  const det = await S.load('details');
  app.innerHTML = `<div class="stage card" style="text-align:left"><h1>Word search</h1><p class="muted">Drag a line across the grid to circle each hidden word.</p>
    <div class="field"><label for="gk">Grid holds</label><select id="gk"><option value="kana">Kana: readings spelled out (the list gives kanji)</option><option value="kanji">Kanji: words as written (the list gives readings)</option></select></div>
    ${poolSelect(10)}
    ${countField('Words', S.countDefault('wordsearch'), 40)}
    <div class="field"><label for="gd">Directions</label><select id="gd"><option value="straight">Across and down</option><option value="diag" selected>Also diagonal</option><option value="all">Any direction, even backwards</option></select></div>
    <div class="field"><label for="gl">Word list</label><select id="gl"><option value="clue">Clues only</option><option value="show">Show the words (easier)</option></select></div>
    <p><button class="btn main" id="go">Start</button></p></div>`;
  // Bring back the choices from last time.
  restore(app, S.state.settings.wordsearch);
  app.querySelector('#go').onclick = () => {
    const v = id => app.querySelector(id).value, script = v('#gk'), n = readCount(app, S.countDefault('wordsearch'), 40), dirs = v('#gd'), list = v('#gl');
    S.state.settings.wordsearch = Object.fromEntries(['gk', 'gp', 'gd', 'gl'].map(id => [id, v('#' + id)])); S.save();
    const words = searchWords(poolFor(v('#gp')), det, script), filler = words.flatMap(w => w.ch);
    const size = n > 10 ? Math.min(22, Math.ceil(Math.sqrt(n * (script === 'kanji' ? 6 : 11)))) : script === 'kanji' ? (n <= 6 ? 7 : n <= 8 ? 8 : 9) : (n <= 6 ? 9 : n <= 8 ? 10 : 11);
    if (words.length < n) { app.querySelector('#go').insertAdjacentHTML('afterend', ' <span class="muted">Not enough words in that set. Pick more kanji.</span>'); return; }

    let last = null;
    const round = again => {
      if (!again || !last) { const b = buildSearch(words, n, size, DIRS[dirs]); last = { ...b, grid: b.g.map(x => x ?? pickOne(filler)) }; }
      const { g, placed, grid } = last;
      const found = new Set();
      let hints = 0, hinted = -1, shown = 0, anchor = null, cursor = 0, drag = null, finished = false;
      const helped = new Set(), revealed = new Set(), noun = script === 'kanji' ? 'kanji' : 'reading';
      const item = (p, i) => found.has(i)
        ? `<li class="done"><a lang="ja" href="${link(p.c)}">${esc(p.w)}</a> <span lang="ja">${esc(p.r)}</span> <span class="muted small">${esc(p.g)}</span></li>`
        : list === 'show'
          ? `<li><b lang="ja">${esc(p.s)}</b> <span class="muted small">${esc(script === 'kana' ? p.w + ' · ' : '')}${esc(p.g)}</span></li>`
          : revealed.has(i)
            ? `<li><span lang="ja">${esc(script === 'kanji' ? p.r : p.w)}</span> <b class="rv" lang="ja">${esc(script === 'kanji' ? p.w : p.r)}</b> <span class="muted small">${esc(p.g)}</span></li>`
            : `<li><span lang="ja">${esc(script === 'kanji' ? p.r : p.w)}</span> <span class="muted small">${esc(p.g)}</span>
                <button class="rv-btn" data-i="${i}" aria-label="Show the ${noun} for ${esc(script === 'kanji' ? p.r : p.w)}">${noun}?</button></li>`;
      app.innerHTML = `<h1>Word search</h1><div class="ws">
        <div><div class="wsgrid" id="grid" style="--n:${size}" tabindex="0" role="application"
          aria-label="Word search, ${size} by ${size}. Drag across a word. With the keyboard, move with the arrow keys and press Enter on the first and last letter.">
          ${grid.map((x, i) => `<span lang="ja" data-i="${i}">${esc(x)}</span>`).join('')}
          <svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><g id="lines"></g><line id="sel" visibility="hidden"/></svg></div>
          <p class="msg" id="msg" aria-live="polite">${script === 'kanji' ? 'Find each word written in kanji.' : 'Find each reading spelled out in kana.'}</p></div>
        <div class="card"><p class="row" style="justify-content:space-between"><span class="muted" id="count">0 of ${placed.length} found</span><span class="muted" id="time">0:00</span></p>
          <ol class="wslist" id="list">${placed.map(item).join('')}</ol>
          <p class="row"><button class="btn" id="hint">Hint</button>${list === 'show' ? '' : `<button class="btn" id="reveal">Show a ${noun}</button>`}<button class="btn" id="new">New puzzle</button></p></div></div>`;
      const gridEl = app.querySelector('#grid'), cells = [...gridEl.querySelectorAll('span')], sel = app.querySelector('#sel'), msg = app.querySelector('#msg');
      const began = Date.now(), time = app.querySelector('#time');
      const tick = setInterval(() => time.isConnected ? time.textContent = clock(Date.now() - began) : clearInterval(tick), 1000);
      const say = (text, cls = '') => S.tell(msg, text, cls === 'ok' ? true : cls === 'no' ? false : null);
      const ctr = i => [i % size + .5, (i / size | 0) + .5];
      const setLine = (el, a, b) => { const [x1, y1] = ctr(a), [x2, y2] = ctr(b); Object.entries({ x1, y1, x2, y2 }).forEach(([k, val]) => el.setAttribute(k, val)); };
      const showSel = cs => { setLine(sel, cs[0], cs.at(-1)); sel.setAttribute('visibility', 'visible'); };
      const hideSel = () => sel.setAttribute('visibility', 'hidden');
      const setAnchor = a => { cells[anchor]?.classList.remove('anchor'); anchor = a; cells[a]?.classList.add('anchor'); };

      // Snap the line from a to b onto the nearest of the 8 directions.
      const snap = (a, b) => {
        const r0 = a / size | 0, c0 = a % size, dr = (b / size | 0) - r0, dc = b % size - c0;
        if (!dr && !dc) return [a];
        const k = Math.round(Math.atan2(dr, dc) / (Math.PI / 4)), ur = Math.round(Math.sin(k * Math.PI / 4)), uc = Math.round(Math.cos(k * Math.PI / 4));
        const out = [];
        for (let i = 0; i <= Math.max(Math.abs(dr), Math.abs(dc)); i++) {
          const r = r0 + ur * i, c = c0 + uc * i;
          if (r < 0 || r >= size || c < 0 || c >= size) break;
          out.push(r * size + c);
        }
        return out;
      };
      const check = cs => {
        hideSel();
        if (cs.length < 2 || finished) return;
        const str = cs.map(i => grid[i]).join(''), rev = cs.map(i => grid[i]).reverse().join('');
        const hit = placed.findIndex((p, i) => !found.has(i) && (p.s === str || p.s === rev));
        if (hit < 0) return say(placed.some(p => p.s === str || p.s === rev) ? 'Already found.' : `No word there: ${str}`, 'no');
        const p = placed[hit];
        found.add(hit); S.record(p.c, 'wordsearch', !helped.has(hit));
        if (hit === hinted) { clearHint(); hinted = -1; }
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('class', 'l' + found.size % 6); setLine(line, cs[0], cs.at(-1));
        app.querySelector('#lines').append(line);
        app.querySelector('#list').children[hit].outerHTML = item(p, hit);
        app.querySelector('#count').textContent = `${found.size} of ${placed.length} found`;
        say(`${p.w}（${p.r}）: ${p.g}`, 'ok');
        if (found.size === placed.length) { finished = true; clearInterval(tick); setTimeout(() => msg.isConnected && done(), 1100); }
      };
      const tap = c => {
        if (anchor === null) { setAnchor(c); showSel([c]); }
        else if (anchor === c) { setAnchor(null); hideSel(); }
        else { const cs = snap(anchor, c); setAnchor(null); check(cs); }
      };

      const cellAt = e => {
        const r = gridEl.getBoundingClientRect(), clamp = x => Math.min(size - 1, Math.max(0, Math.floor(x)));
        return clamp((e.clientY - r.top) / r.height * size) * size + clamp((e.clientX - r.left) / r.width * size);
      };
      gridEl.addEventListener('pointerdown', e => {
        if (e.button) return;
        e.preventDefault(); gridEl.classList.remove('kbd'); gridEl.focus({ preventScroll: true });
        gridEl.setPointerCapture(e.pointerId);
        const c = cellAt(e); drag = { from: c, cs: [c], moved: false };
        if (anchor === null) showSel([c]);
      });
      gridEl.addEventListener('pointermove', e => {
        if (!drag) return;
        const c = cellAt(e);
        if (c !== drag.from) drag.moved = true;
        if (drag.moved) { drag.cs = snap(drag.from, c); showSel(drag.cs); }
      });
      gridEl.addEventListener('pointerup', () => {
        if (!drag) return;
        const d = drag; drag = null;
        if (!d.moved) return tap(d.from);
        setAnchor(null);
        check(d.cs);
      });
      gridEl.addEventListener('pointercancel', () => { drag = null; hideSel(); });
      gridEl.addEventListener('keydown', e => {
        const mv = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
        if (!mv && e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault(); gridEl.classList.add('kbd');
        if (mv) {
          const r = Math.min(size - 1, Math.max(0, (cursor / size | 0) + mv[0])), c = Math.min(size - 1, Math.max(0, cursor % size + mv[1]));
          cells[cursor].classList.remove('cur'); cursor = r * size + c; cells[cursor].classList.add('cur');
          if (anchor !== null) showSel(snap(anchor, cursor));
        } else tap(cursor);
      });
      gridEl.addEventListener('focus', () => cells[cursor].classList.add('cur'));

      // Each press lights up one more square of the same word, until it is found.
      const clearHint = () => cells.forEach(c => c.classList.remove('hint'));
      // Show what the grid spells for one word: its reading (kana grid) or its kanji (kanji grid).
      const reveal = i => {
        if (i < 0 || found.has(i) || revealed.has(i)) return;
        revealed.add(i); helped.add(i); hints++;
        app.querySelector('#list').children[i].outerHTML = item(placed[i], i);
        const p = placed[i];
        say(`${script === 'kanji' ? p.r : p.w} is written ${script === 'kanji' ? p.w : p.r} in the grid.`);
        if (placed.every((q, j) => found.has(j) || revealed.has(j))) app.querySelector('#reveal')?.setAttribute('disabled', '');
      };
      app.querySelector('#list').onclick = e => { const b = e.target.closest('.rv-btn'); if (b) reveal(+b.dataset.i); };
      if (app.querySelector('#reveal')) app.querySelector('#reveal').onclick = () =>
        reveal(hinted >= 0 && !found.has(hinted) && !revealed.has(hinted) ? hinted : placed.findIndex((q, j) => !found.has(j) && !revealed.has(j)));
      app.querySelector('#hint').onclick = () => {
        if (hinted < 0 || found.has(hinted)) {
          const left = placed.map((p, i) => i).filter(i => !found.has(i));
          if (!left.length) return;
          hinted = pickOne(left); shown = 0; helped.add(hinted);
        }
        const p = placed[hinted];
        shown = Math.min(p.cells.length, shown + 1); hints++;
        clearHint(); p.cells.slice(0, shown).forEach(i => cells[i].classList.add('hint'));
        say(`Hint for ${script === 'kanji' ? p.r : p.w}: ${shown === 1 ? 'it starts on the highlighted square.' : shown < p.cells.length ? `the first ${shown} letters are highlighted.` : 'the whole word is highlighted.'}`);
      };
      app.querySelector('#new').onclick = () => { clearInterval(tick); round(); };

      const done = () => {
        const ms = Date.now() - began - 1100, key = `ws-${script}-${n}-${dirs}`, best = games()[key];
        const record = !hints && placed.length === n && (!best || ms < best);
        games().wordsearches = (games().wordsearches || 0) + 1;
        if (record) games()[key] = ms;
        S.save();
        app.innerHTML = `<div class="stage card"><h1>All ${placed.length} words found in ${clock(ms)}</h1>
          <p>${hints ? `${hints} hint${hints === 1 ? '' : 's'} used · ` : ''}${record ? 'New best time' : best ? `Best: ${clock(best)}` : ''}</p>
          <ul class="words" style="text-align:left">${placed.map(p => `<li><a lang="ja" href="${link(p.c)}">${esc(p.w)}</a> <span lang="ja">${esc(p.r)}</span> <span class="muted">${esc(p.g)}</span></li>`).join('')}</ul>
          <p class="row" style="justify-content:center"><button class="btn" id="redo">Redo this puzzle</button><button class="btn main" id="more">New puzzle</button> <a class="btn" href="#/games">Other games</a></p></div>`;
        app.querySelector('#more').onclick = () => round(); app.querySelector('#redo').onclick = () => round(true);
      };
    };
    round();
  };
}

/* ---------- Memory ---------- */
export async function memory({ app, link }) {
  const det = await S.load('details');
  app.innerHTML = `<div class="stage card" style="text-align:left"><h1>Memory</h1><p class="muted">All cards start face down. Turn over two at a time and find each pair.</p>
    <div class="field"><label for="gk">Pairs are</label><select id="gk"><option value="kanji">Kanji and its reading</option><option value="word">Word and its reading</option><option value="meaning">Kanji and its meaning</option></select></div>
    ${poolSelect(8)}
    ${countField('Pairs', S.countDefault('memory'), 50)}
    <div class="field"><label for="gs">Layout</label><select id="gs"><option value="split">Kanji and kana in separate groups</option><option value="mixed">All mixed together (harder)</option></select></div>
    <p><button class="btn main" id="go">Start</button></p></div>`;
  restore(app, S.state.settings.memory);
  app.querySelector('#go').onclick = () => {
    const v = id => app.querySelector(id).value, kind = v('#gk'), pool = poolFor(v('#gp')), n = readCount(app, S.countDefault('memory'), 50), split = v('#gs') === 'split';
    S.state.settings.memory = Object.fromEntries(['gk', 'gp', 'gs'].map(id => [id, v('#' + id)])); S.save();
    let lastPairs = null;
    const round = again => {
      let pairs = again && lastPairs;
      if (!pairs) for (let t = 0; t < 20; t++) {
        pairs = makePairs(pool, det, kind === 'word' ? 'word' : 'kanji', n);
        if (kind !== 'meaning' || new Set(pairs.map(p => p.k.m[0])).size === pairs.length) break;
      }
      lastPairs = pairs;
      const backText = p => kind === 'meaning' ? p.k.m.slice(0, 2).join(', ') : p.read;
      const lefts = pairs.map((p, i) => ({ i, side: 'l', text: p.show })), rights = pairs.map((p, i) => ({ i, side: 'r', text: backText(p) }));
      // Split: kanji in one group, readings (or meanings) in the other. Mixed: one shuffled grid.
      const cards = split ? [...shuffle(lefts), ...shuffle(rights)] : shuffle([...lefts, ...rights]);
      const m = pairs.length, many = c => Math.min(10, Math.ceil(Math.sqrt(c * 1.5)));
      const cols = split ? (m <= 6 ? 3 : m <= 8 ? 4 : m <= 12 ? Math.ceil(m / 2) : many(m)) : m <= 8 ? 4 : m <= 10 ? 5 : m <= 12 ? 6 : many(2 * m);
      const rows = split ? 2 * Math.ceil(m / cols) : Math.ceil(2 * m / cols);
      const btn = (c, j) => `<button class="mc ${c.side === 'l' ? (kind === 'word' ? 'k w' : 'k') : kind === 'meaning' ? 'm' : 'r'}" data-j="${j}" aria-label="Card ${j + 1}, face down">
          <span class="mc-in"><span class="mc-back" aria-hidden="true">${split && c.side === 'r' ? (kind === 'meaning' ? '意' : 'あ') : '魚'}</span><span class="mc-face" ${c.side === 'l' || kind !== 'meaning' ? 'lang="ja"' : ''}>${esc(c.text)}</span></span></button>`;
      const grid = (from, to, label) => `<div class="mem${split ? ' grp' : ''}" role="group" ${label ? `aria-label="${label}"` : ''} style="--cols:${cols};--rows:${rows}">${cards.slice(from, to).map((c, k) => btn(c, from + k)).join('')}</div>`;
      const board = split
        ? `<p class="mem-label">${kind === 'word' ? 'Words' : 'Kanji'}</p>${grid(0, m, kind === 'word' ? 'Words' : 'Kanji')}<p class="mem-label">${kind === 'meaning' ? 'Meanings' : 'Readings'}</p>${grid(m, 2 * m, kind === 'meaning' ? 'Meanings' : 'Readings')}`
        : grid(0, cards.length);
      app.innerHTML = `<div class="stage wide"><h1>Memory</h1>
        <p class="row" style="justify-content:space-between"><span class="muted" id="count">0 of ${pairs.length} pairs</span><span class="muted"><span id="moves">0</span> moves · <span id="time">0:00</span></span></p>
        <div id="mem">${board}</div>
        <p class="msg" id="msg" aria-live="polite">${split ? `Turn over one card from each group.` : 'Turn over two cards.'}</p></div>`;
      const els = [...app.querySelectorAll('.mc')], msg = app.querySelector('#msg'), began = Date.now(), time = app.querySelector('#time');
      const tick = setInterval(() => time.isConnected ? time.textContent = clock(Date.now() - began) : clearInterval(tick), 1000);
      const seen = new Set(), missed = new Set();
      let open = [], moves = 0, solved = 0, timer = null;
      const show = (j, up) => { els[j].classList.toggle('open', up); els[j].setAttribute('aria-label', up ? cards[j].text : `Card ${j + 1}, face down`); };
      const closeOpen = () => { clearTimeout(timer); timer = null; open.forEach(j => show(j, false)); open = []; };
      const partner = j => cards.findIndex((y, x) => x !== j && y.i === cards[j].i);
      app.querySelector('#mem').onclick = e => {
        const b = e.target.closest('.mc');
        if (!b) return;
        const j = +b.dataset.j;
        if (b.classList.contains('done')) return;
        if (open.length === 2) closeOpen();
        if (open.includes(j)) return;
        // In split layout, a second card from the same group just swaps which one is turned up.
        if (split && open.length === 1 && cards[open[0]].side === cards[j].side) { show(open[0], false); open = []; }
        show(j, true); open.push(j);
        if (open.length < 2) { seen.add(j); return; }
        moves++; app.querySelector('#moves').textContent = moves;
        const [a, c] = open;
        if (cards[a].i === cards[c].i) {
          const p = pairs[cards[a].i];
          for (const x of [a, c]) { els[x].classList.add('done'); els[x].setAttribute('aria-label', cards[x].text + ', matched'); }
          open = []; solved++;
          app.querySelector('#count').textContent = `${solved} of ${pairs.length} pairs`;
          S.record(p.k.c, 'memory', !missed.has(p.k.c));
          S.tell(msg, `${p.show} ${p.read}: ${p.note}`, true);
          if (solved === pairs.length) { clearInterval(tick); setTimeout(() => msg.isConnected && done(), 1000); }
        } else {
          // It counts as a slip if you had already seen where the partner was.
          for (const x of [a, c]) if (seen.has(partner(x))) missed.add(pairs[cards[x].i].k.c);
          S.tell(msg, 'Not a pair.', false);
          timer = setTimeout(closeOpen, 1100);
        }
        seen.add(a); seen.add(c);
      };
      const done = () => {
        const ms = Date.now() - began - 1000, key = `mem-${kind}-${n}`, best = games()[key], full = pairs.length === n;
        const record = full && (!best || moves < best);
        if (record) games()[key] = moves;
        games().memory = (games().memory || 0) + 1;
        S.save();
        app.innerHTML = `<div class="stage card"><h1>All pairs found in ${moves} moves</h1>
          <p>${clock(ms)} · ${moves === pairs.length ? 'A perfect game' : `${pairs.length} is perfect`} · ${record ? 'New best' : best ? `Best: ${best} moves` : ''}</p>
          ${missed.size ? `<p>Worth another look:</p><div class="tiles">${[...missed].map(c => `<a class="tile" lang="ja" href="${link(c)}">${esc(c)}</a>`).join('')}</div>` : ''}
          <p class="row" style="justify-content:center"><button class="btn" id="redo">Same pairs again</button><button class="btn main" id="more">New game</button> <a class="btn" href="#/games">Other games</a></p></div>`;
        app.querySelector('#more').onclick = () => round(); app.querySelector('#redo').onclick = () => round(true);
      };
    };
    round();
  };
}
