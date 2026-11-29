// Data loading, saved progress (localStorage) and FSRS scheduling.
const KEY = 'fude.v1';
const DEFAULTS = { newPerDay: 10, retention: 0.9, writing: true, level: 'N5', set: null, studySet: null, studySets: null, furigana: true };
export const ORDER = ['N5', 'N4', 'N3', 'N2', 'N1'];
const fresh = () => ({ cards: {}, days: {}, quiz: { right: 0, total: 0 }, games: {}, hist: {}, challenge: { cur: null, log: [] }, learned: {}, settings: { ...DEFAULTS } });

export let state = fresh();
export const data = { levels: [], kanji: [], by: new Map(), aux: {}, sets: [], setOf: new Map() };
let scheduler;
const cache = {};

export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function merge(raw) {
  const s = fresh();
  if (raw && typeof raw === 'object') {
    if (raw.cards && typeof raw.cards === 'object') s.cards = raw.cards;
    if (raw.days && typeof raw.days === 'object') s.days = raw.days;
    if (raw.hist && typeof raw.hist === 'object') s.hist = raw.hist;
    if (raw.learned && typeof raw.learned === 'object') s.learned = raw.learned;
    if (raw.challenge && typeof raw.challenge === 'object') s.challenge = { cur: raw.challenge.cur || null, log: Array.isArray(raw.challenge.log) ? raw.challenge.log : [] };
    Object.assign(s.quiz, raw.quiz);
    Object.assign(s.games, raw.games);
    Object.assign(s.settings, raw.settings);
  }
  return s;
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
  catch { alert('Your progress could not be saved: browser storage is full or turned off.'); return false; }
}
export function replaceState(raw) { state = merge(raw); return save(); }
export function resetState() { const keep = state.settings; state = fresh(); state.settings = keep; save(); }

async function get(path) {
  const r = await fetch(`data/${path}`);
  if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
  return r.json();
}
/* ---------- Study set: one or more JLPT levels, studied together ---------- */
// Every level is loaded, like a dictionary; the study set (below) decides what you learn next.
export const setLevels = () => ORDER.filter(l => data.levels.some(x => x.level === l));
/** "N1", "N5–N3", "N5 + N2", or "All levels". */
export function setName(levels = setLevels()) {
  const at = levels.map(l => ORDER.indexOf(l)).sort((a, b) => a - b);
  if (at.length === ORDER.length) return 'All levels';
  if (at.length > 1 && at.at(-1) - at[0] === at.length - 1) return `${ORDER[at[0]]}–${ORDER[at.at(-1)]}`;
  return at.map(i => ORDER[i]).join(' + ');
}
export const getLevel = (level, name) => get(`${level}/${name}.json`);
// Each file is fetched per level and merged. Easier levels come first, so new cards start with them.
async function loadSet(name) {
  const levels = setLevels(), parts = await Promise.all(levels.map(l => getLevel(l, name)));
  if (name === 'index') return { kanji: parts.flatMap((p, i) => p.kanji.map(k => ({ ...k, lv: levels[i] }))), aux: Object.assign({}, ...parts.map(p => p.aux)) };
  return Object.assign({}, ...parts);
}
export const load = name => (cache[name] ??= loadSet(name).catch(e => { delete cache[name]; throw e; }));

export async function makeScheduler() {
  scheduler = await FSRS.DefaultScheduler({ desiredRetention: state.settings.retention, enableFuzz: true, allowModelOverride: false });
}
export async function init() {
  try { state = merge(JSON.parse(localStorage.getItem(KEY))); } catch { state = fresh(); }
  data.levels = await get('levels.json');
  const have = data.levels.map(l => l.level);
  if (!have.includes(state.settings.level)) state.settings.level = have.at(-1);
  if (state.settings.set) state.settings.set = ORDER.filter(l => have.includes(l) && state.settings.set.includes(l));
  document.title = 'Fude · JLPT kanji';
  const idx = await load('index');
  data.kanji = idx.kanji; data.aux = idx.aux; data.by = new Map(idx.kanji.map(k => [k.c, k]));
  buildSets();
  if (!data.sets.some(x => x.id === state.settings.studySet)) state.settings.studySet = `${state.settings.level || 'N5'}-1`;
  if (!data.sets.some(x => x.id === state.settings.studySet)) state.settings.studySet = data.sets[0].id;
  // Several study sets can be chosen at once; older saves had just one.
  const ids = (state.settings.studySets || [state.settings.studySet]).filter(id => getSet(id));
  state.settings.studySets = ids.length ? ids : [state.settings.studySet];
  await makeScheduler();
}

// Card ids: "r:衛" = read it (meaning + reading), "w:衛" = write it from memory.
const revive = c => {
  const o = { ...c };
  for (const k in o) if (typeof o[k] === 'string' && /^\d{4}-\d\d-\d\dT/.test(o[k])) o[k] = new Date(o[k]);
  return o;
};
/* ---------- Study sets: each level cut into small sets, most common kanji first ---------- */
export const SET_SIZE = 23;
export const LEVEL_NAMES = { N5: 'Beginner', N4: 'Elementary', N3: 'Intermediate', N2: 'Upper intermediate', N1: 'Advanced' };
function buildSets() {
  data.sets = []; data.setOf = new Map();
  for (const lv of setLevels()) {
    // Spread evenly, so sizes differ by at most one (no small leftover set at the end).
    const ks = data.kanji.filter(k => k.lv === lv), count = Math.max(1, Math.round(ks.length / SET_SIZE)), cut = i => Math.round(i * ks.length / count);
    for (let i = 0; i < count; i++) {
      const set = { id: `${lv}-${i + 1}`, lv, n: i + 1, of: count, kanji: ks.slice(cut(i), cut(i + 1)) };
      data.sets.push(set); set.kanji.forEach(k => data.setOf.set(k.c, set));
    }
  }
}
/** Words for games: the common ones, topped up with less common ones for rare kanji (mostly name kanji) that have few. */
export function gameWords(c, det, min = 3) {
  const all = det[c]?.w || [], common = all.filter(w => w.c);
  return common.length >= min ? common : [...common, ...all.filter(w => !w.c).slice(0, min - common.length)];
}
/** How many questions, pairs, words or stages each mode starts with. Users can change these in Settings. */
export const COUNTS = {
  quiz: { label: 'Quiz', unit: 'questions', def: 10, min: 1, max: 200 },
  match: { label: 'Matching', unit: 'pairs', def: 8, min: 2, max: 50 },
  memory: { label: 'Memory', unit: 'pairs', def: 8, min: 2, max: 50 },
  wordsearch: { label: 'Word search', unit: 'words', def: 8, min: 2, max: 40 },
  crossword: { label: 'Crossword', unit: 'words', def: 10, min: 3, max: 30 },
  challenge: { label: 'Challenge', unit: 'stages', def: 5, min: 1, max: 12 },
};
export function countDefault(mode) {
  const c = COUNTS[mode], v = Math.round(+state.settings.counts?.[mode]);
  return v >= c.min && v <= c.max ? v : c.def;
}
export function setCountDefault(mode, v) {
  const c = COUNTS[mode], n = Math.min(c.max, Math.max(c.min, Math.round(+v) || c.def));
  state.settings.counts = { ...state.settings.counts, [mode]: n }; save(); return n;
}
export const getSet = id => data.sets.find(x => x.id === id);
/** Your study sets, in wheel order (N5 first). */
export const studySets = () => { const ids = state.settings.studySets || [state.settings.studySet]; const l = data.sets.filter(x => ids.includes(x.id)); return l.length ? l : [data.sets[0]]; };
export const studySet = () => studySets()[0];
/* ---------- Your own study list: single kanji added or taken out, and kanji marked as learned ---------- */
const list = name => (Array.isArray(state.settings[name]) ? state.settings[name] : (state.settings[name] = []));
export const addedKanji = () => list('added').map(c => data.by.get(c)).filter(Boolean);
export const removedKanji = () => list('removed').map(c => data.by.get(c)).filter(Boolean);
export const isLearned = c => !!state.learned?.[c];
/** Learned kanji, most recently learned first. */
export const learnedKanji = () => Object.entries(state.learned || {}).sort((a, b) => b[1] - a[1]).map(([c]) => data.by.get(c)).filter(Boolean);
const inSets = c => studySets().some(s => s.kanji.some(k => k.c === c));
/** Your study list: the kanji in your study sets, minus ones you took out, plus ones you added. Learned kanji are left out. */
export function studyKanji() {
  const removed = new Set(list('removed')), out = studySets().flatMap(x => x.kanji).filter(k => !removed.has(k.c)), have = new Set(out.map(k => k.c));
  for (const k of addedKanji()) if (!have.has(k.c)) { out.push(k); have.add(k.c); }
  return out.filter(k => !isLearned(k.c));
}
export const inStudy = c => !isLearned(c) && !list('removed').includes(c) && (inSets(c) || list('added').includes(c));
/** Put one kanji in your study list (and take it off the learned list). */
export function addKanji(c) {
  if (!data.by.has(c)) return;
  state.settings.removed = list('removed').filter(x => x !== c);
  if (!inSets(c) && !list('added').includes(c)) list('added').push(c);
  delete state.learned[c]; save();
}
/** Take one kanji out of your study list. */
export function removeKanji(c) {
  state.settings.added = list('added').filter(x => x !== c);
  if (inSets(c) && !list('removed').includes(c)) list('removed').push(c);
  save();
}
/** Learned kanji don't show up in any exercise or review until they're re-added. */
export function learn(c) { if (!data.by.has(c)) return; state.learned[c] = Date.now(); save(); }
/** Hide learned kanji from a list of kanji. */
export const notLearned = ks => ks.filter(k => !isLearned(k.c));
/** Typed romaji to hiragana, the way a Japanese keyboard does it: nn or n' for ん (kinnnenn = きんねん),
 *  doubled consonants for っ, x or l for small kana (xtu = っ), - for ー. A lone n at the end becomes ん,
 *  like pressing Enter. Kana typed with a Japanese keyboard pass straight through. */
export function typedKana(s) {
  const t = s.toLowerCase().replace(/\s/g, '').replace(/-/g, 'ー').replace(/tch/g, 'cch').replace(/m(?=[bp])/g, 'n');
  return wanakana.toHiragana(t, { IMEMode: true }).replace(/n$/, 'ん').replace(/[ァ-ヶ]/g, ch => wanakana.toHiragana(ch));
}
/** On'yomi are written in katakana; the "hiragana readings" setting shows them in hiragana instead. */
export const kana = r => state.settings.hiraganaOn ? String(r).replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60)) : r;
export function setStudySets(ids) {
  const l = data.sets.filter(x => ids.includes(x.id)); if (!l.length) return;
  state.settings.studySets = l.map(x => x.id); state.settings.studySet = l[0].id; state.settings.level = l[0].lv; save();
}
/** "N1 · Set 37", or for several: "N1 · Sets 37–39, N2 · Set 5". */
export function setsLabel(list = studySets()) {
  if (list.length === 1) return setLabel(list[0]);
  return ORDER.map(lv => {
    const ns = list.filter(x => x.lv === lv).map(x => x.n); if (!ns.length) return '';
    const runs = []; for (const n of ns) { const r = runs.at(-1); r && n === r[1] + 1 ? r[1] = n : runs.push([n, n]); }
    return `${lv} · Set${ns.length > 1 ? 's' : ''} ${runs.map(([a, b]) => a === b ? a : `${a}–${b}`).join(', ')}`;
  }).filter(Boolean).join('; ');
}
export const setLabel = set => `${set.lv} · Set ${set.n}`;
/** Known, learning and not-started counts for a list of kanji. */
export function progressOf(kanji) {
  let known = 0, learning = 0;
  for (const k of kanji) { const st = status(k.c); if (st === 'known') known++; else if (st === 'learning') learning++; }
  return { known, learning, fresh: kanji.length - known - learning, total: kanji.length };
}

/* ---------- Kanji history: what happened to each kanji in each exercise ---------- */
export const MODES = { flash: 'Flashcards: reading', write: 'Flashcards: writing', quiz: 'Quiz', match: 'Matching', memory: 'Memory',
  wordsearch: 'Word search', crossword: 'Crossword', draw: 'Drawing practice', challenge: 'Challenge' };
let saveTimer;
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); };
const histOf = c => (state.hist[c] ??= { x: {}, e: [] });
/** One answer for kanji c in an exercise. ok: got it right without help. */
export function record(c, mode, ok) {
  if (!data.by.has(c) || !MODES[mode]) return;
  const h = histOf(c), m = (h.x[mode] ??= [0, 0]), now = Date.now();
  m[0]++; if (ok) m[1]++;
  h.e.push([now, mode, ok ? 1 : 0]); if (h.e.length > 20) h.e.splice(0, h.e.length - 20); // keep the 20 most recent
  h.f ??= now; h.t = now;
  saveSoon();
}
export function viewed(c) { if (!data.by.has(c)) return; const h = histOf(c); h.v = (h.v || 0) + 1; h.lv = Date.now(); saveSoon(); }
/** Totals for one kanji: seen, right, and per exercise. */
export function historyOf(c) {
  const h = state.hist[c]; if (!h) return null;
  let seen = 0, right = 0; for (const [n, r] of Object.values(h.x)) { seen += n; right += r; }
  return { ...h, seen, right };
}

export const dueOf = c => new Date(c.dueAt).getTime();
export const today = () => (state.days[dayKey()] ??= { n: 0, r: 0 });
const inLevel = id => data.by.has(id.slice(2)) && !isLearned(id.slice(2)) && (state.settings.writing || id[0] === 'r');

export function dueCards(now = Date.now()) {
  return Object.keys(state.cards).filter(id => inLevel(id) && dueOf(state.cards[id]) <= now)
    .sort((a, b) => dueOf(state.cards[a]) - dueOf(state.cards[b]));
}
export function nextLearningDue() {
  const end = Date.now() + 20 * 60e3;
  return Object.keys(state.cards).filter(id => inLevel(id) && dueOf(state.cards[id]) <= end)
    .sort((a, b) => dueOf(state.cards[a]) - dueOf(state.cards[b]))[0];
}
export function newCards() {
  const left = Math.max(0, state.settings.newPerDay - (state.days[dayKey()]?.n || 0));
  // New kanji only come from your study sets, in wheel order. (Reviews of kanji you started earlier still come up.)
  return unstarted().slice(0, left).map(k => 'r:' + k.c);
}
/** Kanji in your study sets that you haven't started yet. */
export const unstarted = () => studyKanji().filter(k => !state.cards['r:' + k.c]);
// A writing card unlocks once its reading card has graduated to day-long intervals.
export function unlockWriting(c) {
  if (state.settings.writing && !state.cards['w:' + c] && status(c) !== 'new') {
    const r = state.cards['r:' + c];
    if (r && dueOf(r) - Date.now() > 12 * 3600e3) state.cards['w:' + c] = scheduler.newCard({ now: new Date(Date.now() + 20 * 3600e3) }); // first asked the next day
  }
}
const cardFor = id => state.cards[id] ? revive(state.cards[id]) : scheduler.newCard({ now: new Date() });
export function preview(id) {
  const now = new Date(), out = {};
  for (const p of scheduler.preview({ card: cardFor(id), now })) out[p.grade] = new Date(p.card.dueAt) - now;
  return out;
}
export function review(id, grade) {
  const isNew = !state.cards[id];
  state.cards[id] = scheduler.review({ card: cardFor(id), grade, now: new Date() }).card;
  const t = today(); t.r++; if (isNew) t.n++;
  record(id.slice(2), id[0] === 'r' ? 'flash' : 'write', grade > 1);
  if (id[0] === 'r') unlockWriting(id.slice(2));
  save();
}
export function addToStudy(c) {
  if (state.cards['r:' + c]) return;
  state.cards['r:' + c] = scheduler.newCard({ now: new Date() }); today().n++; save();
}
export function status(c) {
  const k = state.cards['r:' + c];
  if (!k) return 'new';
  return (k.stability || 0) >= 21 ? 'known' : 'learning';
}
export function streak() {
  const d = new Date(); let n = 0;
  if (!state.days[dayKey(d)]?.r) d.setDate(d.getDate() - 1);
  while (state.days[dayKey(d)]?.r) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
export const span = ms => {
  const m = ms / 60e3;
  return m < 1 ? '<1 min' : m < 60 ? `${Math.round(m)} min` : m < 1440 ? `${Math.round(m / 60)} h`
    : m < 43200 ? `${Math.round(m / 1440)} d` : m < 525600 ? `${(m / 43200).toFixed(1)} mo` : `${(m / 525600).toFixed(1)} y`;
};
export function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const g = state.settings.general || {}; if (g.speech === 'off') return;
  const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; u.rate = +g.rate || 0.9;
  const ja = speechSynthesis.getVoices().filter(v => v.lang.replace('_', '-').startsWith('ja')), v = ja.find(v => v.name === g.voice) || ja[0]; if (v) u.voice = v;
  speechSynthesis.speak(u);
}
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Show feedback in a .msg element. ok: true, false or null.
 *  Mistakes in a row get a count and a short flash, so a repeat never looks like the old message. */
export function tell(el, text, ok = null) {
  if (!el) return;
  const n = ok === false ? (+el.dataset.misses || 0) + 1 : 0;
  el.dataset.misses = n;
  el.textContent = n > 1 && text ? `${text} (${n} in a row)` : text;
  el.className = 'msg' + (ok === null ? '' : ok ? ' ok' : ' no');
  clearTimeout(el._flash);
  if (ok === false && text) { el.classList.add('again'); el._flash = setTimeout(() => el.classList.remove('again'), 500); }
}
