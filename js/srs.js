// Flashcard scheduling that works like Anki's default scheduler (SM-2 with learning steps, ease and
// fuzz), with the same deck options. FSRS is available as an option, like Anki's FSRS switch.
// Pure functions: no saved state lives here.

export const SRS_DEFAULTS = {
  algo: 'sm2', rollover: 4,
  // Daily limits
  maxReviews: 200, newIgnoresLimit: 'off',
  // New cards
  learnSteps: '1m 10m', graduating: 1, easyIvl: 4, newOrder: 'set',
  // Lapses
  relearnSteps: '10m', minIvl: 1, leechThreshold: 8, leechAction: 'tag',
  // Display order
  newReviewOrder: 'mix', reviewOrder: 'due',
  // Burying
  burySiblings: 'on',
  // Audio
  autoAudio: 'off',
  // Timers
  maxAnswerSecs: 60, showTimer: 'off', stopTimer: 'off',
  // Auto advance
  autoQ: 0, autoA: 0, autoAAction: 'bury',
  // Easy days, Sunday first: 1 normal, 0.5 reduced, 0 minimum
  easyDays: [1, 1, 1, 1, 1, 1, 1],
  // Advanced
  maxIvl: 36500, startEase: 2.5, easyBonus: 1.3, ivlMod: 1, hardIvl: 1.2, newIvl: 0,
};

/** "1m 10m 1h 1d" to minutes. Bad parts are dropped. */
export const parseSteps = s => String(s ?? '').trim().split(/[\s,]+/).filter(Boolean).map(t => {
  const m = t.match(/^(\d+(?:\.\d+)?)([smhd]?)$/i);
  return m ? +m[1] * { s: 1 / 60, m: 1, h: 60, d: 1440 }[(m[2] || 'm').toLowerCase()] : 0;
}).filter(v => v > 0);
export const stepsText = mins => mins.map(m => m >= 1440 && m % 1440 === 0 ? m / 1440 + 'd' : m >= 60 && m % 60 === 0 ? m / 60 + 'h' : m < 1 ? Math.round(m * 60) + 's' : m + 'm').join(' ');

/* ---------- Days. A day starts at the rollover hour (4 am by default), like in Anki. ---------- */
export const dayNum = (ms, roll) => { const d = new Date(ms - roll * 3600e3); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
export const dayStart = (n, roll) => { const d = new Date(n * 864e5); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), roll).getTime(); };
export const weekday = n => new Date(n * 864e5).getUTCDay();

/** Same card, same review count: same random number, so the button labels match what happens. */
export function seeded(text) {
  let h = 2166136261; for (const ch of text) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296;
}

export const newCard = (now, extra) => ({ type: 0, step: 0, ivl: 0, ease: 0, reps: 0, lapses: 0, dueAt: new Date(now).toISOString(), addedAt: new Date(now).toISOString(), ...extra });

/** Anki's fuzz: a few days either way on longer intervals, so cards learned together spread out. */
function fuzzRange(ivl) {
  if (ivl < 2.5) return 0;
  return 1 + [[2.5, 7, 0.15], [7, 20, 0.1], [20, Infinity, 0.05]].reduce((s, [a, b, f]) => s + f * Math.max(0, Math.min(ivl, b) - a), 0);
}
/** Round, keep between min and the maximum interval, fuzz, and prefer days not marked as easy days. */
function constrain(ivl, min, cfg, rand, today) {
  const max = Math.max(1, +cfg.maxIvl || 36500); min = Math.min(max, Math.max(1, min));
  const d = fuzzRange(ivl);
  let lo = Math.min(max, Math.max(min, Math.round(ivl - d))), hi = Math.min(max, Math.max(min, Math.round(ivl + d)));
  if (hi === lo && hi > 2 && hi < max && d) hi = lo + 1;
  if (!d) return Math.min(max, Math.max(min, Math.round(ivl)));
  const days = []; for (let x = lo; x <= hi; x++) days.push(x);
  const w = x => { const v = cfg.easyDays?.[weekday(today + x)]; return v == null ? 1 : +v; }, best = Math.max(...days.map(w));
  const pick = days.filter(x => w(x) === best);
  return pick[Math.min(pick.length - 1, Math.floor(rand * pick.length))];
}

/** The card after answering it with grade 1 Again, 2 Hard, 3 Good or 4 Easy. */
export function sm2(card, g, now, cfg, rand) {
  const roll = +cfg.rollover || 0, today = dayNum(now, roll);
  const c = { ...card, reps: (card.reps || 0) + 1, lastAt: new Date(now).toISOString() };
  const inMin = m => { c.dueAt = new Date(now + m * 60e3).toISOString(); return c; };
  const inDays = d => { c.ivl = d; c.dueAt = new Date(dayStart(today + d, roll)).toISOString(); return c; };
  const hardDelay = (steps, i) => i === 0 ? (steps.length > 1 ? (steps[0] + steps[1]) / 2 : Math.min(steps[0] * 1.5, steps[0] + 1440)) : steps[Math.min(i, steps.length - 1)];
  const stepsOrDays = (steps, finish) => {
    if (g === 1) { c.step = 0; return inMin(steps[0]); }
    if (g === 2) return inMin(hardDelay(steps, c.step || 0));
    if ((c.step || 0) + 1 >= steps.length) return finish();
    c.step = (c.step || 0) + 1; return inMin(steps[c.step]);
  };
  if (!c.type || c.type === 1) { // new or learning
    const steps = parseSteps(cfg.learnSteps);
    if (!c.type) c.step = 0;
    c.type = 1;
    const graduate = ivl => { c.type = 2; c.step = 0; c.ease = c.ease || +cfg.startEase || 2.5; return inDays(constrain(ivl, 1, cfg, rand, today)); };
    if (g === 4) return graduate(+cfg.easyIvl || 4);
    if (!steps.length) return graduate(+cfg.graduating || 1);
    return stepsOrDays(steps, () => graduate(+cfg.graduating || 1));
  }
  if (c.type === 3) { // relearning after a lapse
    const steps = parseSteps(cfg.relearnSteps), back = extra => { c.type = 2; c.step = 0; return inDays(Math.max(1, Math.min(+cfg.maxIvl || 36500, (c.ivl || 1) + extra))); };
    if (g === 4) return back(1);
    if (!steps.length) return back(0);
    return stepsOrDays(steps, () => back(0));
  }
  // review
  const ivl = Math.max(1, c.ivl || 1), late = Math.max(0, today - dayNum(new Date(card.dueAt).getTime(), roll)), ease = c.ease || +cfg.startEase || 2.5;
  if (g === 1) {
    c.lapses = (c.lapses || 0) + 1; c.ease = Math.max(1.3, ease - 0.2);
    c.ivl = Math.max(+cfg.minIvl || 1, 1, Math.round(ivl * (+cfg.newIvl || 0)));
    const t = +cfg.leechThreshold || 0;
    if (t && c.lapses >= t && (c.lapses - t) % Math.max(1, Math.ceil(t / 2)) === 0) { c.leech = true; if (cfg.leechAction === 'suspend') c.susp = true; }
    const steps = parseSteps(cfg.relearnSteps);
    if (steps.length) { c.type = 3; c.step = 0; return inMin(steps[0]); }
    return inDays(c.ivl);
  }
  const i = reviewIntervals(ivl, late, ease, cfg, rand, today);
  c.ease = g === 2 ? Math.max(1.3, ease - 0.15) : g === 4 ? ease + 0.15 : ease;
  return inDays(i[g]);
}
/** Hard, Good and Easy intervals for a review card, the way Anki works them out. */
function reviewIntervals(ivl, late, ease, cfg, rand, today) {
  const mod = +cfg.ivlMod || 1, hf = +cfg.hardIvl || 1.2, eb = +cfg.easyBonus || 1.3;
  const hard = constrain(ivl * hf * mod, hf <= 1 ? 1 : ivl + 1, cfg, rand, today);
  const good = constrain((ivl + late / 2) * ease * mod, hf <= 1 ? ivl + 1 : hard + 1, cfg, rand, today);
  const easy = constrain((ivl + late) * ease * eb * mod, good + 1, cfg, rand, today);
  return { 2: hard, 3: good, 4: easy };
}

/* ---------- FSRS, for the FSRS option ---------- */
let fsrs = null, fsrsRet = null;
export async function fsrsScheduler(retention) {
  if (!fsrs || fsrsRet !== retention) { fsrs = await FSRS.DefaultScheduler({ desiredRetention: retention, enableFuzz: true, allowModelOverride: false }); fsrsRet = retention; }
  return fsrs;
}
const asDate = v => v ? new Date(v) : null;
/** An FSRS card for one of our cards: the one saved from its last FSRS review, or one made from its interval. */
function toFsrs(c, now) {
  if (c.fs && c.fs.reps === c.reps) {
    const f = { ...c.fs }; for (const k in f) if (typeof f[k] === 'string' && /^\d{4}-\d\d-\d\dT/.test(f[k])) f[k] = new Date(f[k]); return f;
  }
  const base = fsrs.newCard({ now: new Date(now) });
  if (!c.type) return base;
  const s = Math.max(0.5, c.ivl || 1);
  return { ...base, state: c.type, scheduleStatus: ['new', 'learning', 'review', 'relearning'][c.type], stability: s, stabilityFast: s, difficulty: Math.min(10, Math.max(1, 5 + (2.5 - (c.ease || 2.5)) * 4)),
    reps: c.reps || 0, lapses: c.lapses || 0, learningStep: c.step || 0, dueAt: asDate(c.dueAt), lastReviewAt: asDate(c.lastAt) || new Date(now - s * 864e5), scheduledDays: c.ivl || 0 };
}
export function fsrsNext(card, g, now, cfg) {
  const f = fsrs.review({ card: toFsrs(card, now), grade: g, now: new Date(now) }).card;
  const c = { ...card, reps: (card.reps || 0) + 1, lastAt: new Date(now).toISOString(), dueAt: new Date(f.dueAt).toISOString(), type: f.state, step: f.learningStep || 0, lapses: f.lapses };
  c.ivl = f.state === 2 ? Math.max(1, Math.round((new Date(f.dueAt) - now) / 864e5)) : card.ivl || 0;
  if (g === 1 && card.type === 2) { c.ease = Math.max(1.3, (card.ease || 2.5) - 0.2); const t = +cfg.leechThreshold || 0;
    if (t && c.lapses >= t && (c.lapses - t) % Math.max(1, Math.ceil(t / 2)) === 0) { c.leech = true; if (cfg.leechAction === 'suspend') c.susp = true; } }
  c.ease ||= +cfg.startEase || 2.5;
  c.fs = { ...f, reps: c.reps };
  return c;
}

/** Turn a card saved by the old FSRS-only version into this format. */
export function migrate(o) {
  if (typeof o.type === 'number') return o;
  const type = typeof o.state === 'number' ? o.state : 0;
  return { type, step: o.learningStep || 0, ivl: type === 2 ? Math.max(1, Math.round(o.scheduledDays || o.stability || 1)) : 0, ease: 2.5, reps: o.reps || 0, lapses: o.lapses || 0,
    dueAt: new Date(o.dueAt || Date.now()).toISOString(), lastAt: o.lastReviewAt ? new Date(o.lastReviewAt).toISOString() : undefined, fs: { ...o } };
}
