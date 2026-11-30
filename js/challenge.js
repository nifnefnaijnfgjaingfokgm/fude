// Challenge mode: one kanji through a number of stages, picked at random (and in random order) from the
// tests and games ticked in the challenge options. Stages can be skipped and come back to.
import * as S from './store.js?v=20261130174921';
import * as D from './draw.js?v=20261130174921';
import { buildSearch } from './puzzles.js?v=20261130174921';
import { bounceBoard } from './match.js?v=20261130174921';
import { layout } from './games.js?v=20261130174921';
const { data, esc, shuffle } = S;
const toH = s => wanakana.toHiragana(s, { passRomaji: true });
const toHira = S.typedKana;
const same = s => toH(s).replace(/づ/g, 'ず').replace(/ぢ/g, 'じ');
const pick = a => a[Math.random() * a.length | 0];
const KANJI = /[㐀-鿿々]/;
const ALL8 = [[0, 1], [1, 0], [1, 1], [-1, 1], [0, -1], [-1, 0], [-1, -1], [1, -1]];

// group: shown under Tests or Games in the options. desc: the short line next to its checkbox.
export const STAGES = {
  quiz: { group: 'test', name: 'Kanji quiz', desc: 'pick its reading and meaning', tip: 'Pick the reading and meaning that belong to this kanji. Press 1 to 4, or click.' },
  find: { group: 'test', name: 'Word find', desc: 'pick the word that fits a clue (3 words)', tip: 'Read the clue, then pick the word it describes.' },
  type: { group: 'test', name: 'Type the reading', desc: 'type how 2 words are read', tip: 'Type how this word is read, in romaji or kana, then press Enter.' },
  meaning: { group: 'test', name: 'Word meaning', desc: 'pick what 2 words mean', tip: 'Pick what this word means.' },
  draw: { group: 'test', name: 'Write it', desc: 'write the kanji from memory', tip: 'Write the kanji from memory, stroke by stroke, in the right order.' },
  sentence: { group: 'test', name: 'Finish the sentence', desc: 'fill the blanks in an example sentence', tip: 'Fill each blank with the right kanji. Click the kanji that fits the next blank.' },
  kana: { group: 'game', name: 'Word search', desc: 'find 4 words spelled in kana', tip: 'Each word below is hidden in the grid, spelled in kana. Drag a straight line across it, in any direction.' },
  match: { group: 'game', name: 'Matching', desc: 'pair 4 words with their readings', tip: 'Pick a word, then its reading.' },
  bounce: { group: 'game', name: 'Bouncing match', desc: 'drag 4 moving words onto their readings', tip: 'Drag a word onto its reading (blue), or tap one and then the other.' },
  memory: { group: 'game', name: 'Memory', desc: 'find 4 face-down pairs', tip: 'Turn over a word card and a reading card. Find all the pairs.' },
  cross: { group: 'game', name: 'Crossword', desc: 'a small crossword of its words', tip: 'Select a clue, then type its reading in romaji or kana.' },
};
export const MAX_STAGES = S.COUNTS.challenge.max, DEFAULT_STAGES = S.COUNTS.challenge.def;
/** The challenge options: which stage types may be picked, and how many stages. Everything on, 5 stages by default. */
export function options() {
  const o = S.state.settings.challenge || {}, types = (Array.isArray(o.types) ? o.types : []).filter(t => STAGES[t]);
  return { types: types.length ? types : Object.keys(STAGES), stages: S.countDefault('challenge') };
}
// Different words with different readings, so pairs can't be ambiguous.
const distinct = ws => { const seen = new Set(); return ws.filter(w => !seen.has(w.w) && !seen.has(w.r) && seen.add(w.w).add(w.r)); };

let keyHandler = null;
document.addEventListener('keydown', e => { if (keyHandler && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) keyHandler(e); });

const store = () => (S.state.challenge ??= { cur: null, log: [] });

/* ---------- Building a challenge ---------- */
function wordsFor(c, det) {
  return (det[c]?.w || []).filter(w => KANJI.test(w.w) && w.w.length <= 6).map(w => ({ w: w.w, r: toH(w.r), g: w.g[0], c })).filter(w => /^[ぁ-ゖー]+$/.test(w.r));
}
function sentenceFor(c, det, sents, words) {
  for (const id of shuffle(det[c]?.x || [])) {
    const s = sents[id]; if (!s) continue;
    const plain = s.j.map(t => typeof t === 'string' ? t : t[0].map(p => p[0]).join('')).join('');
    if (plain.length > 40) continue;
    const word = words.find(w => plain.includes(w.w));
    const target = word ? word.w : plain.includes(c) ? c : null;
    if (target) return { id, target };
  }
  return null;
}
/** Kanji to challenge next: from your study sets, ones you haven't been challenged on first. */
/** Which stage types this kanji has enough material for. */
function possible(c, det, sents, strokes) {
  const words = wordsFor(c, det), two = distinct(words), sent = sentenceFor(c, det, sents, words);
  const ok = {
    quiz: true, find: words.length >= 2, type: words.length >= 1, meaning: words.length >= 2, draw: !!strokes[c], sentence: !!sent,
    kana: words.filter(w => w.r.length >= 2 && w.r.length <= 7).length >= 2, match: two.length >= 3, bounce: two.length >= 3, memory: two.length >= 3,
    cross: two.filter(w => w.r.length >= 2 && w.r.length <= 8).length >= 2,
  };
  return { ok, sent };
}
/** Kanji to challenge next: from your study sets, ones you haven't been challenged on first, and ones that can fill every stage. */
export function nextKanji(det, anyLevel = false, sents, strokes) {
  const done = new Set(store().log.filter(x => x.done).map(x => x.c)), o = options();
  const usable = k => !S.isLearned(k.c) && wordsFor(k.c, det).length >= 2;
  const pool = (anyLevel ? data.kanji : S.studyKanji()).filter(usable), fresh = pool.filter(k => !done.has(k.c));
  const list = shuffle(fresh.length ? fresh : pool.length ? pool : data.kanji.filter(usable));
  // Prefer a kanji with enough different stage types for the stages asked for (only look at a few, to stay quick).
  if (sents && strokes) for (const k of list.slice(0, 40)) {
    const { ok } = possible(k.c, det, sents, strokes);
    if (o.types.filter(t => ok[t]).length >= Math.min(o.stages, o.types.length)) return k.c;
  }
  return list[0].c;
}
export function makeChallenge(c, det, sents, strokes) {
  const o = options(), { ok, sent } = possible(c, det, sents, strokes);
  const avail = o.types.filter(t => ok[t]), types = avail.length ? avail : ['quiz'];
  // Random stages in random order. Asking for more stages than there are types repeats some (never two in a row).
  const order = [];
  while (order.length < o.stages) { const round = shuffle(types); if (round.length > 1 && round[0] === order.at(-1)) round.push(round.shift()); order.push(...round); }
  order.length = o.stages;
  return { id: Date.now().toString(36), date: S.dayKey(), c, sent, stages: order.map(type => ({ type, done: false, mistakes: 0, help: 0 })) };
}

/* ---------- Page ---------- */
export async function challenge({ app, link }) {
  keyHandler = null;
  const [det, sents, strokes] = await Promise.all([S.load('details'), S.load('sentences'), S.load('strokes')]);
  const st = store(), cur = st.cur && !st.cur.finished ? st.cur : null;
  const log = st.log.slice(-12).reverse(), passed = st.log.filter(x => x.done).length, perfect = st.log.filter(x => x.done && x.perfect).length;
  const days = new Set(st.log.filter(x => x.done).map(x => x.date));
  let streak = 0; for (const d = new Date(); days.has(S.dayKey(d)); d.setDate(d.getDate() - 1)) streak++;
  const o = options(), q = new URLSearchParams(location.hash.split('?')[1] || '').get('k'), focus = q && data.by.has(q) ? q : null;
  app.innerHTML = `<h1>Challenge</h1>
    <p class="muted" id="cintro">${intro(o)}</p>
    <div class="stats"><div class="stat"><b>${passed}</b>challenges passed</div><div class="stat"><b>${perfect}</b>with no mistakes</div><div class="stat"><b>${streak}</b>day streak</div></div>
    <div class="card"><h2>${cur ? `Continue: <span lang="ja">${esc(cur.c)}</span>` : 'Start a challenge'}</h2>
      ${cur ? `<p>${cur.stages.filter(x => x.done).length} of ${cur.stages.length} stages done.</p>` : `<p class="muted">The kanji comes from your study sets (${esc(S.setsLabel())}), favouring ones you haven't been challenged on yet.</p>`}
      <p class="row">${focus && cur?.c !== focus ? `<button class="btn main" id="thisk">Challenge <span lang="ja">${esc(focus)}</span></button>` : ''}${cur ? `<button class="btn ${focus && cur.c !== focus ? '' : 'main'}" id="resume">Continue${focus && cur.c !== focus ? ` <span lang="ja">${esc(cur.c)}</span>` : ''}</button><button class="btn" id="fresh">Start a different one</button>`
        : `<button class="btn ${focus ? '' : 'main'}" id="fresh">${focus ? 'A kanji from my study sets' : 'Take a challenge'}</button>`}<button class="btn" id="random">Random kanji from any level</button></p>
      <p class="small muted">${o.stages} stage${o.stages === 1 ? '' : 's'}, from ${o.types.length} of ${Object.keys(STAGES).length} test and game types · <a href="#/settings?s=challenge">Change challenge options</a></p></div>
    <div class="card"><h2>Recent challenges</h2>${log.length ? `<table class="hist"><thead><tr><th>Kanji</th><th>Date</th><th>Result</th><th>Mistakes</th><th><span class="sr">Again</span></th></tr></thead><tbody>
      ${log.map(x => `<tr><td><a class="hk" lang="ja" href="${link(x.c)}">${esc(x.c)}</a></td><td class="small">${esc(x.date)}</td>
        <td>${x.done ? (x.perfect ? '<span class="inset">Passed, no mistakes</span>' : 'Passed') : `<span class="muted">${x.stagesDone} of ${x.stages} stages</span>`}</td><td>${x.mistakes}</td><td><button class="btn small" data-rep="${esc(x.c)}" title="A new challenge for ${esc(x.c)}">Again</button></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">None yet.</p>'}</div>`;
  const begin = c => { st.cur = makeChallenge(c, det, sents, strokes); S.save(); run(app, link, det, sents, strokes); };
  // From a kanji page's Challenge button: go straight into that kanji's challenge (continuing it if one is under way).
  if (focus && new URLSearchParams(location.hash.split('?')[1] || '').get('go')) {
    history.replaceState(null, '', `#/challenge?k=${encodeURIComponent(focus)}`);
    if (cur?.c === focus) return run(app, link, det, sents, strokes);
    if (cur) logIt(cur);
    return begin(focus);
  }
  app.querySelector('#resume')?.addEventListener('click', () => run(app, link, det, sents, strokes));
  app.querySelector('#fresh').onclick = () => { if (cur) logIt(cur); begin(nextKanji(det, false, sents, strokes)); };
  app.querySelector('#random').onclick = () => { if (cur) logIt(cur); begin(nextKanji(det, true, sents, strokes)); };
  app.querySelector('#thisk')?.addEventListener('click', () => { if (cur) logIt(cur); begin(focus); });
  app.querySelectorAll('[data-rep]').forEach(b => b.onclick = () => { if (cur) logIt(cur); begin(b.dataset.rep); });
}

const intro = o => `A challenge takes one kanji through ${o.stages} stage${o.stages === 1 ? '' : 's'}, picked at random from the tests and games chosen in Settings, in random order.
  Finish every stage to pass. You can skip a stage and come back to it.`;
export function optionsCard(o = options()) {
  const box = ([t, s]) => `<label class="chal-opt"><input type="checkbox" name="ct" value="${t}" ${o.types.includes(t) ? 'checked' : ''}>
    <span><b>${esc(s.name)}</b> <span class="muted small">${esc(s.desc)}</span></span></label>`;
  const group = (g, name) => `<fieldset class="chal-group"><legend>${name}</legend>${Object.entries(STAGES).filter(([, s]) => s.group === g).map(box).join('')}</fieldset>`;
  return `<div class="card" id="copts"><h2>Challenge</h2><p class="muted small">Which tests and games a challenge can use, and how many stages it has.</p>
    <div class="field"><label for="cn">Stages per challenge</label><span class="count"><input type="number" id="cn" min="1" max="${MAX_STAGES}" step="1" value="${o.stages}" inputmode="numeric" aria-describedby="cn-range"><span class="muted small" id="cn-range">1 to ${MAX_STAGES}</span></span></div>
    <div class="chal-groups">${group('test', 'Tests')}${group('game', 'Games')}</div>
    <p class="row"><button type="button" class="btn small" id="call">Tick all</button><button type="button" class="btn small" id="cdef">Reset to defaults</button></p>
    <p class="small muted">If a kanji doesn't have enough words or an example sentence for a ticked stage, that stage is left out for it.
      Asking for more stages than you've ticked repeats some, with different words.</p>
    <p class="msg" id="cmsg" aria-live="polite"></p></div>`;
}
export function wireOptions(app, running = !!(store().cur && !store().cur.finished)) {
  const card = app.querySelector('#copts'), msg = card.querySelector('#cmsg'), num = card.querySelector('#cn'), boxes = [...card.querySelectorAll('[name=ct]')];
  const saveNow = text => {
    const types = boxes.filter(b => b.checked).map(b => b.value), n = S.setCountDefault('challenge', num.value);
    num.value = n;
    S.state.settings.challenge = { types }; S.save();
    const ci = app.querySelector('#cintro'); if (ci) ci.textContent = intro(options());
    S.tell(msg, text || `Saved: ${n} stage${n === 1 ? '' : 's'} from ${types.length} of ${boxes.length} types.${running ? ' The challenge in progress keeps its stages.' : ''}`, true);
  };
  boxes.forEach(b => b.onchange = () => {
    if (!boxes.some(x => x.checked)) { b.checked = true; return S.tell(msg, 'Keep at least one ticked.', false); }
    saveNow();
  });
  num.onchange = () => saveNow();
  card.querySelector('#call').onclick = () => { boxes.forEach(b => b.checked = true); saveNow(); };
  card.querySelector('#cdef').onclick = () => { boxes.forEach(b => b.checked = true); num.value = DEFAULT_STAGES; saveNow(`Back to the defaults: every type ticked, ${DEFAULT_STAGES} stages.`); };
}

function logIt(ch) {
  const st = store(), done = ch.stages.every(x => x.done), mistakes = ch.stages.reduce((a, x) => a + x.mistakes + x.help, 0);
  st.log = st.log.filter(x => x.id !== ch.id);
  st.log.push({ id: ch.id, c: ch.c, date: ch.date, done, perfect: done && !mistakes, mistakes, stages: ch.stages.length, stagesDone: ch.stages.filter(x => x.done).length });
  if (st.log.length > 300) st.log.splice(0, st.log.length - 300);
  if (done) ch.finished = true;
  S.save();
}

function run(app, link, det, sents, strokes) {
  const ch = store().cur, k = data.by.get(ch.c), words = wordsFor(ch.c, det);
  let at = ch.stages.findIndex(x => !x.done); if (at < 0) at = 0;
  const show = i => {
    keyHandler = null; at = i;
    const stage = ch.stages[i], info = STAGES[stage.type];
    app.innerHTML = `<div class="chal">
      <div class="chal-head"><a class="chal-k" lang="ja" href="${link(ch.c)}" title="Open the page for ${esc(ch.c)}">${esc(ch.c)}</a>
        <div><div class="muted small">Challenge · ${esc(k.lv)} · ${esc(k.m.slice(0, 2).join(', '))}</div><h1>Stage ${i + 1} of ${ch.stages.length}: ${info.name}</h1></div></div>
      <ol class="chal-steps">${ch.stages.map((x, j) => `<li><button class="${x.done ? 'done' : ''} ${j === i ? 'now' : ''}" data-go="${j}" aria-current="${j === i ? 'step' : 'false'}">
        <b>${x.done ? '✓' : j + 1}</b> ${STAGES[x.type].name}</button></li>`).join('')}</ol>
      <div class="card chal-stage"><p class="muted">${info.tip}</p><div id="sbody"></div><p class="msg" id="smsg" aria-live="polite"></p>
        <div class="row" id="sfoot"><span style="flex:1"></span><button class="btn" id="skip">${stage.done ? 'Next stage' : 'Skip for now'}</button></div></div></div>`;
    app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(+b.dataset.go));
    const body = app.querySelector('#sbody'), msgEl = app.querySelector('#smsg');
    const say = (t, ok = null) => S.tell(msgEl, t, ok);
    const next = () => { const j = ch.stages.findIndex((x, n) => !x.done && n > i), k2 = j >= 0 ? j : ch.stages.findIndex(x => !x.done); k2 >= 0 ? show(k2) : finish(); };
    app.querySelector('#skip').onclick = next;
    const miss = t => { stage.mistakes++; say(t, false); };
    const help = () => { stage.help++; };
    const pass = (t = 'Stage complete!') => {
      if (!stage.done) { stage.done = true; S.record(ch.c, 'challenge', !stage.mistakes && !stage.help); S.save(); }
      keyHandler = null; say(t, true);
      const b = app.querySelector('#skip'); b.textContent = ch.stages.every(x => x.done) ? 'See results' : 'Next stage'; b.classList.add('main'); b.focus();
    };
    if (stage.done) { body.innerHTML = `<p class="inset">✓ Done${stage.mistakes ? `, with ${stage.mistakes} mistake${stage.mistakes === 1 ? '' : 's'}` : ''}.</p>`; return; }
    STAGE_UI[stage.type]({ body, k, words, det, sents, strokes, ch, stage, say, miss, help, pass, link });
  };
  const finish = () => {
    keyHandler = null; logIt(ch);
    const total = ch.stages.reduce((a, x) => a + x.mistakes + x.help, 0);
    app.innerHTML = `<div class="stage card"><p class="chal-k big-k" lang="ja">${esc(ch.c)}</p><h1>${ch.stages.some(x => x.gaveUp) ? 'Challenge finished' : total ? 'Challenge passed!' : 'Perfect challenge!'}</h1>
      <p>${esc(k.m.slice(0, 3).join(', '))}</p>
      <table class="hist" style="text-align:left"><tbody>${ch.stages.map(x => `<tr><td>${STAGES[x.type].name}</td><td>${x.gaveUp ? '<span class="no">Gave up</span>' : !x.mistakes && !x.help ? '<span class="inset">✓ No mistakes</span>'
        : `${x.mistakes} mistake${x.mistakes === 1 ? '' : 's'}${x.help ? `, ${x.help} hint${x.help === 1 ? '' : 's'}` : ''}`}</td></tr>`).join('')}</tbody></table>
      <p class="row" style="justify-content:center"><a class="btn" href="${link(ch.c)}">Open <span lang="ja">${esc(ch.c)}</span></a><button class="btn" id="repeat">Repeat this challenge</button><button class="btn" id="redo">Same kanji, new stages</button><button class="btn main" id="again">Another challenge</button><a class="btn" href="#/challenge">Challenge home</a></p></div>`;
    const go = c => { S.save(); run(app, link, det, sents, strokes); };
    app.querySelector('#again').onclick = () => { store().cur = makeChallenge(nextKanji(det, false, sents, strokes), det, sents, strokes); go(); };
    // Repeat: the same kanji and the same stages in the same order, from the start.
    app.querySelector('#repeat').onclick = () => { store().cur = { ...ch, id: Date.now().toString(36), date: S.dayKey(), finished: false, stages: ch.stages.map(x => ({ type: x.type, done: false, mistakes: 0, help: 0 })) }; go(); };
    app.querySelector('#redo').onclick = () => { store().cur = makeChallenge(ch.c, det, sents, strokes); go(); };
  };
  show(at);
}

/* ---------- Stages ---------- */
const readings = k => [...k.on.slice(0, 2).map(S.kana), ...k.kun.slice(0, 2).map(r => r.replace(/^-|-$/g, ''))].join('、');
const choiceList = (items, render) => `<div class="choices">${items.map((x, n) => `<button class="btn" data-n="${n}"><kbd class="key" aria-hidden="true">${n + 1}</kbd><span>${render(x)}</span></button>`).join('')}</div>`;
function choices(body, items, render, isRight, onRight, miss) {
  body.insertAdjacentHTML('beforeend', choiceList(items, render));
  const btns = [...body.querySelectorAll('.choices .btn')];
  const answer = n => {
    const b = btns[n]; if (!b || b.disabled) return;
    if (isRight(items[n])) { btns.forEach(x => x.disabled = true); b.classList.add('right'); onRight(); }
    else { b.classList.add('wrong'); b.disabled = true; miss('Not that one.'); }
  };
  btns.forEach((b, n) => b.onclick = () => answer(n));
  keyHandler = e => { if (body.isConnected && /^[1-9]$/.test(e.key)) { e.preventDefault(); answer(+e.key - 1); } };
}
// Decoy words come from kanji of the same level.
const otherWords = (det, c, n) => shuffle(data.kanji.filter(k => k.c !== c && k.lv === data.by.get(c).lv)).slice(0, n * 3).flatMap(k => wordsFor(k.c, det).slice(0, 1)).filter(w => !w.w.includes(c)).slice(0, n);

const STAGE_UI = {
  quiz({ body, k, miss, pass }) {
    const others = shuffle(data.kanji.filter(o => o.c !== k.c && o.lv === k.lv && o.m[0] !== k.m[0] && readings(o) !== readings(k))).slice(0, 3);
    body.innerHTML = `<p class="big-k" lang="ja">${esc(k.c)}</p>`;
    choices(body, shuffle([k, ...others]), o => `<span lang="ja">${esc(readings(o))}</span> <span class="muted">·</span> ${esc(o.m.slice(0, 3).join(', '))}`, o => o === k,
      () => pass(`Right: ${k.c} is read ${readings(k)}.`), miss);
  },
  find({ body, k, words, det, miss, pass }) {
    const targets = shuffle(words).slice(0, 3), pool = shuffle([...targets, ...otherWords(det, k.c, 8 - targets.length)]);
    let n = 0;
    const draw = () => {
      const t = targets[n];
      body.innerHTML = `<p class="clue-line"><span lang="ja">${esc(t.r)}</span>: ${esc(t.g)} <span class="muted small">(${n + 1} of ${targets.length})</span></p>
        <div class="tiles wordtiles">${pool.map((w, i) => `<button class="tile" lang="ja" data-i="${i}" ${targets.indexOf(w) < n && targets.includes(w) ? 'disabled' : ''}>${esc(w.w)}</button>`).join('')}</div>`;
      body.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
        const w = pool[+b.dataset.i];
        if (w === t) { b.classList.add('right'); n++; if (n === targets.length) pass(); else setTimeout(() => body.isConnected && draw(), 450); }
        else { b.classList.add('wrong'); miss(`${w.w} is ${w.r}: ${w.g}`); }
      });
    };
    draw();
  },
  kana({ body, words, help, miss, pass, say }) {
    const list = shuffle(words.filter(w => w.r.length >= 2 && w.r.length <= 7)).slice(0, 4).map(w => ({ ...w, s: w.r, ch: [...w.r] }));
    const size = Math.max(6, ...list.map(w => w.ch.length)) + 1;
    const { g, placed } = buildSearch(list, list.length, size, ALL8);
    const filler = [...'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだでどばびぶべぼょゅゃっー', ...list.flatMap(w => w.ch)];
    const grid = g.map(x => x ?? pick(filler)), found = new Set();
    body.innerHTML = `<div class="ch-ws"><div class="wsgrid" id="cgrid" style="--n:${size}">${grid.map((x, i) => `<span lang="ja" data-i="${i}">${esc(x)}</span>`).join('')}
        <svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><g id="clines"></g><line id="csel" visibility="hidden"/></svg></div>
      <div><ul class="wslist plain" id="clist">${placed.map((p, i) => `<li data-i="${i}"><span lang="ja">${esc(p.w)}</span> <span class="muted small">${esc(p.g)}</span> <span class="rv" lang="ja" hidden>${esc(p.r)}</span><button class="rv-btn" data-i="${i}" aria-label="Show the reading for ${esc(p.w)}">reading?</button></li>`).join('')}</ul>
        <p class="row"><button class="btn small" id="chint">Hint</button><button class="btn small" id="showr">Show a reading</button></p></div></div>`;
    // The same hints as the Word search game: show one word's reading, or highlight where a word starts (more squares each time).
    const shownR = new Set(), cells0 = () => [...body.querySelectorAll('#cgrid span[data-i]')];
    const showReading = i => { if (i < 0 || shownR.has(i) || found.has(i)) return; shownR.add(i); help(); const li = body.querySelector(`#clist [data-i="${i}"]`); li.querySelector('.rv').hidden = false; li.querySelector('.rv-btn')?.remove(); say(`${placed[i].w} is read ${placed[i].r}.`); };
    body.querySelector('#clist').addEventListener('click', e => { const b = e.target.closest('.rv-btn'); if (b) showReading(+b.dataset.i); });
    body.querySelector('#showr').onclick = () => showReading(placed.findIndex((q, j) => !found.has(j) && !shownR.has(j)));
    let hinted = -1, hintN = 0;
    body.querySelector('#chint').onclick = () => {
      if (hinted < 0 || found.has(hinted)) { const left = placed.map((q, j) => j).filter(j => !found.has(j)); if (!left.length) return; hinted = pick(left); hintN = 0; }
      const q = placed[hinted]; hintN = Math.min(q.cells.length, hintN + 1); help();
      cells0().forEach(c => c.classList.remove('hint')); q.cells.slice(0, hintN).forEach(i => cells0()[i].classList.add('hint'));
      say(`Hint for ${q.w}: ${hintN === 1 ? 'it starts on the highlighted square.' : hintN < q.cells.length ? `the first ${hintN} letters are highlighted.` : 'the whole word is highlighted.'}`);
    };
    const el = body.querySelector('#cgrid'), sel = body.querySelector('#csel');
    const ctr = i => [i % size + .5, (i / size | 0) + .5];
    const line = (node, a, b) => { const [x1, y1] = ctr(a), [x2, y2] = ctr(b); Object.entries({ x1, y1, x2, y2 }).forEach(([q, v]) => node.setAttribute(q, v)); };
    const cellAt = e => { const r = el.getBoundingClientRect(), cl = v => Math.min(size - 1, Math.max(0, Math.floor(v))); return cl((e.clientY - r.top) / r.height * size) * size + cl((e.clientX - r.left) / r.width * size); };
    const snap = (a, b) => {
      const r0 = a / size | 0, c0 = a % size, dr = (b / size | 0) - r0, dc = b % size - c0; if (!dr && !dc) return [a];
      const q = Math.round(Math.atan2(dr, dc) / (Math.PI / 4)), ur = Math.round(Math.sin(q * Math.PI / 4)), uc = Math.round(Math.cos(q * Math.PI / 4)), out = [];
      for (let i = 0; i <= Math.max(Math.abs(dr), Math.abs(dc)); i++) { const r = r0 + ur * i, c = c0 + uc * i; if (r < 0 || r >= size || c < 0 || c >= size) break; out.push(r * size + c); }
      return out;
    };
    let drag = null, anchor = null;
    const cellEls = [...el.querySelectorAll('span[data-i]')];
    // Tapping a letter (instead of dragging) marks it as the start; tapping another letter ends the line there.
    const setAnchor = a => { cellEls[anchor]?.classList.remove('anchor'); anchor = a; if (a !== null) cellEls[a].classList.add('anchor'); };
    const check = cs => {
      sel.setAttribute('visibility', 'hidden'); if (cs.length < 2) return;
      const s = cs.map(i => grid[i]).join(''), rv = [...s].reverse().join(''), hit = placed.findIndex((p, i) => !found.has(i) && (p.s === s || p.s === rv));
      if (hit < 0) return miss(`No word there: ${s}`);
      found.add(hit); const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line'); ln.setAttribute('class', 'l' + found.size % 6); line(ln, cs[0], cs.at(-1)); body.querySelector('#clines').append(ln);
      body.querySelector(`#clist [data-i="${hit}"]`).classList.add('done'); body.querySelector(`#clist [data-i="${hit}"] .rv`).hidden = false; body.querySelector(`#clist [data-i="${hit}"] .rv-btn`)?.remove();
      if (hit === hinted) { cells0().forEach(c => c.classList.remove('hint')); hinted = -1; }
      if (found.size === placed.length) pass(); else say(`${placed[hit].w}（${placed[hit].r}）`, true);
    };
    el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); const c = cellAt(e); drag = { from: c, cs: [c], moved: false }; line(sel, c, c); sel.setAttribute('visibility', 'visible'); });
    el.addEventListener('pointermove', e => { if (!drag) return; const c = cellAt(e); if (c !== drag.from) drag.moved = true; drag.cs = snap(drag.from, c); line(sel, drag.cs[0], drag.cs.at(-1)); });
    el.addEventListener('pointerup', () => {
      if (!drag) return; const d = drag; drag = null;
      if (d.moved) { setAnchor(null); return check(d.cs); }
      if (anchor === null || anchor === d.from) { setAnchor(anchor === d.from ? null : d.from); if (anchor === null) sel.setAttribute('visibility', 'hidden'); return; }
      const cs = snap(anchor, d.from); setAnchor(null); check(cs);
    });
  },
  type({ body, words, help, miss, pass, say }) {
    const list = shuffle(words).slice(0, 2); let n = 0;
    const draw = () => {
      const w = list[n];
      body.innerHTML = `<p class="big-k word" lang="ja">${esc(w.w)}</p><p>${esc(w.g)} <span class="muted small">(${n + 1} of ${list.length})</span></p>
        <form class="row" id="tform"><input type="text" id="tin" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type romaji or kana" aria-label="Reading" style="flex:1 1 12rem;max-width:20rem">
        <button class="btn main">Check</button><button class="btn" type="button" id="thint">Hint: one kana</button><button class="btn" type="button" id="tshow">Show answer</button></form><p class="muted small" id="tlive" lang="ja"></p><p class="small" id="thtext" lang="ja" hidden></p>`;
      const input = body.querySelector('#tin'), live = body.querySelector('#tlive');
      input.oninput = () => live.textContent = input.value ? toHira(input.value) : '';
      input.focus();
      let shown = 0;
      body.querySelector('#thint').onclick = () => { if (shown >= [...w.r].length) return; help(); shown++; const t = body.querySelector('#thtext'); t.hidden = false;
        t.textContent = `Starts with: ${[...w.r].slice(0, shown).join('')}${shown < [...w.r].length ? '…' : ''} (${[...w.r].length} kana)`; input.focus(); };
      body.querySelector('#tshow').onclick = () => { help(); live.textContent = ''; say(`It's read ${w.r}. Type it to carry on.`); input.value = ''; input.focus(); };
      body.querySelector('#tform').onsubmit = e => {
        e.preventDefault(); const got = toHira(input.value); if (!got) return;
        if (same(got) === same(w.r)) { n++; if (n === list.length) { input.disabled = true; pass(`Right: ${w.w} is ${w.r}.`); } else { say(`Right: ${w.r}.`, true); setTimeout(() => body.isConnected && draw(), 600); } }
        else { miss(`Not quite: you typed ${got}.`); input.select(); }
      };
    };
    draw();
  },
  draw({ body, k, det, strokes, help, pass, say, stage }) {
    // Works like the Kanji Draw stage of Kanshudo's Kanji Challenge: draw it from its meaning and reading,
    // with up to 10 wrong strokes, and a few limited helps. Passing shows the answer and counts as giving up.
    const st = strokes[k.c], LIMIT = 10, parts = (det[k.c]?.p || []).filter(x => x !== k.c), note = S.noteOf(k.c);
    let right = 0, wrong = 0, glimpses = 2, nexts = Math.min(5, Math.max(1, st.length - 1)), over = false;
    const partName = x => data.aux[x]?.[0] || data.by.get(x)?.m[0] || '';
    body.innerHTML = `<p class="center ch-ask">Draw the kanji with ${st.length} stroke${st.length === 1 ? '' : 's'} that means <b>'${esc(k.m.slice(0, 2).join(', '))}'</b>:<br>
        <span lang="ja" class="ch-read">${esc(readings(k))}</span></p>
      <div class="ch-score"><span>Strokes<b>${st.length}</b></span><span>Correct<b class="ok" id="dok">0</b></span><span>Incorrect<b class="no"><span id="dno">0</span> / ${LIMIT}</b></span></div>
      <div class="ch-draw"><div id="cbox"></div>
        <div class="ch-help"><b>Need some help?</b>
          ${note ? `<div><span>Show me my note for this kanji</span><button class="btn small" id="hnote">Show</button></div>` : ''}
          <div><span>Show me the component names</span><button class="btn small" id="hparts" ${parts.length ? '' : 'disabled'}>${parts.length ? 'Show' : 'None'}</button></div>
          <div><span>Show me a glimpse of the kanji (<span id="gl">${glimpses}</span> left)</span><button class="btn small" id="hglimpse">Show</button></div>
          <div><span>Show me the next stroke (<span id="nx">${nexts}</span> left)</span><button class="btn small" id="hnext">Show</button></div>
          <div><span>This one's too difficult! <span class="muted small">(shows the answer; counts as giving up this stage)</span></span><button class="btn small danger" id="hpass">Pass</button></div>
          <div class="ch-helpout" id="hout" aria-live="polite"></div></div></div>`;
    const $ = id => body.querySelector(id), out = $('#hout'), svg = D.makeBox('Writing area');
    svg.style.width = 'min(18rem, 100%)'; $('#cbox').append(svg);
    const used = new Set(), once = what => { if (!used.has(what)) { used.add(what); help(); } };
    const lock = () => { over = true; body.querySelectorAll('.ch-help button').forEach(x => x.disabled = true); };
    const giveUp = why => {
      if (over) return; lock(); stage.gaveUp = true; stage.mistakes = Math.max(stage.mistakes, wrong, 1);
      svg.onpointerdown = null; D.animate(svg, st); pass(why);
    };
    const p = D.practice(svg, st, { guide: false, autoHint: false,
      onMessage: (t, ok) => {
        if (ok === true && !/^Done|^Perfect/.test(t)) $('#dok').textContent = ++right;
        if (ok === false) { $('#dno').textContent = ++wrong; if (wrong >= LIMIT) return giveUp(`${LIMIT} wrong strokes: here is ${k.c}. Watch its stroke order.`); }
        say(t, ok);
      },
      onDone: r => { if (over) return; lock(); $('#dok').textContent = st.length; stage.mistakes += r.mistakes; stage.help += r.hints;
        pass(r.mistakes || r.hints || used.size ? `Done, with ${r.mistakes} wrong stroke${r.mistakes === 1 ? '' : 's'}${r.hints || used.size ? ' and some help' : ''}.` : 'Perfect!'); } });
    $('#hnote')?.addEventListener('click', () => { once('note'); out.innerHTML = `<b>Your note:</b> ${esc(note).replace(/\n/g, '<br>')}`; });
    $('#hparts').onclick = () => { once('parts'); out.innerHTML = `<b>Components:</b> ${parts.map(x => `<span lang="ja">${esc(x)}</span> ${esc(partName(x))}`).join(' · ')}`; };
    $('#hglimpse').onclick = () => {
      if (!glimpses || over) return; glimpses--; $('#gl').textContent = glimpses; help(); if (!glimpses) $('#hglimpse').disabled = true;
      // A glimpse: the whole kanji for a moment, under your drawing.
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'glimpse');
      for (const d of st) { const q = document.createElementNS('http://www.w3.org/2000/svg', 'path'); q.setAttribute('d', d); q.setAttribute('class', 's glimpse'); g.append(q); }
      svg.append(g); setTimeout(() => g.remove(), 1200);
    };
    $('#hnext').onclick = () => { if (!nexts || over) return; nexts--; $('#nx').textContent = nexts; if (!nexts) $('#hnext').disabled = true; p.hint(); };
    $('#hpass').onclick = () => giveUp(`The answer is ${k.c}. Watch its stroke order. This stage counts as given up.`);
  },
  match({ body, words, miss, pass }) {
    const list = distinct(shuffle(words)).slice(0, 4), L = shuffle(list.map((w, i) => i)), R = shuffle(list.map((w, i) => i));
    body.innerHTML = `<div class="match-board"><div class="match-col">${L.map(i => `<button class="btn match" lang="ja" data-side="l" data-i="${i}">${esc(list[i].w)}</button>`).join('')}</div>
      <div class="match-col">${R.map(i => `<button class="btn match" lang="ja" data-side="r" data-i="${i}">${esc(list[i].r)}</button>`).join('')}</div></div>`;
    let pickd = null, done = 0;
    body.querySelectorAll('.match').forEach(b => b.onclick = () => {
      if (b.disabled) return;
      if (!pickd || pickd.dataset.side === b.dataset.side) { pickd?.setAttribute('aria-pressed', 'false'); pickd = b; b.setAttribute('aria-pressed', 'true'); return; }
      const a = pickd; pickd = null; a.setAttribute('aria-pressed', 'false');
      if (a.dataset.i === b.dataset.i) { for (const x of [a, b]) { x.disabled = true; x.classList.add('right'); } if (++done === list.length) pass(); }
      else { for (const x of [a, b]) { x.classList.add('wrong'); setTimeout(() => x.classList.remove('wrong'), 600); } miss('Not a match.'); }
    });
  },
  meaning({ body, k, words, det, miss, pass, say }) {
    const list = shuffle(words).slice(0, 2); let n = 0;
    const draw = () => {
      const w = list[n], wrong = otherWords(det, k.c, 3);
      body.innerHTML = `<p class="big-k word" lang="ja">${esc(w.w)}</p><p class="muted center" lang="ja">${esc(w.r)} <span class="small">(${n + 1} of ${list.length})</span></p>`;
      choices(body, shuffle([w, ...wrong]), x => esc(x.g), x => x === w, () => { n++; if (n === list.length) pass(); else { say('Right.', true); setTimeout(() => body.isConnected && draw(), 600); } }, miss);
    };
    draw();
  },
  bounce({ body, words, miss, pass, say }) {
    const list = distinct(shuffle(words)).slice(0, 4);
    body.innerHTML = `<div class="arena" id="carena" style="height:min(55vh, 24rem)">${shuffle([...list.map((_, i) => [i, 'l']), ...list.map((_, i) => [i, 'r'])])
      .map(([i, s]) => `<button class="bt ${s === 'l' ? 'k' : 'r'}" lang="ja" data-side="${s}" data-i="${i}" aria-pressed="false">${esc(s === 'l' ? list[i].w : list[i].r)}</button>`).join('')}</div>`;
    let picked = null, done = 0;
    const unpick = () => { picked?.setAttribute('aria-pressed', 'false'); picked = null; };
    // a = the card tapped or dragged; b = the card it was dropped on (null for a tap).
    const attempt = (a, b) => {
      if (a.disabled || b?.disabled) return;
      if (!b) {
        if (a === picked) return unpick();
        if (!picked || picked.dataset.side === a.dataset.side) { unpick(); picked = a; a.setAttribute('aria-pressed', 'true'); return; }
        b = picked;
      }
      unpick(); if (a.dataset.side === b.dataset.side) return;
      if (a.dataset.i === b.dataset.i) {
        for (const x of [a, b]) { x.disabled = true; x.classList.add('right'); board.remove(x); }
        setTimeout(() => { a.classList.add('gone'); b.classList.add('gone'); }, 450);
        const w = list[a.dataset.i];
        if (++done === list.length) { board.stop(); pass(); } else say(`${w.w}（${w.r}）: ${w.g}`, true);
      } else {
        for (const x of [a, b]) { x.classList.add('wrong'); setTimeout(() => x.classList.remove('wrong'), 600); }
        board.bump(a); miss('Not a match.');
      }
    };
    const board = bounceBoard(body.querySelector('#carena'), [...body.querySelectorAll('.bt')], 70, attempt);
  },
  memory({ body, words, miss, pass, say }) {
    const list = distinct(shuffle(words)).slice(0, 4), m = list.length;
    const cards = [...shuffle(list.map((w, i) => ({ i, side: 'l', text: w.w }))), ...shuffle(list.map((w, i) => ({ i, side: 'r', text: w.r })))];
    const hidden = c => `Face-down ${c.side === 'l' ? 'word' : 'reading'} card`;
    const btn = (c, n) => `<button class="mc ${c.side === 'l' ? 'k w' : 'r'}" data-n="${n}" aria-label="${hidden(c)}"><span class="mc-in"><span class="mc-back" aria-hidden="true">${c.side === 'l' ? '魚' : 'あ'}</span><span class="mc-face" lang="ja">${esc(c.text)}</span></span></button>`;
    const grid = (from, label) => `<p class="mem-label">${label}</p><div class="mem grp" role="group" aria-label="${label}" style="--cols:${m};--rows:2">${cards.slice(from, from + m).map((c, k) => btn(c, from + k)).join('')}</div>`;
    body.innerHTML = grid(0, 'Words') + grid(m, 'Readings');
    const els = [...body.querySelectorAll('.mc')], seen = new Set(), done = new Set();
    let open = [], found = 0;
    const flip = (n, on) => { els[n].classList.toggle('open', on); els[n].setAttribute('aria-label', on ? cards[n].text : hidden(cards[n])); };
    const closeAll = () => { open.forEach(n => flip(n, false)); open = []; };
    els.forEach((el, n) => el.onclick = () => {
      if (done.has(n) || open.includes(n)) return;
      // A third click closes the last pair; a second card from the same row replaces the first.
      if (open.length === 2 || (open.length === 1 && cards[open[0]].side === cards[n].side)) closeAll();
      flip(n, true); open.push(n);
      if (open.length === 2) {
        const [a, b] = open;
        if (cards[a].i === cards[b].i) {
          for (const x of open) { done.add(x); els[x].classList.add('done'); els[x].classList.remove('open'); els[x].setAttribute('aria-label', cards[x].text); }
          open = []; const w = list[cards[a].i];
          if (++found === m) pass(); else say(`${w.w}（${w.r}）: ${w.g}`, true);
        } else {
          // Only counted as a mistake if the right partner had already been turned over.
          const knew = [...seen].some(x => x !== b && cards[x].i === cards[a].i && cards[x].side !== cards[a].side);
          knew ? miss('Not a pair. You had already seen its partner.') : say('Not a pair.');
          setTimeout(() => { if (open[0] === a && open[1] === b) closeAll(); }, 1100);
        }
      }
      seen.add(n);
    });
  },
  cross({ body, words, help, miss, pass, say }) {
    const cand = distinct(shuffle(words)).filter(w => w.r.length >= 2 && w.r.length <= 8).map(w => ({ w: w.w, a: w.r, g: w.g, c: w.w }));
    const { rows, cols, entries } = layout(cand, Math.min(4, cand.length), 9);
    const id = (r, c) => r * 100 + c, answer = new Map(), starts = new Map(entries.map(e => [id(e.r0, e.c0), e.num])), solved = new Set();
    entries.forEach(e => e.cells.forEach(([r, c], i) => answer.set(id(r, c), e.a[i])));
    let cells = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells += answer.has(id(r, c))
      ? `<button class="cell" lang="ja" data-id="${id(r, c)}" tabindex="-1">${starts.has(id(r, c)) ? `<sup>${starts.get(id(r, c))}</sup>` : ''}<span></span></button>` : '<i></i>';
    body.innerHTML = `<div class="ch-ws"><div class="xgrid" style="grid-template-columns:repeat(${cols},1fr);max-width:${cols * 2.8}rem;width:100%">${cells}</div>
      <div><ol class="plain ch-clues">${entries.map((e, n) => `<li><button class="ch-clue" data-e="${n}"><b>${e.num} ${e.down ? 'down' : 'across'}</b> <span lang="ja">${esc(e.w)}</span>
        <span class="muted small">${esc(e.g)} · ${e.a.length} kana</span></button></li>`).join('')}</ol>
        <form class="row" id="xform"><input type="text" id="xin" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type romaji or kana" aria-label="Reading" style="flex:1 1 9rem">
          <button class="btn main">Enter</button><button type="button" class="btn" id="xhint">Hint: one kana</button><button type="button" class="btn" id="xrev">Reveal</button></form><p class="muted small" id="xlive" lang="ja"></p></div></div>`;
    const input = body.querySelector('#xin'), live = body.querySelector('#xlive'), cellOf = (r, c) => body.querySelector(`[data-id="${id(r, c)}"]`);
    let cur = null;
    const select = e => {
      cur = e;
      body.querySelectorAll('.cell.on').forEach(x => x.classList.remove('on'));
      e.cells.forEach(([r, c]) => cellOf(r, c).classList.add('on'));
      body.querySelectorAll('.ch-clue').forEach(b => b.classList.toggle('on', entries[b.dataset.e] === e));
      input.setAttribute('aria-label', `Reading for ${e.num} ${e.down ? 'down' : 'across'}, ${e.w}`); input.value = ''; live.textContent = ''; input.focus();
    };
    const fill = e => {
      solved.add(e); e.cells.forEach(([r, c], i) => { const b = cellOf(r, c); b.querySelector('span').textContent = e.a[i]; b.classList.add('done'); });
      body.querySelector(`.ch-clue[data-e="${entries.indexOf(e)}"]`).classList.add('done');
      const next = entries.find(x => !solved.has(x));
      if (next) select(next); else { input.disabled = true; body.querySelectorAll('.cell.on').forEach(x => x.classList.remove('on')); pass(); }
    };
    body.querySelectorAll('.ch-clue').forEach(b => b.onclick = () => select(entries[b.dataset.e]));
    body.querySelectorAll('.cell').forEach(b => b.onclick = () => {
      const k = +b.dataset.id, here = entries.filter(e => e.cells.some(([r, c]) => id(r, c) === k));
      select(here.length > 1 && here.includes(cur) ? here.find(e => e !== cur) : here.find(e => !solved.has(e)) || here[0]);
    });
    input.oninput = () => live.textContent = input.value ? toHira(input.value) : '';
    body.querySelector('#xform').onsubmit = ev => {
      ev.preventDefault(); const got = toHira(input.value); if (!got || !cur || solved.has(cur)) return;
      if (same(got) === same(cur.a)) { say(`Right: ${cur.w} is ${cur.a}.`, true); fill(cur); }
      else { miss(`Not quite: you typed ${got}.`); input.select(); }
    };
    // A hint shows the next kana of the selected word that isn't filled in yet.
    const hinted = new Set(), shown = ([r, c]) => hinted.has(id(r, c)) || cellOf(r, c).classList.contains('done');
    body.querySelector('#xhint').onclick = () => {
      if (!cur || solved.has(cur)) return;
      const i = cur.cells.findIndex(x => !shown(x)); if (i < 0) return;
      help(); const [r, c] = cur.cells[i], b = cellOf(r, c); hinted.add(id(r, c)); b.querySelector('span').textContent = cur.a[i]; b.classList.add('hinted');
      if (cur.cells.every(shown)) { say(`${cur.w} is read ${cur.a}.`); fill(cur); } else { say(`Kana ${i + 1} of ${cur.a.length} is ${cur.a[i]}.`); input.focus(); }
    };
    body.querySelector('#xrev').onclick = () => { if (!cur || solved.has(cur)) return; help(); say(`${cur.w} is read ${cur.a}.`); fill(cur); };
    select(entries[0]);
  },
  sentence({ body, ch, sents, help, miss, pass, say }) {
    const s = sents[ch.sent.id], segs = s.j.map(t => typeof t === 'string' ? [[t, '']] : t[0]);
    const plain = segs.flat().map(p => p[0]).join(''), reading = segs.flat().map(p => p[1] || p[0]).join('');
    const start = plain.indexOf(ch.sent.target), blanks = [];
    [...ch.sent.target].forEach((x, i) => { if (KANJI.test(x)) blanks.push(start + i); });
    // Decoys come from the same level, so the right kanji doesn't stand out by difficulty alone.
    const lv = data.by.get(ch.c).lv, need = blanks.map(i => plain[i]);
    const decoys = shuffle(data.kanji.filter(k => k.lv === lv).map(k => k.c).filter(c => !need.includes(c))).slice(0, Math.max(3, 7 - need.length));
    let tiles = shuffle([...need, ...decoys]), filled = 0, removes = 3, shownRead = false;
    const draw = () => {
      body.innerHTML = `<p class="muted">${esc(s.e)}</p>
        <p class="sentence" lang="ja">${[...plain].map((x, i) => { const b = blanks.indexOf(i); return b < 0 ? esc(x) : `<span class="blank ${b < filled ? 'full' : b === filled ? 'next' : ''}">${b < filled ? esc(x) : ''}</span>`; }).join('')}</p>
        <div class="tiles senttiles">${tiles.map((x, i) => `<button class="tile" lang="ja" data-i="${i}">${esc(x)}</button>`).join('')}</div>
        <p class="row"><button class="btn" id="srm" ${removes ? '' : 'disabled'}>Remove a wrong kanji (${removes} left)</button><button class="btn" id="srd" ${shownRead ? 'disabled' : ''}>Show the reading</button></p>
        <p class="small muted" id="sread" lang="ja" ${shownRead ? '' : 'hidden'}>${esc(reading)}</p>`;
      body.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
        const x = tiles[+b.dataset.i];
        if (x === need[filled]) { filled++; tiles.splice(+b.dataset.i, 1); if (filled === need.length) { draw(); pass(`${ch.sent.target}: ${s.e}`); } else draw(); }
        else { b.classList.add('wrong'); setTimeout(() => b.classList.remove('wrong'), 500); miss(`${x} doesn't go there.`); }
      });
      body.querySelector('#srm').onclick = () => {
        const bad = tiles.map((x, i) => [x, i]).filter(([x]) => !need.slice(filled).includes(x)); if (!bad.length || !removes) return;
        help(); removes--; tiles.splice(pick(bad)[1], 1); draw(); say('Removed one kanji that isn\'t in the sentence.');
      };
      body.querySelector('#srd').onclick = e => { help(); shownRead = true; body.querySelector('#sread').hidden = false; e.target.disabled = true; };
    };
    draw();
  },
};
