// Crossword mode, plus helpers shared with matching (match.js).
import * as S from './store.js?v=20261129151552';
const { data, esc, shuffle } = S;
const toH = s => wanakana.toHiragana(s, { passRomaji: true });
const clean = r => toH(r.replace(/^-|-$/g, ''));
export const games = () => (S.state.games ??= {});
export const clock = ms => `${Math.floor(ms / 60e3)}:${String(Math.floor(ms / 1e3) % 60).padStart(2, '0')}`;

/** The set picked on the study set wheel's buttons arrives as ?set=N1-37 in the address. */
const linkedSet = () => S.getSet(new URLSearchParams(location.hash.split('?')[1] || '').get('set') || '');
/** A kanji page's game buttons add ?k=日 to the address: the game then centres on that kanji. */
export const focusKanji = () => { const c = new URLSearchParams(location.hash.split('?')[1] || '').get('k'); return c && data.by.has(c) ? c : null; };
/** A kanji and the kanji around it: ones in its words, its sound family, look-alikes, then the rest of its study set. */
export function relatedTo(c, n = 16) {
  const det = S.ready.details, k = data.by.get(c), out = [k], add = x => { const o = data.by.get(x); if (o && !out.includes(o) && !S.isLearned(o.c)) out.push(o); };
  if (det) { for (const w of S.gameWords(c, det, 99)) for (const ch of w.w) add(ch); for (const x of det[c]?.fam?.[2] || []) add(x); }
  data.kanji.filter(o => o !== k).map(o => [o, o.k.filter(p => k.k.includes(p)).length / new Set([...o.k, ...k.k]).size || 0])
    .filter(x => x[1] >= 0.4).sort((a, b) => b[1] - a[1]).slice(0, 6).forEach(([o]) => add(o.c));
  for (const o of data.setOf.get(c)?.kanji || []) add(o.c);
  const p = out.slice(0, n); p.focus = c; return p;
}
/** Shuffled, but a kanji page's kanji always comes first. */
export const focusFirst = pool => pool.focus ? [pool[0], ...shuffle(pool.slice(1))] : shuffle(pool);
/** Which kanji a game or quiz uses: your study set, one level, a linked set, the ones you've studied, or all. */
export function poolSelect(min, id = 'gp') {
  const mine = S.notLearned(data.kanji).filter(k => S.status(k.c) !== 'new').length, ok = mine >= min, study = S.studySets(), focus = focusKanji(), linked = !focus && linkedSet();
  const opt = (v, t, sel = false, off = false) => `<option value="${v}" ${sel ? 'selected' : ''} ${off ? 'disabled' : ''}>${esc(t)}</option>`;
  return `<div class="field"><label for="${id}">Kanji</label><select id="${id}">
    ${focus ? opt('k:' + focus, `${focus} and related kanji (${relatedTo(focus).length})`, true) : ''}
    ${linked ? opt('set:' + linked.id, `${S.setLabel(linked)} (${linked.kanji.length})`, true) : ''}
    ${opt('study', `My study set${study.length > 1 ? 's' : ''}: ${S.setsLabel(study)} (${S.studyKanji().length})`, !linked && !focus)}
    ${opt('mine', `Kanji I've studied (${mine}${ok ? '' : `, needs ${min}`})`, false, !ok)}
    ${S.setLevels().map(l => opt(l, `All of ${l} (${S.notLearned(data.kanji).filter(k => k.lv === l).length})`)).join('')}
    ${opt('all', `Every level (${S.notLearned(data.kanji).length})`)}</select></div>`;
}
/** A number box for "how many", with its allowed range shown next to it. */
export const countField = (label, def, max, min = 2) => `<div class="field"><label for="gn">${label}</label>
  <span class="count"><input type="number" id="gn" min="${min}" max="${max}" step="1" value="${def}" inputmode="numeric" aria-describedby="gn-range"><span class="muted small" id="gn-range">${min} to ${max} · <a href="#/settings?s=games">change default</a></span></span></div>`;
/** Read the number box, keeping it in range (and showing the corrected value). */
export function readCount(app, def, max, min = 2) {
  const el = app.querySelector('#gn'), v = Math.round(+el.value);
  const n = Number.isFinite(v) && el.value !== '' ? Math.min(max, Math.max(min, v)) : def;
  el.value = n;
  return n;
}
/** Restore saved setup choices. Dropdowns only take a value they still offer. */
export function restore(app, saved = {}) {
  for (const [id, val] of Object.entries(saved)) {
    const el = app.querySelector('#' + id);
    if (!el || id === 'gn' || id === 'gp') continue; // count and kanji always start from the defaults (study sets)
    if (el.tagName === 'SELECT') { if ([...el.options].some(o => o.value === val && !o.disabled)) el.value = val; }
    else if (val !== '' && Number.isFinite(+val)) el.value = val;
  }
}
/** Never empty: an empty choice (nothing studied yet) falls back to the study sets. */
export function poolFor(v) {
  if (v?.startsWith('k:') && data.by.has(v.slice(2))) return relatedTo(v.slice(2));
  const p = S.notLearned(pick(v));
  return p.length ? p : S.studyKanji().length ? S.studyKanji() : S.notLearned(data.kanji).length ? S.notLearned(data.kanji) : data.kanji;
}
function pick(v) {
  if (v === 'mine') return data.kanji.filter(k => S.status(k.c) !== 'new');
  if (v === 'study') return S.studyKanji();
  if (v?.startsWith('set:')) return (S.getSet(v.slice(4)) || S.studySet()).kanji;
  if (/^N\d$/.test(v)) return data.kanji.filter(k => k.lv === v);
  if (/^\d+$/.test(v)) return data.kanji.slice(0, +v);
  return data.kanji;
}

/* ---------- Crossword ---------- */
/** Place words ({w, r, g, c}) so they interlock. Returns {rows, cols, entries} with numbered entries. */
export function layout(words, target, size = 11) {
  // If the words don't all fit, try again on a slightly bigger grid.
  let best = null;
  for (let s = size; s <= Math.min(size + 10, 60); s += 2) {
    const got = layoutOnce(words, target, s);
    if (!best || got.length > best.length) best = got;
    if (best.length >= target) break;
  }
  return number(best);
}
function layoutOnce(words, target, size) {
  let best = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    const grid = new Map(), at = (r, c) => grid.get(r * 100 + c), placed = [];
    const fits = (a, r, c, dr) => {
      const dc = 1 - dr, n = a.length;
      if (r < 0 || c < 0 || r + dr * (n - 1) >= size || c + dc * (n - 1) >= size) return -1;
      if (at(r - dr, c - dc) || at(r + dr * n, c + dc * n)) return -1;
      let cross = 0;
      for (let i = 0; i < n; i++) {
        const y = r + dr * i, x = c + dc * i, have = at(y, x);
        if (have) { if (have.ch !== a[i] || have.dirs.includes(dr)) return -1; cross++; }
        else if (at(y + dc, x + dr) || at(y - dc, x - dr)) return -1; // would touch a parallel word
      }
      return cross === n ? -1 : cross;
    };
    const put = (word, r, c, dr) => {
      [...word.a].forEach((ch, i) => { const key = (r + dr * i) * 100 + c + (1 - dr) * i, cell = grid.get(key); cell ? cell.dirs.push(dr) : grid.set(key, { ch, dirs: [dr] }); });
      placed.push({ ...word, r0: r, c0: c, down: !!dr });
    };
    // From a kanji's page, words with that kanji go in first (and it may have more than one word).
    const has = w => words.focus && w.w.includes(words.focus), list = shuffle(words).sort((a, b) => has(b) - has(a) || (b.a.length > 4) - (a.a.length > 4));
    put(list[0], size >> 1, Math.max(0, (size - list[0].a.length) >> 1), 0);
    // One word per kanji at first; later passes allow a second (then third) only if still short.
    for (let pass = 0; pass < 4; pass++) for (const word of list.slice(1)) {
      if (placed.length >= target) break;
      const perKanji = pass < 2 ? 1 : pass;
      if (placed.some(p => p.a === word.a || p.w === word.w) || (word.c !== words.focus && placed.filter(p => p.c === word.c).length >= perKanji)) continue;
      const options = [];
      for (const [key, cell] of grid) for (let i = 0; i < word.a.length; i++) if (word.a[i] === cell.ch) {
        const dr = 1 - cell.dirs[0], r = Math.floor(key / 100) - dr * i, c = key % 100 - (1 - dr) * i, s = fits(word.a, r, c, dr);
        if (s > 0) options.push([s, r, c, dr]);
      }
      if (options.length) { const top = Math.max(...options.map(o => o[0])), o = shuffle(options.filter(o => o[0] === top))[0]; put(word, o[1], o[2], o[3]); }
    }
    if (!best || placed.length > best.length) best = placed;
    if (best.length >= target) break;
  }
  return best;
}
function number(best) {
  const r1 = Math.min(...best.map(e => e.r0)), c1 = Math.min(...best.map(e => e.c0));
  best.forEach(e => { e.r0 -= r1; e.c0 -= c1; e.cells = [...e.a].map((_, i) => e.down ? [e.r0 + i, e.c0] : [e.r0, e.c0 + i]); });
  const rows = Math.max(...best.flatMap(e => e.cells.map(x => x[0]))) + 1, cols = Math.max(...best.flatMap(e => e.cells.map(x => x[1]))) + 1;
  best.sort((a, b) => a.r0 - b.r0 || a.c0 - b.c0 || a.down - b.down);
  let num = 0, last = '';
  best.forEach(e => { const k = `${e.r0},${e.c0}`; if (k !== last) { num++; last = k; } e.num = num; });
  return { rows, cols, entries: best };
}
export function crosswordWords(pool, det) {
  const out = pool.flatMap(k => S.gameWords(k.c, det, k.c === pool.focus ? 12 : 3).slice(0, k.c === pool.focus ? 12 : 6).map(w => ({ w: w.w, a: toH(w.r), g: w.g[0], c: k.c })))
    .filter(w => w.a.length >= 3 && w.a.length <= 8 && /^[ぁ-ゖー]+$/.test(w.a));
  out.focus = pool.focus; return out;
}

export async function crossword({ app, link }) {
  const det = await S.load('details');
  app.innerHTML = `<div class="stage card" style="text-align:left"><h1>Crossword</h1><p class="muted">Each clue is a word in kanji. Fill in its reading, one kana per square.</p>
    ${poolSelect(15)}
    ${countField('Words', S.countDefault('crossword'), 30, 3)}
    <div class="field"><label for="gm">Show meanings in clues</label><select id="gm"><option value="1">Yes</option><option value="">No (harder)</option></select></div>
    <p><button class="btn main" id="go">Start</button></p></div>`;
  app.querySelector('#go').onclick = () => {
    const v = id => app.querySelector(id).value, words = crosswordWords(poolFor(v('#gp')), det), n = readCount(app, S.countDefault('crossword'), 30, 3), meanings = !!v('#gm');
    // Bigger puzzles get a bigger grid to grow into.
    let last = null;
    const round = again => play(again && last ? last : last = layout(words, n, n <= 10 ? 11 : n <= 14 ? 13 : Math.min(29, Math.ceil(Math.sqrt(n * 16)))));
    const play = ({ rows, cols, entries }) => {
      const id = (r, c) => r * 100 + c, answer = new Map(), fill = new Map(), locked = new Set(), solved = new Set(), revealed = new Set(), tried = new Set(); // tried: had a wrong answer
      entries.forEach(e => e.cells.forEach(([r, c], i) => answer.set(id(r, c), e.a[i])));
      const starts = new Map(entries.map(e => [id(e.r0, e.c0), e.num]));
      let cur = null, snap = null;
      const clues = down => entries.filter(e => e.down === down).map(e => `<li><button class="clue" data-e="${entries.indexOf(e)}"><b>${e.num}</b> <span class="cw" lang="ja">${esc(e.w)}</span>
        <span class="muted small">${meanings ? esc(e.g) + ' · ' : ''}${e.a.length} kana</span></button></li>`).join('');
      let cells = '';
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells += answer.has(id(r, c))
        ? `<button class="cell" lang="ja" data-id="${id(r, c)}" tabindex="-1">${starts.has(id(r, c)) ? `<sup>${starts.get(id(r, c))}</sup>` : ''}<span></span></button>` : '<i></i>';
      app.innerHTML = `<h1>Crossword</h1><div class="cross${entries.length >= 16 ? ' many' : ''}${cols > 20 ? ' huge' : ''}"><div><div class="card">
          <div class="xgrid" style="grid-template-columns:repeat(${cols},1fr);max-width:${cols * 2.7}rem">${cells}</div></div></div>
        <div><form class="card" id="entry"><p id="now" class="now"></p>
          <div class="row"><input id="type" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Reading, in romaji or kana" placeholder="Type romaji or kana" style="flex:1 1 9rem">
          <button class="btn" type="submit">Enter</button></div>
          <p class="small muted" style="margin:.4rem 0 0">Type it like on a Japanese keyboard: nn for ん (sannpo = さんぽ), double letters for っ (kitte), - for ー. Long vowels are typed out (ou, ei).</p><p class="msg" id="msg" aria-live="polite"></p>
          <div class="row"><button class="btn" type="button" id="letter">Hint: one kana</button><button class="btn" type="button" id="word">Reveal word</button><button class="btn" type="button" id="new">New puzzle</button></div></form>
        <div class="card clues-box"><p class="small muted" id="xprog">${entries.length} words · 0 solved. Words that start on the same square share a number.</p>
          <h2>Across <span class="muted small">(${entries.filter(e => !e.down).length})</span></h2><ul class="clues">${clues(false) || '<li class="muted">None</li>'}</ul><h2 style="margin-top:1rem">Down <span class="muted small">(${entries.filter(e => e.down).length})</span></h2><ul class="clues">${clues(true) || '<li class="muted">None</li>'}</ul></div></div></div>`;
      const $ = s => app.querySelector(s), input = $('#type'), msg = (t, ok = null) => S.tell($('#msg'), t, ok);
      if (entries.length < n) setTimeout(() => msg(`Only ${entries.length} of ${n} words fit. Press New puzzle to try again, or choose a bigger kanji set.`));
      const ids = e => e.cells.map(([r, c]) => id(r, c));
      const paint = () => {
        const on = new Set(cur ? ids(cur) : []);
        app.querySelectorAll('.cell').forEach(b => { const k = +b.dataset.id; b.lastChild.textContent = fill.get(k) || '';
          b.classList.toggle('on', on.has(k)); b.classList.toggle('done', locked.has(k)); });
        app.querySelectorAll('.clue').forEach(b => { const e = entries[b.dataset.e]; b.classList.toggle('on', e === cur); b.classList.toggle('done', solved.has(e)); });
      };
      const select = e => {
        cur = e; snap = new Map(fill); input.value = '';
        $('#now').innerHTML = e ? `<span class="tag">${e.num} ${e.down ? 'down' : 'across'}</span> <span class="cw" lang="ja">${esc(e.w)}</span> <span class="muted">${solved.has(e) ? esc(`${e.a}: ${e.g}`) : `${meanings ? esc(e.g) + ' · ' : ''}${e.a.length} kana`}</span>` : '';
        input.disabled = !e || solved.has(e); paint(); if (!input.disabled) input.focus({ preventScroll: true });
      };
      const settle = () => { // lock every entry whose squares are now all correct
        let fresh = null;
        for (const e of entries) if (!solved.has(e) && ids(e).every((k, i) => fill.get(k) === e.a[i])) { S.record(e.c, 'crossword', !revealed.has(e) && !tried.has(e)); solved.add(e); ids(e).forEach(k => locked.add(k)); fresh = e === cur || !fresh ? e : fresh; }
        if (!fresh) return false;
        $('#xprog').textContent = `${entries.length} words · ${solved.size} solved. Words that start on the same square share a number.`;
        if (solved.size === entries.length) { finish(); return true; }
        const i = entries.indexOf(cur), next = [...entries.slice(i + 1), ...entries.slice(0, i + 1)].find(e => !solved.has(e));
        select(solved.has(cur) ? next : cur); msg(`${fresh.w} ${fresh.a}: ${fresh.g}`, true); return true;
      };
      const typed = () => [...toHira(input.value)].filter(ch => /[ぁ-ゖー]/.test(ch));
      const toHira = S.typedKana;
      const live = () => {
        if (!cur) return; const t = typed();
        // Romaji "zu"/"ji" give ず/じ, so they also count for づ/ぢ.
        const same = (a, b) => a === b || (a + b).match(/^(ずづ|づず|じぢ|ぢじ)$/);
        ids(cur).forEach((k, i) => { if (locked.has(k)) return; let v = t[i] ?? snap.get(k); if (t[i] && same(t[i], cur.a[i])) v = cur.a[i]; v ? fill.set(k, v) : fill.delete(k); });
        $('#msg').textContent = ''; // keeps the run of misses, so the next wrong try still shows a count
        if (ids(cur).every((k, i) => fill.get(k) === cur.a[i])) settle(); else paint();
      };
      input.oninput = e => { if (!e.isComposing) live(); };
      input.addEventListener('compositionend', live);
      $('#entry').onsubmit = e => {
        e.preventDefault(); if (!cur || solved.has(cur)) return; live(); if (!cur || solved.has(cur) || !input.isConnected) return;
        const t = typed(); if (!t.length) return;
        tried.add(cur);
        msg(t.length !== cur.a.length ? `That is ${t.length} kana. This one has ${cur.a.length}.` : 'Not quite. Try again.', false);
        fill.clear(); snap.forEach((v, k) => fill.set(k, v)); paint(); input.select();
      };
      $('.xgrid').onclick = e => {
        const b = e.target.closest('.cell'); if (!b) return; const k = +b.dataset.id, here = entries.filter(x => ids(x).includes(k));
        select(here.length > 1 && here[0] === cur ? here[1] : here.length > 1 && here[1] === cur ? here[0] : here.find(x => !solved.has(x)) || here[0]); msg('');
      };
      app.querySelectorAll('.clue').forEach(b => b.onclick = () => { select(entries[b.dataset.e]); msg(''); });
      const reveal = all => {
        if (!cur || solved.has(cur)) return; revealed.add(cur); fill.clear(); snap.forEach((v, k) => fill.set(k, v));
        const todo = ids(cur).map((k, i) => [k, cur.a[i]]).filter(([k, ch]) => fill.get(k) !== ch);
        for (const [k, ch] of all ? todo : todo.slice(0, 1)) { fill.set(k, ch); locked.add(k); }
        if (!settle()) select(cur);
      };
      $('#letter').onclick = () => reveal(false); $('#word').onclick = () => reveal(true); $('#new').onclick = () => round();
      const finish = () => {
        games().crosswords = (games().crosswords || 0) + 1; S.save(); cur = null; paint(); input.disabled = true; $('#now').innerHTML = '';
        const own = entries.length - revealed.size;
        msg(`Finished! ${own} of ${entries.length} without reveals.`, true);
        $('#letter').disabled = $('#word').disabled = true; $('#new').classList.add('main'); $('#new').focus();
        $('#new').insertAdjacentHTML('beforebegin', '<button class="btn" type="button" id="redo">Redo this puzzle</button>'); $('#redo').onclick = () => round(true);
        app.querySelectorAll('.clue').forEach(b => { const e = entries[b.dataset.e]; b.closest('li').innerHTML = `<a class="clue done" href="${link(e.c)}"><b>${e.num}</b> <span class="cw" lang="ja">${esc(e.w)}</span> <span class="muted small" lang="ja">${esc(e.a)}</span> <span class="muted small">${esc(e.g)}</span></a>`; });
      };
      select(entries[0]);
    };
    round();
  };
}
