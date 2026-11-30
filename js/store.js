// Data loading, saved progress (localStorage) and flashcard scheduling (see srs.js).
import * as R from './srs.js?v=20261130174921';
const KEY = 'fude.v1';
const DEFAULTS = { newPerDay: 10, retention: 0.9, writing: true, level: 'N5', set: null, studySet: null, studySets: null, furigana: true };
export const ORDER = ['N5', 'N4', 'N3', 'N2', 'N1'];
const fresh = () => ({ cards: {}, days: {}, quiz: { right: 0, total: 0 }, games: {}, hist: {}, challenge: { cur: null, log: [] }, learned: {}, notes: {}, marks: {}, settings: { ...DEFAULTS } });

export let state = fresh();
export const data = { levels: [], kanji: [], by: new Map(), aux: {}, sets: [], setOf: new Map() };
const cache = {};

export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Today's key starts at the rollover hour (4 am by default, like Anki); explicit dates use the calendar day.
export const dayKey = (d = new Date(Date.now() - (+state?.settings?.srs?.rollover >= 0 ? +state.settings.srs.rollover : 4) * 3600e3)) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function merge(raw) {
  const s = fresh();
  if (raw && typeof raw === 'object') {
    if (raw.cards && typeof raw.cards === 'object') s.cards = raw.cards;
    if (raw.days && typeof raw.days === 'object') s.days = raw.days;
    if (raw.hist && typeof raw.hist === 'object') s.hist = raw.hist;
    if (raw.learned && typeof raw.learned === 'object') s.learned = raw.learned;
    if (raw.notes && typeof raw.notes === 'object') s.notes = raw.notes;
    if (raw.marks && typeof raw.marks === 'object') s.marks = raw.marks;
    if (raw.challenge && typeof raw.challenge === 'object') s.challenge = { cur: raw.challenge.cur || null, log: Array.isArray(raw.challenge.log) ? raw.challenge.log : [] };
    Object.assign(s.quiz, raw.quiz);
    Object.assign(s.games, raw.games);
    Object.assign(s.settings, raw.settings);
  }
  return s;
}
const saveHooks = new Set();
/** Run fn after every save (account sync uses this). Returns a function that removes it. */
export const onSave = fn => { saveHooks.add(fn); return () => saveHooks.delete(fn); };
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { alert('Your progress could not be saved: browser storage is full or turned off.'); return false; }
  saveHooks.forEach(f => { try { f(); } catch (e) { console.error(e); } });
  return true;
}
export function replaceState(raw) { state = merge(raw); for (const id in state.cards) state.cards[id] = R.migrate(state.cards[id]); return save(); }
/** Progress that came from the account: replace this browser's copy, then let the page redraw. */
export let loadingRemote = false;
export function loadRemote(raw) {
  loadingRemote = true;
  try { replaceState(raw); } finally { loadingRemote = false; }
  dispatchEvent(new Event('fude:remote'));
}
export const hasProgress = (s = state) => Object.keys(s.cards || {}).length > 0 || Object.keys(s.hist || {}).length > 0 || Object.keys(s.learned || {}).length > 0;
/** Combine two copies of the progress (this browser's and the account's) when both changed. Settings: this browser's. */
export function mergeStates(local, remote) {
  const copy = v => JSON.parse(JSON.stringify(v)), a = merge(copy(local)), b = merge(copy(remote));
  const t = c => new Date(c?.lastAt || 0).getTime();
  for (const [id, c] of Object.entries(b.cards)) { const m = a.cards[id]; if (!m || t(c) > t(m) || (t(c) === t(m) && (c.reps || 0) > (m.reps || 0))) a.cards[id] = c; }
  for (const [d, v] of Object.entries(b.days)) { const m = a.days[d] || {}; a.days[d] = Object.fromEntries([...new Set([...Object.keys(m), ...Object.keys(v)])].map(k => [k, Math.max(+m[k] || 0, +v[k] || 0)])); }
  for (const [c, h] of Object.entries(b.hist)) { const m = a.hist[c]; if (!m || (h.t || h.lv || 0) > (m.t || m.lv || 0)) a.hist[c] = h; }
  for (const [c, at] of Object.entries(b.learned)) a.learned[c] = Math.max(a.learned[c] || 0, at);
  for (const [c, at] of Object.entries(b.marks)) a.marks[c] ??= at;
  for (const [c, n] of Object.entries(b.notes)) a.notes[c] ??= n;
  a.quiz = { right: Math.max(a.quiz.right || 0, b.quiz.right || 0), total: Math.max(a.quiz.total || 0, b.quiz.total || 0) };
  for (const [k, v] of Object.entries(b.games)) if (typeof v === 'number') a.games[k] = Math.max(+a.games[k] || 0, v); else a.games[k] ??= v;
  const ids = new Set(a.challenge.log.map(x => x.id)); a.challenge.log.push(...b.challenge.log.filter(x => !ids.has(x.id)));
  a.challenge.cur ||= b.challenge.cur;
  return a;
}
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
export const ready = {};
export const load = name => (cache[name] ??= loadSet(name).then(d => (ready[name] = d)).catch(e => { delete cache[name]; throw e; }));

export async function makeScheduler() { await R.fsrsScheduler(+state.settings.retention || 0.9); }
export async function init() {
  try { state = merge(JSON.parse(localStorage.getItem(KEY))); } catch { state = fresh(); }
  data.levels = await get('levels.json');
  const have = data.levels.map(l => l.level);
  if (!have.includes(state.settings.level)) state.settings.level = have.at(-1);
  if (state.settings.set) state.settings.set = ORDER.filter(l => have.includes(l) && state.settings.set.includes(l));
  document.title = 'Zakodou · JLPT kanji';
  const idx = await load('index');
  data.kanji = idx.kanji; data.aux = idx.aux; data.by = new Map(idx.kanji.map(k => [k.c, k]));
  buildSets();
  if (!data.sets.some(x => x.id === state.settings.studySet)) state.settings.studySet = `${state.settings.level || 'N5'}-1`;
  if (!data.sets.some(x => x.id === state.settings.studySet)) state.settings.studySet = data.sets[0].id;
  // Several study sets can be chosen at once; older saves had just one.
  const ids = (state.settings.studySets || [state.settings.studySet]).filter(id => getSet(id));
  state.settings.studySets = ids.length ? ids : [state.settings.studySet];
  // Cards saved by the older FSRS-only version get Anki-style fields (their FSRS data is kept).
  for (const id in state.cards) state.cards[id] = R.migrate(state.cards[id]);
  await makeScheduler();
}

// Card ids: "r:衛" = read it (meaning + reading), "w:衛" = write it from memory.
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
  swim: { label: 'Swim & Eat', unit: 'kanji', def: 10, min: 3, max: 50 },
  fishing: { label: 'Fishing', unit: 'fish', def: 10, min: 3, max: 50 },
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
/** A whole set at once: mark every kanji as learned, or put them all back. */
export function learnMany(cs) { const t = Date.now(); for (const c of cs) if (data.by.has(c)) state.learned[c] ??= t; save(); }
export function unlearnMany(cs) { for (const c of cs) delete state.learned[c]; save(); }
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
  wordsearch: 'Word search', crossword: 'Crossword', draw: 'Drawing practice', challenge: 'Challenge', swim: 'Swim & Eat', fishing: 'Fishing', chase: 'Shark Chase' };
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

/* ---------- Flashcard options (Anki's deck options) ---------- */
export const SRS_DEFAULTS = R.SRS_DEFAULTS;
export const srs = () => ({ ...R.SRS_DEFAULTS, ...state.settings.srs });
export function setSrs(key, v) { state.settings.srs = { ...state.settings.srs, [key]: v }; save(); }
export function resetSrs() { delete state.settings.srs; save(); }
const roll = () => +srs().rollover || 0;
const dayOf = ms => R.dayNum(ms, roll());

/* ---------- Queues ---------- */
const usable = id => data.by.has(id.slice(2)) && !isLearned(id.slice(2)) && (state.settings.writing || id[0] === 'r');
const active = id => { const c = state.cards[id]; return !c || (!c.susp && c.bury !== dayKey()); };
const isFresh = c => !c || (!c.type && !c.pri);
/** What's left today: learning cards due now, reviews due today (within the daily limit), and new cards. */
export function queue(now = Date.now()) {
  const cfg = srs(), t = today(), dn = dayOf(now), end = R.dayStart(dn + 1, roll()), learn = [], review = [], extra = [];
  let learnToday = 0;
  for (const id in state.cards) {
    if (!usable(id) || !active(id)) continue;
    const c = state.cards[id], due = dueOf(c);
    if (c.type === 1 || c.type === 3) { if (due <= now) learn.push(id); if (due < end) learnToday++; }
    else if (c.type === 2) { if (dayOf(due) <= dn) review.push(id); }
    else if ((id[0] === 'w' || c.pri) && due <= now) extra.push(id); // writing cards and kanji added by hand skip the new-card limit
  }
  learn.sort((a, b) => dueOf(state.cards[a]) - dueOf(state.cards[b]));
  const C = id => state.cards[id], rnd = id => R.seeded(id + dayKey()), over = id => (dn - dayOf(dueOf(C(id))) + 1) / Math.max(1, C(id).ivl);
  const sorts = { due: (a, b) => dayOf(dueOf(C(a))) - dayOf(dueOf(C(b))) || rnd(a) - rnd(b), random: (a, b) => rnd(a) - rnd(b),
    asc: (a, b) => C(a).ivl - C(b).ivl || rnd(a) - rnd(b), desc: (a, b) => C(b).ivl - C(a).ivl || rnd(a) - rnd(b), overdue: (a, b) => over(b) - over(a) || rnd(a) - rnd(b) };
  review.sort(sorts[cfg.reviewOrder] || sorts.due);
  const revLeft = Math.max(0, (+cfg.maxReviews || 0) + (t.xr || 0) - (t.rv || 0));
  review.splice(revLeft);
  let newLeft = Math.max(0, (+state.settings.newPerDay || 0) + (t.xn || 0) - (t.n || 0));
  if (cfg.newIgnoresLimit !== 'on') newLeft = Math.min(newLeft, Math.max(0, revLeft - review.length));
  const fresh = studyKanji().map(k => 'r:' + k.c).filter(id => isFresh(state.cards[id]) && active(id));
  if (cfg.newOrder === 'random') fresh.sort((a, b) => R.seeded(a) - R.seeded(b));
  return { learn, review, neu: [...extra, ...fresh.slice(0, newLeft)], learnToday: Math.max(learnToday, learn.length) };
}
export const dueCards = () => { const q = queue(); return [...q.learn, ...q.review]; };
export const newCards = () => queue().neu;
/** The next card to show, in the order chosen in the display order options. */
export function nextCardId() {
  const q = queue(), cfg = srs();
  if (q.learn.length) return q.learn[0];
  if (!q.review.length || !q.neu.length) return q.review[0] || q.neu[0] || nextLearningDue();
  if (cfg.newReviewOrder === 'before') return q.neu[0];
  if (cfg.newReviewOrder === 'after') return q.review[0];
  // Spread new cards evenly between reviews, in proportion to how many of each are left.
  const share = q.neu.length / (q.neu.length + q.review.length), r = today().r;
  return Math.floor((r + 1) * share) > Math.floor(r * share) ? q.neu[0] : q.review[0];
}
/** Learning cards due in the next 20 minutes, shown early when nothing else is left (like Anki's learn ahead). */
export function nextLearningDue() {
  const end = Date.now() + 20 * 60e3;
  return Object.keys(state.cards).filter(id => usable(id) && active(id) && (state.cards[id].type === 1 || state.cards[id].type === 3) && dueOf(state.cards[id]) <= end)
    .sort((a, b) => dueOf(state.cards[a]) - dueOf(state.cards[b]))[0];
}
/** Kanji in your study sets that you haven't started yet. */
export const unstarted = () => studyKanji().filter(k => isFresh(state.cards['r:' + k.c]));
// A writing card unlocks once its reading card has graduated to day-long intervals.
export function unlockWriting(c) {
  if (state.settings.writing && !state.cards['w:' + c] && status(c) !== 'new') {
    const r = state.cards['r:' + c];
    if (r && r.type === 2) state.cards['w:' + c] = R.newCard(Date.now() + 20 * 3600e3); // first asked the next day
  }
}

/* ---------- Answering ---------- */
const cardFor = id => state.cards[id] || R.newCard(Date.now());
const step = (c, g, now, id) => { const cfg = srs(); return cfg.algo === 'fsrs' ? R.fsrsNext(c, g, now, cfg) : R.sm2(c, g, now, cfg, R.seeded(id + ':' + (c.reps || 0))); };
const daysText = d => d < 30 ? `${d} d` : d < 365 ? `${+(d / 30).toFixed(1)} mo` : `${+(d / 365).toFixed(1)} y`;
/** Labels for the four answer buttons, like Anki's: "<1 min", "10 min", "4 d", "1.2 mo". */
export function previewLabels(id) {
  const now = Date.now(), c = cardFor(id), out = {};
  for (const g of [1, 2, 3, 4]) { const n = step(c, g, now, id), ms = dueOf(n) - now; out[g] = n.type === 2 && ms > 12 * 3600e3 ? daysText(n.ivl) : span(ms); }
  return out;
}
/** How long until each answer would bring the card back, in ms. */
export function preview(id) {
  const now = Date.now(), c = cardFor(id), out = {};
  for (const g of [1, 2, 3, 4]) out[g] = dueOf(step(c, g, now, id)) - now;
  return out;
}
const undos = [], clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
/** Remember a card (and its sibling) before a change, so Undo can put it back. */
function snapshot(id, what) {
  const c = id.slice(2), sib = (id[0] === 'r' ? 'w:' : 'r:') + c;
  undos.push({ id, what, day: dayKey(), cards: { [id]: clone(state.cards[id]), [sib]: clone(state.cards[sib]) }, t: clone(today()), hist: clone(state.hist[c]), mark: state.marks[c] });
  if (undos.length > 50) undos.shift();
}
export const undoLabel = () => undos.at(-1)?.what || '';
export function undo() {
  const u = undos.pop(); if (!u) return null;
  for (const [id, v] of Object.entries(u.cards)) v === undefined ? delete state.cards[id] : state.cards[id] = v;
  state.days[u.day] = u.t; const c = u.id.slice(2);
  u.hist === undefined ? delete state.hist[c] : state.hist[c] = u.hist;
  u.mark ? state.marks[c] = u.mark : delete state.marks[c];
  save(); return u;
}
export function review(id, grade, ms = 0) {
  if (![1, 2, 3, 4].includes(grade)) return null;
  const now = Date.now(), cfg = srs(), before = cardFor(id), t = today(), c = id.slice(2), sib = (id[0] === 'r' ? 'w:' : 'r:') + c;
  snapshot(id, 'Review');
  const n = step(before, grade, now, id);
  n.log = [...(before.log || []), [now, grade, n.type === 2 ? n.ivl : -Math.max(1, Math.round((dueOf(n) - now) / 60e3)), before.type || 0, Math.round(Math.min(ms, (+cfg.maxAnswerSecs || 60) * 1000))]].slice(-40);
  delete n.pri; delete n.bury;
  state.cards[id] = n;
  t.r++; if (!before.type) t.n++; if (before.type === 2) t.rv = (t.rv || 0) + 1;
  if (cfg.burySiblings === 'on' && state.cards[sib] && (!state.cards[sib].type || state.cards[sib].type === 2)) state.cards[sib].bury = dayKey();
  record(c, id[0] === 'r' ? 'flash' : 'write', grade > 1);
  if (id[0] === 'r') unlockWriting(c);
  save();
  return n;
}

/* ---------- Card actions (Anki's More menu) ---------- */
const ensure = id => (state.cards[id] ??= R.newCard(Date.now()));
const act = (id, what, fn) => { snapshot(id, what); fn(ensure(id)); save(); };
export const FLAGS = [null, ['Red', '#e0443e'], ['Orange', '#f08a24'], ['Green', '#2f9e44'], ['Blue', '#2f74d0'], ['Pink', '#e0559e'], ['Turquoise', '#16a3a3'], ['Purple', '#8a4fd8']];
export const flag = (id, n) => act(id, 'Flag', c => { c.flag = c.flag === n ? 0 : n; });
export const buryCard = id => act(id, 'Bury card', c => { c.bury = dayKey(); });
const both = (id, fn) => { for (const x of ['r:', 'w:']) { const k = x + id.slice(2); if (state.cards[k] || k === id) fn(ensure(k)); } };
export const buryNote = id => { snapshot(id, 'Bury note'); both(id, c => { c.bury = dayKey(); }); save(); };
export const suspendCard = id => act(id, 'Suspend card', c => { c.susp = !c.susp; });
export const suspendNote = id => { snapshot(id, 'Suspend note'); const on = !state.cards[id]?.susp; both(id, c => { c.susp = on; }); save(); };
export const resetCard = id => act(id, 'Reset card', c => { const keep = { flag: c.flag }; for (const k in c) delete c[k]; Object.assign(c, R.newCard(Date.now()), keep); });
/** Set due date like Anki: "0" today, "1" tomorrow, "3-7" a random day in that range. A "!" also sets the interval. */
export function setDue(id, spec) {
  const m = String(spec).trim().match(/^(\d+)(?:\s*-\s*(\d+))?\s*(!)?$/); if (!m) return false;
  const lo = +m[1], hi = m[2] ? Math.max(lo, +m[2]) : lo, days = lo + Math.floor(Math.random() * (hi - lo + 1));
  act(id, 'Set due date', c => {
    if (c.type !== 2) { c.type = 2; c.step = 0; c.ease ||= +srs().startEase || 2.5; c.ivl = Math.max(1, days); }
    if (m[3]) c.ivl = Math.max(1, days);
    c.dueAt = new Date(days ? R.dayStart(dayOf(Date.now()) + days, roll()) : Date.now()).toISOString(); delete c.bury; delete c.pri; });
  return true;
}
export const isMarked = c => !!state.marks[c];
export const toggleMark = id => { snapshot(id, 'Mark note'); const c = id.slice(2); state.marks[c] ? delete state.marks[c] : state.marks[c] = Date.now(); save(); };
export const noteOf = c => state.notes[c] || '';
export const setNote = (c, text) => { text = String(text).trim(); text ? state.notes[c] = text.slice(0, 2000) : delete state.notes[c]; save(); };
export const cardOf = id => state.cards[id];

/* ---------- Custom study (like Anki's Custom Study) ---------- */
export function extendLimit(kind, n) { const t = today(); n = Math.max(0, Math.round(+n) || 0); if (kind === 'new') t.xn = (t.xn || 0) + n; else t.xr = (t.xr || 0) + n; save(); }
/** Cards for a practice session. These answers don't change when cards are due. */
export function customCards(kind, n, opt) {
  const now = Date.now(), dn = dayOf(now), C = id => state.cards[id], all = Object.keys(state.cards).filter(id => usable(id) && C(id).type);
  const pick = {
    forgotten: () => all.filter(id => (C(id).log || []).some(([t, g]) => g === 1 && now - t <= n * 864e5)),
    ahead: () => all.filter(id => C(id).type === 2 && dayOf(dueOf(C(id))) > dn && dayOf(dueOf(C(id))) <= dn + n).sort((a, b) => dueOf(C(a)) - dueOf(C(b))),
    preview: () => unstarted().map(k => 'r:' + k.c),
    flag: () => Object.keys(state.cards).filter(id => usable(id) && (opt === 'any' ? C(id).flag : C(id).flag === +opt)),
    marked: () => Object.keys(state.marks).filter(c => data.by.has(c)).map(c => 'r:' + c),
    leech: () => all.filter(id => C(id).leech),
    suspended: () => Object.keys(state.cards).filter(id => usable(id) && C(id).susp),
    learning: () => all.filter(id => C(id).type === 1 || C(id).type === 3),
    review: () => shuffle(all.filter(id => C(id).type === 2)),
    all: () => shuffle(all),
  }[kind];
  const limit = kind === 'forgotten' || kind === 'ahead' ? 9999 : Math.max(1, Math.round(+n) || 9999);
  return pick ? pick().slice(0, limit) : [];
}

export function addToStudy(c) {
  const id = 'r:' + c; if (!isFresh(state.cards[id])) return;
  const x = ensure(id); x.pri = true; x.dueAt = new Date().toISOString(); save();
}
export function status(c) {
  const k = state.cards['r:' + c];
  if (isFresh(k)) return 'new';
  return k.type === 2 && k.ivl >= 21 ? 'known' : 'learning';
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
