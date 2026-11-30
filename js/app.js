import * as S from './store.js?v=20261130174921';
import * as D from './draw.js?v=20261130174921';
import * as G from './games.js?v=20261130174921';
import * as M from './match.js?v=20261130174921';
import * as P from './puzzles.js?v=20261130174921';
import * as H from './handwrite.js?v=20261130174921';
import * as C from './challenge.js?v=20261130174921';
import * as R from './srs.js?v=20261130174921';
import * as Acc from './account.js?v=20261130174921';
import * as F from './fish.js?v=20261130174921';
import * as FG from './fishgames.js?v=20261130174921';
import * as Pf from './prefs.js?v=20261130174921';
const { data, esc } = S;
const app = document.getElementById('app'), qInput = document.getElementById('q');
let keys = null, token = 0;

const ruby = parts => parts.map(([t, r]) => r ? `<ruby>${esc(t)}<rt>${esc(r)}</rt></ruby>` : esc(t)).join('');
const link = c => `#/k/${encodeURIComponent(c)}`;
const tile = (c, cls = '') => `<a class="tile ${S.status(c)} ${cls}" lang="ja" href="${link(c)}" title="${esc(data.by.get(c)?.m[0] || '')}">${esc(c)}</a>`;
const say = t => `<button class="icon" data-say="${esc(t)}" aria-label="Listen to ${esc(t)}">🔊</button>`;
const readings = k => `<dl class="read"><dt>On</dt><dd lang="ja">${k.on.map(r => `<span>${esc(S.kana(r))}</span>`).join('') || '—'}</dd>
  <dt>Kun</dt><dd lang="ja">${k.kun.map(r => `<span>${esc(r)}</span>`).join('') || '—'}</dd></dl>`;
const wordList = ws => `<ul class="words">${ws.map(w => `<li><span class="w" lang="ja">${ruby(w.u)}</span>
  <span>${esc(w.g.join(' / '))} <span class="muted small">${esc(w.p)}</span></span>${say(w.r)}</li>`).join('')}</ul>`;
const chip = c => {
  const inLevel = data.by.has(c), [m, lv] = data.aux[c] || [data.by.get(c)?.m[0] || '', ''];
  const body = `<b lang="ja">${esc(c)}</b><small>${esc(m)}${lv && !inLevel ? ` · ${lv}` : ''}</small>`;
  return inLevel ? `<a class="chip" href="${link(c)}">${body}</a>` : `<span class="chip">${body}</span>`;
};

/* ---------- Your fish: level, rank and the mascot ---------- */
function fishCard() {
  const L = F.levelInfo(), shown = !!document.querySelector('#fishranks:not([hidden])');
  return `<div class="mascot">${F.fishSVG(L.rank, { label: `Your fish: ${L.fish.name}, level ${L.level}` })}</div>
    <div class="fishinfo"><p class="muted small" style="margin:0">Your fish</p>
      <h2>Lv ${L.level} · <span lang="ja">${L.fish.jp}</span> ${L.fish.name} <span class="muted small">(${L.fish.en})</span></h2>
      <div class="xpbar" role="img" aria-label="${L.next ? `${L.xp - L.from} of ${L.next - L.from} XP to level ${L.level + 1}` : 'Top level'}"><i style="width:${Math.round(L.pct * 100)}%"></i></div>
      <p class="small muted">${L.xp} XP${L.next ? ` · ${L.next - L.xp} XP to Lv ${L.level + 1}` : ''} · ${L.nextFish ? `grow into a <b>${L.nextFish.name}</b> (<span lang="ja">${L.nextFish.jp}</span>) at Lv ${L.nextRankLevel}` : 'you\'re the biggest fish in the sea!'}</p>
      <p class="small muted">Learning a kanji grows your fish: +1 XP when you start it, +3 once it's known or marked as learned. <button class="linkbtn" id="ranksbtn" aria-expanded="${shown}">${shown ? 'Hide' : 'See'} all fish</button></p></div>
    <div class="fishranks" id="fishranks" ${shown ? '' : 'hidden'}>${F.RANKS.map((r, i) => { const from = i === F.RANKS.length - 1 ? F.MAX_LEVEL : i * 10 + 1, to = i === F.RANKS.length - 1 ? '' : `–${i === F.RANKS.length - 2 ? 99 : i * 10 + 10}`;
      return `<div class="${i > L.rank ? 'locked' : i === L.rank ? 'now' : ''}">${F.fishSVG(i, { label: r.name })}<b lang="ja">${r.jp}</b><span class="small">${r.name}</span><span class="small muted">Lv ${from}${to}</span></div>`; }).join('')}</div>`;
}
function wireFishCard(el) {
  el?.querySelector('#ranksbtn')?.addEventListener('click', () => { const r = el.querySelector('#fishranks'); r.hidden = !r.hidden; el.querySelector('#ranksbtn').textContent = r.hidden ? 'See all fish' : 'Hide all fish'; el.querySelector('#ranksbtn').setAttribute('aria-expanded', !r.hidden); });
}
/** The header shows your current fish. */
function paintSeal() { const el = document.getElementById('seal'); if (el && S.data.kanji.length) el.innerHTML = F.fishSVG(F.levelInfo().rank, { label: '' }); }
/** Celebrate a new level (and a new fish every 10 levels). The level reached is remembered, so it only shows once. */
function checkLevel() {
  if (!S.data.kanji.length) return;
  const L = F.levelInfo(), g = S.state.games, was = +g.fishLevel || 0;
  if (!was) { g.fishLevel = L.level; S.save(); return paintSeal(); }
  if (L.level <= was) return;
  const grew = F.rankOf(L.level) > F.rankOf(was);
  g.fishLevel = L.level; S.save(); paintSeal();
  document.querySelector('.lvtoast')?.remove();
  const t = document.createElement('div'); t.className = 'lvtoast' + (grew ? ' grew' : ''); t.setAttribute('role', 'status');
  t.innerHTML = `${F.fishSVG(L.rank, { label: L.fish.name })}<div><b>Level up! Lv ${L.level}</b><span>${grew ? `You grew into a ${L.fish.name} (<span lang="ja">${L.fish.jp}</span>, ${L.fish.en})!` : `Keep going: ${L.nextFish ? `a ${L.nextFish.name} at Lv ${L.nextRankLevel}` : 'top of the sea'}.`}</span></div><button class="x" aria-label="Close">×</button>`;
  document.body.append(t); t.querySelector('.x').onclick = () => t.remove(); setTimeout(() => t.isConnected && t.classList.add('out'), grew ? 6000 : 3500); setTimeout(() => t.remove(), grew ? 6600 : 4100);
}

/* ---------- Flashcards (home page) ---------- */
function home(jump) {
  const due = S.dueCards().length, fresh = S.newCards().length, t = S.state.days[S.dayKey()] || { r: 0 };
  const known = data.kanji.filter(k => S.status(k.c) === 'known').length;
  const learning = data.kanji.filter(k => S.status(k.c) === 'learning').length, total = data.kanji.length;
  const q = S.state.quiz, cells = [], d = new Date(); d.setDate(d.getDate() - 7 * 25 - d.getDay());
  for (let i = 0; i < 7 * 26; i++, d.setDate(d.getDate() + 1)) {
    const n = S.state.days[S.dayKey(d)]?.r || 0;
    cells.push(`<i class="${d > new Date() ? 'future' : n ? n < 15 ? 'l1' : n < 50 ? 'l2' : 'l3' : ''}" title="${S.dayKey(d)}: ${n} reviews"></i>`);
  }
  const week = Array.from({ length: 7 }, (_, i) => {
    const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() + i + 1); const a = +x, b = a + 864e5;
    return [x.toLocaleDateString('en', { weekday: 'short' }), Object.entries(S.state.cards).filter(([id, c]) => data.by.has(id.slice(2)) && S.dueOf(c) >= a && S.dueOf(c) < b).length];
  });
  app.innerHTML = `<h1>Flashcards</h1>
  <div class="card fishcard" id="fishcard">${fishCard()}</div>
  <div class="stats">
    <div class="stat"><b id="st-due">${due}</b>reviews due</div><div class="stat"><b id="st-new">${fresh}</b>new kanji ready</div>
    <div class="stat"><b id="st-streak">${S.streak()}</b>day streak</div><div class="stat"><b id="st-done">${t.r}</b>reviews today</div>
    <div class="stat"><b>${q.total ? Math.round(q.right / q.total * 100) + '%' : '—'}</b>quiz accuracy</div>
  </div>
  <div class="row fc-tools"><button class="btn small" id="cstudy">Custom study</button><a class="btn small" href="#/settings?s=cards">Options</a><span class="small muted fc-legend"><span class="cnt-n">New</span> + <span class="cnt-l">Learning</span> + <span class="cnt-r">To review</span></span></div>
  <section id="fc" aria-label="Flashcards"></section>
  <div class="card row"><span class="muted small">More practice:</span>
    <a class="btn" href="#/challenge">Take a challenge</a><a class="btn" href="#/quiz">Take a quiz</a><a class="btn" href="#/games">Games</a><a class="btn" href="#/draw">Practice writing</a></div>
  <div class="card"><h2>Study set${S.studySets().length > 1 ? 's' : ''}: ${esc(S.setsLabel())} <a class="small" href="#/sets" style="font-weight:400;margin-left:.5rem">Change</a></h2>
    ${(() => { const ks = S.studyKanji(), p = S.progressOf(ks), shown = ks.filter(k => S.status(k.c) !== 'known').slice(0, 46); return `<div class="tiles setkanji">${shown.map(k => `<a class="tile sm ${S.status(k.c) === 'new' ? '' : S.status(k.c)}" lang="ja" href="${link(k.c)}">${esc(k.c)}</a>`).join('')}</div>
      <p class="small muted">${ks.length > shown.length ? `Showing ${shown.length} of ${ks.length} kanji not yet known. ` : ''}${p.known} known · ${p.learning} learning · ${p.fresh} not started. New flashcards come from here first.</p>`; })()}</div>
  <div class="card"><h2>All levels</h2>
    <div class="bar" role="img" aria-label="${known} known, ${learning} learning, of ${total}"><i class="a" style="width:${known / total * 100}%"></i><i class="b" style="width:${learning / total * 100}%"></i></div>
    <p class="small muted">${known} known (memory expected to last 3+ weeks) · ${learning} learning · ${total - known - learning} not started</p></div>
  <div class="grid2"><div class="card"><h2>Last 26 weeks</h2><div class="heat">${cells.join('')}</div></div>
  <div class="card"><h2>Coming up</h2>${week.map(([n, c]) => `<div class="row" style="justify-content:space-between"><span>${n}</span><span class="muted">${c} review${c === 1 ? '' : 's'}</span></div>`).join('')}</div></div>`;
  // Flashcards run inside the page; the numbers at the top follow along.
  const stats = () => {
    const set = (id, v) => { const e = app.querySelector(id); if (e) e.textContent = v; };
    const fc = app.querySelector('#fishcard'); if (fc) { fc.innerHTML = fishCard(); wireFishCard(fc); } checkLevel();
    set('#st-due', S.dueCards().length); set('#st-new', S.newCards().length); set('#st-streak', S.streak()); set('#st-done', (S.state.days[S.dayKey()] || { r: 0 }).r);
  };
  wireFishCard(app.querySelector('#fishcard'));
  app.querySelector('#cstudy').onclick = () => { customStudy(app.querySelector('#fc'), stats); app.querySelector('#fc').scrollIntoView({ block: 'nearest' }); };
  study(app.querySelector('#fc'), stats).then(() => { if (jump) app.querySelector('#fc')?.scrollIntoView({ block: 'start' }); });
}

/* ---------- Kanji page ---------- */
/* ---------- Kanji history ---------- */
const ago = ts => {
  const h = (Date.now() - ts) / 36e5;
  return h < 1 ? 'just now' : h < 24 ? `${Math.round(h)} h ago` : h < 48 ? 'yesterday' : h < 24 * 60 ? `${Math.round(h / 24)} days ago` : new Date(ts).toLocaleDateString();
};
const pct = (r, n) => n ? `${Math.round(r / n * 100)}%` : '—';
const rateBar = (r, n) => `<span class="rate" role="img" aria-label="${pct(r, n)} correct"><i style="width:${n ? r / n * 100 : 0}%"></i></span>`;
function historyCard(c) {
  const h = S.historyOf(c), rc = S.state.cards['r:' + c], wc = S.state.cards['w:' + c];
  const cardLine = (card, what) => !card ? '' : card.susp ? `<li>${what}: <b>suspended</b></li>` : !card.type ? (card.flag ? `<li>${what}: not started, ${S.FLAGS[card.flag][0].toLowerCase()} flag</li>` : '')
    : `<li>${what}: next review ${S.dueOf(card) <= Date.now() ? '<b>due now</b>' : 'in ' + S.span(S.dueOf(card) - Date.now())}${card.type === 2 ? `, interval ${daysText(card.ivl)}, ease ${Math.round((card.ease || 2.5) * 100)}%` : ', in learning steps'}${card.lapses ? `, forgotten ${card.lapses} time${card.lapses === 1 ? '' : 's'}` : ''}${card.flag ? `, ${S.FLAGS[card.flag][0].toLowerCase()} flag` : ''}${card.leech ? ', leech' : ''}</li>`;
  const susp = rc?.susp || wc?.susp;
  const cards = (rc?.type || wc?.type || susp || rc?.flag) ? `<ul class="small plain">${cardLine(rc, 'Reading card')}${cardLine(wc, 'Writing card')}</ul>${susp ? '<p><button class="btn small" id="unsusp">Unsuspend</button></p>' : ''}` : '<p class="small muted">Not in your flashcards yet.</p>';
  if (!h || !h.seen) return `<div class="card"><h2>Your history</h2><p class="muted">You haven't practised this kanji in any exercise yet.${h?.v ? ` You've opened this page ${h.v} time${h.v === 1 ? '' : 's'}.` : ''}</p>${cards}</div>`;
  const rows = Object.entries(S.MODES).filter(([m]) => h.x[m]).map(([m, name]) => { const [n, r] = h.x[m];
    return `<tr><td>${name}</td><td>${n}</td><td>${r}</td><td>${n - r}</td><td>${rateBar(r, n)} ${pct(r, n)}</td></tr>`; }).join('');
  return `<div class="card"><h2>Your history</h2>
    <div class="stats mini"><div class="stat"><b>${h.seen}</b>times practised</div><div class="stat"><b>${pct(h.right, h.seen)}</b>success rate</div>
      <div class="stat"><b>${ago(h.f)}</b>first practised</div><div class="stat"><b>${ago(h.t)}</b>last practised</div>${h.v ? `<div class="stat"><b>${h.v}</b>page views</div>` : ''}</div>
    <table class="hist"><thead><tr><th>Exercise</th><th>Seen</th><th>Right</th><th>Wrong</th><th>Success</th></tr></thead><tbody>${rows}</tbody></table>
    ${cards}
    <h3>Recent activity</h3><ol class="recent">${h.e.slice().reverse().slice(0, 10).map(([t, m, ok]) => `<li class="${ok ? 'ok' : 'no'}"><span aria-hidden="true">${ok ? '✓' : '✗'}</span> ${S.MODES[m]} <span class="muted small">${ago(t)}</span><span class="sr">${ok ? ', right' : ', wrong or with help'}</span></li>`).join('')}</ol>
    <p class="small muted">"Right" means answered without mistakes or help, such as hints or reveals.</p></div>`;
}

async function kanjiPage(c) {
  const k = data.by.get(c);
  if (!k) { app.innerHTML = `<h1 lang="ja">${esc(c)}</h1><p>This kanji isn't one of the JLPT kanji on this site.</p>`; return; }
  const me = token, [det, strokes, sents] = await Promise.all([S.load('details'), S.load('strokes'), S.load('sentences')]);
  if (me !== token) return;
  const d = det[c], i = data.kanji.indexOf(k), prev = data.kanji[i - 1], next = data.kanji[i + 1], st = S.status(c);
  S.viewed(c);
  const look = data.kanji.filter(o => o !== k).map(o => [o.c, o.k.filter(p => k.k.includes(p)).length / new Set([...o.k, ...k.k]).size || 0])
    .filter(x => x[1] >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, 10).map(x => x[0]);
  const hi = html => html.replaceAll(c, `<mark>${c}</mark>`);
  app.innerHTML = `<div class="card hero"><div id="box"></div><div>
      <p class="meanings">${esc(k.m.join(', '))}</p>${readings(k)}
      <p class="row"><span class="tag">${esc(k.lv || '')}</span>${data.setOf.get(k.c) ? `<a class="tag" href="#/sets/${data.setOf.get(k.c).id}">Set ${data.setOf.get(k.c).n}</a>` : ''}<span class="tag">${k.s} strokes</span>
        ${k.g ? `<span class="tag">${k.g <= 6 ? 'School grade ' + k.g : k.g === 8 ? 'Jōyō (secondary)' : 'Name kanji'}</span>` : ''}
        ${k.f ? `<span class="tag">Newspaper rank ${k.f}</span>` : ''}
        <span class="tag ${st === 'known' ? 'green' : st === 'learning' ? '' : 'red'}">${st === 'new' ? 'not started' : st}</span>
        ${S.isLearned(c) ? '<span class="tag green">✓ Learned</span>' : S.inStudy(c) ? '<span class="tag">In your study list</span>' : ''}</p>
      <p class="row"><button class="btn" id="anim">▶ Stroke order</button><a class="btn" href="#/draw/${encodeURIComponent(c)}">Practice writing</a>
        ${st === 'new' && !S.isLearned(c) ? '<button class="btn main" id="add">Add to flashcards</button>' : ''}</p>
      <p class="row">${S.isLearned(c)
        ? '<span class="muted small">Learned kanji are left out of every exercise and review.</span><button class="btn main" id="relearn">Re-add to my study list</button>'
        : `<button class="btn" id="instudy">${S.inStudy(c) ? 'Remove from my study list' : 'Add to my study list'}</button><button class="btn" id="learn" title="Hide it from every exercise and review until you re-add it">Mark as learned</button>`}</p>
      <p class="msg" id="kmsg" aria-live="polite"></p></div></div>
  <div class="card"><h2>Practise this kanji</h2><p class="row">${[['challenge', 'Challenge'], ['quiz', 'Quiz'], ['swim', 'Swim & Eat'], ['fishing', 'Fishing'], ['chase', 'Shark Chase'], ['match', 'Matching'], ['memory', 'Memory'], ['wordsearch', 'Word search'], ['crossword', 'Crossword']]
      .map(([p, t], i) => `<a class="btn ${i ? '' : 'main'}" href="#/${p}?k=${encodeURIComponent(c)}${p === 'challenge' ? '&go=1' : ''}">${t}</a>`).join('')}<a class="btn" href="#/draw/${encodeURIComponent(c)}">Practice writing</a></p>
    <p class="small muted">A challenge takes <span lang="ja">${esc(c)}</span> through random tests and games. The games use <span lang="ja">${esc(c)}</span> and kanji related to it (from its words, look-alikes and its study set).</p></div>
  ${d.p.length ? `<div class="card"><h2>Built from</h2><div class="chips">${d.p.map(chip).join('')}</div></div>` : ''}
  ${S.noteOf(c) ? `<div class="card"><h2>Your note</h2><p>${esc(S.noteOf(c)).replace(/\n/g, '<br>')}</p><p class="small muted">Edit it with Edit (E) on its flashcard.</p></div>` : ''}
  ${historyCard(c)}
  ${d.fam ? `<div class="card"><h2>Sound family: <span lang="ja">${esc(d.fam[0])} → ${esc(d.fam[1])}</span></h2>
     <p class="small muted">These share a part with this kanji and can also be read <span lang="ja">${esc(d.fam[1])}</span>.</p><div class="chips">${d.fam[2].map(chip).join('')}</div></div>` : ''}
  ${look.length ? `<div class="card"><h2>Easy to confuse with</h2><div class="chips">${look.map(chip).join('')}</div></div>` : ''}
  <div class="card"><h2>Words</h2>${d.w.length ? wordList(d.w) : '<p class="muted">No common words. This kanji is mostly used in names.</p>'}</div>
  <div class="card" id="sents"><div class="row" style="justify-content:space-between"><h2>Sentences</h2><button class="btn small" id="furi"></button></div>
    ${d.x.length ? '<p class="small muted">Select an underlined word for its meaning. Furigana is generated automatically and can be wrong.</p>' : '<p class="muted">No example sentences for this kanji.</p>'}
    ${d.x.map(id => { const s = sents[id], plain = s.j.map(t => typeof t === 'string' ? t : t[0].map(p => p[0]).join('')).join('');
      return `<div class="sent"><div class="jp" lang="ja">${s.j.map(t => typeof t === 'string' ? hi(esc(t)) : `<button data-gloss="${esc(`${t[1]}（${t[2]}）: ${t[3]}`)}">${hi(ruby(t[0]))}</button>`).join('')}${say(plain)}</div>
      <div>${esc(s.e)}</div><div class="gloss" aria-live="polite"></div></div>`; }).join('')}</div>
  <div class="row" style="justify-content:space-between">${prev ? `<a class="btn" lang="ja" href="${link(prev.c)}">← ${esc(prev.c)}</a>` : '<span></span>'}${next ? `<a class="btn" lang="ja" href="${link(next.c)}">${esc(next.c)} →</a>` : ''}</div>`;
  const svg = D.makeBox(`Stroke order for ${c}`); app.querySelector('#box').append(svg); D.drawStatic(svg, strokes[c], Pf.general().strokeNums !== 'off');
  app.querySelector('#anim').onclick = () => D.animate(svg, strokes[c]);
  app.querySelector('#add')?.addEventListener('click', () => { S.addToStudy(c); kanjiPage(c); });
  app.querySelector('#unsusp')?.addEventListener('click', () => { for (const x of ['r:', 'w:']) if (S.cardOf(x + c)?.susp) S.suspendCard(x + c); kanjiPage(c); });
  const after = t => { kanjiPage(c).then(() => S.tell(app.querySelector('#kmsg'), t, true)); };
  app.querySelector('#instudy')?.addEventListener('click', () => { const was = S.inStudy(c); was ? S.removeKanji(c) : S.addKanji(c); after(was ? 'Taken out of your study list.' : 'Added to your study list.'); });
  app.querySelector('#learn')?.addEventListener('click', () => { S.learn(c); after('Marked as learned. It won\'t come up again until you re-add it.'); });
  app.querySelector('#relearn')?.addEventListener('click', () => { S.addKanji(c); after('Back in your study list.'); });
  const box = app.querySelector('#sents'), furi = app.querySelector('#furi');
  const paint = () => { box.classList.toggle('hide-furi', !S.state.settings.furigana); furi.textContent = S.state.settings.furigana ? 'Hide furigana' : 'Show furigana'; };
  furi.onclick = () => { S.state.settings.furigana = !S.state.settings.furigana; S.save(); paint(); }; paint();
  box.onclick = e => { const b = e.target.closest('[data-gloss]'); if (!b) return;
    const s = b.closest('.sent'); s.querySelectorAll('.on').forEach(x => x.classList.remove('on')); b.classList.add('on'); s.querySelector('.gloss').textContent = b.dataset.gloss; };
}

/* ---------- Browse and search ---------- */
function browse() {
  const parts = [...new Set(data.kanji.flatMap(k => k.k))], count = p => data.kanji.filter(k => k.k.includes(p)).length;
  parts.sort((a, b) => count(b) - count(a));
  const sel = new Set(); let show = 'all', sort = 'freq';
  app.innerHTML = `<h1>Browse all kanji</h1><div class="card"><h2>Find by parts</h2><div class="tiles parts" id="parts"></div></div>
   <div class="card"><div class="row" style="margin-bottom:.9rem"><label>Show <select id="show" style="width:auto"><option value="all">all</option><option value="new">not started</option><option value="learning">learning</option><option value="known">known</option></select></label>
   <label>Sort by <select id="sort" style="width:auto"><option value="freq">most used</option><option value="s">stroke count</option></select></label><span class="muted" id="n"></span></div><div class="tiles" id="list"></div></div>`;
  const paint = () => {
    let l = data.kanji.filter(k => [...sel].every(p => k.k.includes(p)) && (show === 'all' || S.status(k.c) === show));
    const live = new Set(l.flatMap(k => k.k));
    if (sort === 's') l = [...l].sort((a, b) => a.s - b.s);
    app.querySelector('#list').innerHTML = l.map(k => tile(k.c)).join('') || '<p class="muted" style="grid-column:1/-1">Nothing matches.</p>';
    app.querySelector('#n').textContent = `${l.length} kanji`;
    app.querySelector('#parts').innerHTML = parts.map(p => `<button class="tile sm ${sel.has(p) ? 'sel' : ''}" lang="ja" data-p="${esc(p)}" aria-pressed="${sel.has(p)}" ${live.has(p) || sel.has(p) ? '' : 'disabled'}>${esc(p)}</button>`).join('');
  };
  app.querySelector('#parts').onclick = e => { const p = e.target.dataset.p; if (!p) return; sel.has(p) ? sel.delete(p) : sel.add(p); paint(); app.querySelector(`[data-p="${CSS.escape(p)}"]`)?.focus(); };
  app.querySelector('#show').onchange = e => { show = e.target.value; paint(); };
  app.querySelector('#sort').onchange = e => { sort = e.target.value; paint(); };
  paint();
}

export async function search(q) {
  q = q.trim(); const det = await S.load('details'), low = q.toLowerCase();
  const romaji = /^[a-z\-' ]+$/i.test(q), toH = s => wanakana.toHiragana(s.replace(/[.\-]/g, ''), { passRomaji: false });
  const kana = romaji ? S.typedKana(low) : toH(q), isKana = wanakana.isHiragana(kana);
  const word = new RegExp(`\\b${low.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), kanjiHits = [], words = new Map();
  for (const k of data.kanji) {
    let s = 0;
    if (q.includes(k.c)) s = 100;
    if (romaji) { if (k.m.some(m => m.toLowerCase() === low)) s = Math.max(s, 80); else if (k.m.some(m => word.test(m))) s = Math.max(s, 40); }
    if (isKana) { const rs = [...k.on, ...k.kun];
      if (rs.some(r => toH(r) === kana || toH(r.split('.')[0]) === kana)) s = Math.max(s, 70); }
    if (s) kanjiHits.push([s, k]);
    for (const w of det[k.c].w) {
      if (words.has(w.w)) continue;
      let t = 0;
      if (w.w === q) t = 100; else if (!romaji && !wanakana.isKana(q) && w.w.includes(q)) t = 60;
      if (isKana && toH(w.r) === kana) t = Math.max(t, 90); else if (isKana && kana.length > 1 && toH(w.r).startsWith(kana)) t = Math.max(t, 45);
      if (romaji && low.length > 1 && w.g.some(g => word.test(g))) t = Math.max(t, 50);
      if (t) words.set(w.w, [t + w.c * 5, w]);
    }
  }
  const order = l => l.sort((a, b) => b[0] - a[0]).map(x => x[1]);
  return { kanji: order(kanjiHits).slice(0, 60), words: order([...words.values()]).slice(0, 40) };
}
async function searchPage(q) {
  qInput.value = q; const me = token, r = await search(q); if (me !== token) return;
  app.innerHTML = `<h1>Results for “${esc(q)}”</h1>
   <div class="card"><h2>Kanji (${r.kanji.length})</h2>${r.kanji.length ? `<div class="chips">${r.kanji.map(k => chip(k.c)).join('')}</div>` : `<p class="muted">No kanji match.</p>`}</div>
   <div class="card"><h2>Words (${r.words.length})</h2>${r.words.length ? wordList(r.words) : '<p class="muted">No words match.</p>'}</div>`;
}

/* ---------- Drawing ---------- */
async function drawPage(c) {
  const me = token, strokes = await S.load('strokes'); if (me !== token) return;
  // "Next kanji" picks from your study sets.
  const pool = G.poolFor('study');
  const pick = () => pool[Math.random() * pool.length | 0].c;
  if (!data.by.has(c)) c = pick();
  const k = data.by.get(c); let guide = true;
  app.innerHTML = `<div class="stage"><h1>Practice writing</h1><p class="meanings">${esc(k.m.slice(0, 3).join(', '))}</p><p class="muted" lang="ja">${esc([...k.on.map(S.kana), ...k.kun].slice(0, 5).join('、'))}</p>
    <div id="box"></div><p class="msg" id="msg" aria-live="polite"></p>
    <div class="row" style="justify-content:center"><button class="btn" id="guide" aria-pressed="true">Show outline</button><button class="btn" id="hint">Hint</button>
    <button class="btn" id="watch">Watch</button><button class="btn" id="again">Start over</button><button class="btn main" id="next">Next kanji</button></div>
    <p class="small"><a href="${link(c)}">Open the page for <span lang="ja">${esc(c)}</span></a></p></div>`;
  const svg = D.makeBox('Drawing area'); app.querySelector('#box').append(svg);
  const msg = app.querySelector('#msg'), begin = () => D.practice(svg, strokes[c], { guide, onMessage: (t, ok) => S.tell(msg, t, ok), onDone: r => S.record(c, 'draw', !r.mistakes && !r.hints) });
  let p = begin();
  app.querySelector('#guide').onclick = e => { guide = !guide; e.target.setAttribute('aria-pressed', guide); p = begin(); };
  app.querySelector('#hint').onclick = () => p.hint();
  app.querySelector('#again').onclick = () => p = begin();
  app.querySelector('#watch').onclick = async () => { await D.animate(svg, strokes[c]); if (svg.isConnected) p = begin(); };
  app.querySelector('#next').onclick = () => { let n; do n = pick(); while (n === c && pool.length > 1); location.hash = `#/draw/${encodeURIComponent(n)}`; };
}

/* ---------- Flashcards ---------- */
// Works like Anki's review screen: Edit on the left, More on the right, the same shortcuts.
let prevCard = null;
const TYPES = ['New', 'Learning', 'Review', 'Relearning'];
const daysText = d => d < 30 ? `${d} d` : d < 365 ? `${+(d / 30).toFixed(1)} mo` : `${+(d / 365).toFixed(1)} y`;
const when = t => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
function cardInfo(id) {
  const c = S.cardOf(id), k = data.by.get(id.slice(2));
  if (!c || !c.type) return `<p class="muted">This card hasn't been studied yet.</p>`;
  const log = c.log || [], time = log.reduce((s, x) => s + (x[4] || 0), 0), first = log[0]?.[0];
  const rows = [['Kanji', `<span lang="ja">${esc(k.c)}</span> ${esc(k.m[0])}`], ['Card', id[0] === 'r' ? 'Read it (meaning and reading)' : 'Write it from memory'],
    ['Added', c.addedAt ? when(c.addedAt) : '—'], ['First review', first ? when(first) : '—'], ['Latest review', c.lastAt ? when(c.lastAt) : '—'],
    ['Due', c.susp ? 'Suspended' : S.dueOf(c) <= Date.now() ? 'Now' : when(S.dueOf(c))], ['Interval', c.type === 2 ? daysText(c.ivl) : 'In learning steps'],
    ['Ease', `${Math.round((c.ease || 2.5) * 100)}%`], ['Reviews', c.reps || 0], ['Lapses', c.lapses || 0],
    ['Average time', log.length ? `${(time / log.length / 1000).toFixed(1)} s` : '—'], ['Total time', `${Math.round(time / 1000)} s`],
    ['Card type', TYPES[c.type]], ...(c.flag ? [['Flag', S.FLAGS[c.flag][0]]] : []), ...(c.leech ? [['Leech', 'Yes']] : [])];
  return `<table class="info"><tbody>${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</tbody></table>
    ${log.length ? `<h3>Review history</h3><table class="info log"><thead><tr><th>Date</th><th>Type</th><th>Rating</th><th>Interval</th><th>Time</th></tr></thead><tbody>
    ${log.slice().reverse().map(([t, g, ivl, ty, ms]) => `<tr><td>${when(t)}</td><td>${['Learn', 'Learn', 'Review', 'Relearn'][ty] || ''}</td><td class="g${g}">${['', 'Again', 'Hard', 'Good', 'Easy'][g]}</td>
      <td>${ivl > 0 ? daysText(ivl) : S.span(-ivl * 60e3)}</td><td>${ms ? (ms / 1000).toFixed(1) + ' s' : '—'}</td></tr>`).join('')}</tbody></table>` : ''}`;
}
/** practice: { ids, label } runs a custom study session that doesn't change any due dates. */
async function study(root, onChange = () => {}, practice = null) {
  const me = token, [det, strokes] = await Promise.all([S.load('details'), S.load('strokes')]); if (me !== token) return;
  let done = 0, auto = false, timers = [], voice = null, recorder = null;
  const list = practice ? [...practice.ids] : null;
  const stop = () => { timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; };
  const show = (forceId, flash, reflip) => {
    if (me !== token || !root.isConnected) return stop();
    stop(); keys = null;
    const id = forceId || (practice ? list[0] : S.nextCardId());
    if (!id) {
      onChange();
      root.innerHTML = practice
        ? `<div class="stage card"><h2>Practice done</h2><p>${done} card${done === 1 ? '' : 's'} practised. Due dates weren't changed.</p><button class="btn main" id="back">Back to flashcards</button></div>`
        : `<div class="stage card"><h2>${done ? 'All done for now' : 'Nothing due right now'}</h2>${done ? `<p>${done} card${done === 1 ? '' : 's'} this session.</p>` : '<p class="muted">Reviews come back when they\'re due.</p>'}${S.unstarted().length
          ? '<p class="muted">Want more? Use Custom study to raise today\'s limits or practise ahead, or add a kanji from its page.</p>'
          : `<p class="muted">You've started every kanji in your study sets (${esc(S.setsLabel())}). Add more sets to get new kanji.</p>`}
          <p class="row" style="justify-content:center"><button class="btn" data-cs>Custom study</button>${S.unstarted().length ? '<a class="btn" href="#/settings?s=cards">Options</a>' : '<a class="btn" href="#/sets">Choose study sets</a>'}</p>
          ${S.undoLabel() ? `<p class="small"><button class="linkbtn" id="undo">↶ Undo ${esc(S.undoLabel().toLowerCase())} <kbd>Ctrl+Z</kbd></button></p>` : ''}</div>`;
      root.querySelector('#back')?.addEventListener('click', () => study(root, onChange));
      root.querySelector('[data-cs]')?.addEventListener('click', () => customStudy(root, onChange));
      root.querySelector('#undo')?.addEventListener('click', doUndo);
      keys = e => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !practice ? (doUndo(), true) : false; keys.mods = true;
      return;
    }
    const c = id.slice(2), k = data.by.get(c), write = id[0] === 'w', card = S.cardOf(id), type = card?.type || 0, cfg = S.srs();
    const q = practice ? null : S.queue(), fl = card?.flag ? S.FLAGS[card.flag] : null, note = S.noteOf(c);
    const counts = practice ? `<span>${esc(practice.label)} · ${list.length} left</span>`
      : `<span class="cnt-n ${!type ? 'cur' : ''}" title="New">${q.neu.length}</span> + <span class="cnt-l ${type === 1 || type === 3 ? 'cur' : ''}" title="Learning">${q.learnToday}</span> + <span class="cnt-r ${type === 2 ? 'cur' : ''}" title="To review">${q.review.length}</span>`;
    const started = Date.now();
    root.innerHTML = `<div class="stage card fc" data-flag="${card?.flag || 0}" style="${fl ? `--flag:${fl[1]}` : ''}">
      <div class="fc-top"><span class="row" style="gap:.35rem"><span class="tag ${!type ? 'red' : ''}">${practice ? 'Practice' : TYPES[type]} · ${write ? 'write it' : 'read it'}</span>
        ${fl ? `<span class="tag" style="background:color-mix(in srgb, ${fl[1]} 18%, var(--card));color:${fl[1]}">⚑ ${fl[0]}</span>` : ''}${S.isMarked(c) ? '<span class="tag" title="Marked">★ Marked</span>' : ''}${card?.leech ? '<span class="tag red">Leech</span>' : ''}${card?.susp ? '<span class="tag">Suspended</span>' : ''}</span>
        <span class="row" style="gap:.5rem">${auto ? '<span class="tag green">Auto advance</span>' : ''}<span class="muted small fc-timer" id="timer" ${cfg.showTimer === 'on' ? '' : 'hidden'}>0:00</span></span></div>
      ${write ? `<p class="big en">${esc(k.m.slice(0, 3).join(', '))}</p><p lang="ja" class="muted">${esc([...k.on.map(S.kana), ...k.kun].slice(0, 4).join('、'))}</p><div id="box"></div><p class="msg" id="msg" aria-live="polite"></p>`
        : `<p class="big" lang="ja">${esc(c)}</p><p class="muted">What does it mean, and how is it read?</p>`}
      <div id="back"></div>
      <div class="fc-bar">
        <button class="btn small" id="edit" title="Your own note for this kanji (E)">Edit</button>
        <div class="fc-mid"><div id="ans"><button class="btn main" id="flip">Show answer <kbd>Space</kbd></button></div>
          <div class="fc-counts small" aria-label="Cards left: new, learning, to review">${counts}</div></div>
        <div class="fc-more"><button class="btn small" id="more" aria-haspopup="true" aria-expanded="false">More ▾</button><div class="fc-menu" id="menu" hidden></div></div>
      </div>
      <div id="panel"></div><p class="msg" id="fcmsg" aria-live="polite"></p>
      ${!practice && S.undoLabel() ? `<p class="small"><button class="linkbtn" id="undo">↶ Undo ${esc(S.undoLabel().toLowerCase())} <kbd>Ctrl+Z</kbd></button></p>` : ''}
    </div>`;
    const $ = s => root.querySelector(s), panel = $('#panel');
    if (flash) S.tell($('#fcmsg'), flash, true);
    // Timer
    const tick = () => { const s = Math.min(+cfg.maxAnswerSecs || 60, Math.floor((Date.now() - started) / 1000)); $('#timer') && ($('#timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); };
    if (cfg.showTimer === 'on') timers.push(setInterval(tick, 1000));
    let svg, flipped = false, answeredAt = 0;
    if (write) { const msg = $('#msg'); svg = D.makeBox('Drawing area'); $('#box').append(svg);
      D.practice(svg, strokes[c], { guide: false, onMessage: (t, ok) => S.tell(msg, t, ok), onDone: () => flip() }); }
    const word = () => det[c]?.w?.[0]?.w || c;
    // After a menu action: the same card again (keeping the answer shown) or the next card.
    const after = (text, again) => show(again ? id : undefined, text, again && flipped);
    const grade = g => {
      if (!flipped) return;
      const ms = (answeredAt || Date.now()) - started; prevCard = id; done++;
      if (practice) { list.shift(); if (g === 1) list.push(id); S.record(c, write ? 'write' : 'flash', g > 1); }
      else S.review(id, g, ms);
      onChange(); show();
    };
    function flip() {
      if (flipped) return; flipped = true; answeredAt = Date.now();
      if (cfg.stopTimer === 'on') stop();
      const labels = practice ? null : S.previewLabels(id);
      $('#back').innerHTML = `<p class="meanings">${esc(k.m.join(', '))}</p>
        <div style="text-align:left">${readings(k)}${wordList(det[c].w.slice(0, 3))}</div>
        ${note ? `<div class="fc-note"><b>Your note</b><p>${esc(note).replace(/\n/g, '<br>')}</p></div>` : ''}
        <p class="small"><a href="${link(c)}">Full page</a></p>`;
      $('#ans').innerHTML = `<div class="grades">${['Again', 'Hard', 'Good', 'Easy'].map((n, i) => `<button class="btn g${i + 1}" data-g="${i + 1}"><small>${labels ? labels[i + 1] : practice ? (i ? 'done' : 'again') : ''}</small>${n} <kbd>${i + 1}</kbd></button>`).join('')}</div>`;
      if (svg) { svg.onpointerdown = null; $('#msg').textContent = ''; D.drawStatic(svg, strokes[c], true); svg.style.width = '11rem'; }
      $('.grades').scrollIntoView({ block: 'nearest' });
      root.querySelectorAll('[data-g]').forEach(b => b.onclick = () => grade(+b.dataset.g));
      if (cfg.autoAudio === 'on') S.speak(word());
      if (auto && +cfg.autoA > 0) timers.push(setTimeout(() => {
        if (cfg.autoAAction === 'bury' && !practice) { S.buryCard(id); after('Buried until tomorrow (auto advance).'); } else grade({ again: 1, hard: 2, good: 3 }[cfg.autoAAction] || 3);
      }, +cfg.autoA * 1000));
    }
    if (auto && +cfg.autoQ > 0) timers.push(setTimeout(flip, +cfg.autoQ * 1000));
    // Panels: edit note, card info, set due date, confirm
    const open = html => { panel.innerHTML = `<div class="fc-panel">${html}</div>`; return panel.firstChild; };
    const edit = () => { const p = open(`<label for="nt"><b>Your note</b> <span class="muted small">shown on the answer side and on the kanji's page</span></label><textarea id="nt" rows="3" maxlength="2000">${esc(S.noteOf(c))}</textarea>
      <p class="row"><button class="btn main small" id="nsave">Save</button><button class="btn small" id="ncancel">Cancel</button></p>`);
      const t = p.querySelector('textarea'); t.focus();
      p.querySelector('#nsave').onclick = () => { S.setNote(c, t.value); after('Note saved.', true); };
      p.querySelector('#ncancel').onclick = () => panel.innerHTML = '';
      t.onkeydown = e => { if (e.key === 'Escape') panel.innerHTML = ''; if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) p.querySelector('#nsave').click(); }; };
    const info = which => { if (!which) return S.tell($('#fcmsg'), 'No previous card in this session yet.', false);
      open(`<div class="row" style="justify-content:space-between"><b>${which === id ? 'Card info' : 'Previous card info'}</b><button class="btn small" id="iclose">Close</button></div>${cardInfo(which)}`).querySelector('#iclose').onclick = () => panel.innerHTML = ''; };
    const due = () => { const p = open(`<label for="dd"><b>Set due date</b></label><p class="small muted">0 = today, 1 = tomorrow, 3-7 = a random day 3 to 7 days away. Add ! to also set the interval (for example 30!).</p>
      <p class="row"><input id="dd" type="text" value="1" style="max-width:8rem" autocomplete="off"><button class="btn main small" id="dok">Set</button><button class="btn small" id="dcancel">Cancel</button></p><p class="msg" id="dmsg"></p>`);
      const i = p.querySelector('#dd'); i.select();
      const ok = () => { if (S.setDue(id, i.value)) after('Due date set.'); else S.tell(p.querySelector('#dmsg'), 'Type a number of days, like 0, 3, 3-7 or 30!', false); };
      p.querySelector('#dok').onclick = ok; p.querySelector('#dcancel').onclick = () => panel.innerHTML = '';
      i.onkeydown = e => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') panel.innerHTML = ''; }; };
    const confirmIt = (text, yes) => { const p = open(`<p>${text}</p><p class="row"><button class="btn danger small" id="yes">Yes</button><button class="btn small" id="no">Cancel</button></p>`);
      p.querySelector('#yes').onclick = yes; p.querySelector('#no').onclick = () => panel.innerHTML = ''; p.querySelector('#yes').focus(); };
    // Own voice, like Anki's Record Own Voice
    const record = async () => {
      if (recorder) { recorder.stop(); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), chunks = [];
        recorder = new MediaRecorder(stream); recorder.ondataavailable = e => chunks.push(e.data);
        recorder.onstop = () => { stream.getTracks().forEach(t => t.stop()); if (voice) URL.revokeObjectURL(voice); voice = URL.createObjectURL(new Blob(chunks)); recorder = null; panel.innerHTML = ''; S.tell($('#fcmsg'), 'Recorded. Press V to hear it.', true); };
        recorder.start();
        open('<p><b>● Recording…</b> say the reading, then stop.</p><p class="row"><button class="btn main small" id="rstop">Stop <kbd>Shift+V</kbd></button></p>').querySelector('#rstop').onclick = () => recorder?.stop();
      } catch { S.tell($('#fcmsg'), 'The microphone could not be used. Check the browser\'s permission for it.', false); }
    };
    const replay = () => voice ? new Audio(voice).play() : S.tell($('#fcmsg'), 'Nothing recorded yet. Press Shift+V to record your voice.', false);
    const toggleAuto = () => { auto = !auto;
      if (auto && !(+cfg.autoQ > 0) && !(+cfg.autoA > 0)) { auto = false; return S.tell($('#fcmsg'), 'Set how many seconds to show the question and answer first (Options → Auto advance).', false); }
      after(auto ? 'Auto advance on.' : 'Auto advance off.', true); };
    const learned = () => confirmIt('Mark this kanji as learned? It won\'t come up in any exercise or review until you re-add it.', () => { S.learn(c); onChange(); after('Marked as learned.'); });
    // More menu (Anki's items, in the same order)
    const ITEMS = [
      ['flags'],
      ['Bury card', '-', () => { S.buryCard(id); after('Card buried until tomorrow.'); }],
      ['Bury note', '=', () => { S.buryNote(id); after('Both cards of this kanji are buried until tomorrow.'); }],
      ['Reset card…', 'Ctrl+Alt+N', () => confirmIt('Reset this card to a new card? Its interval and ease are cleared (you can undo).', () => { S.resetCard(id); after('Card reset to new.'); })],
      ['Set due date…', 'Ctrl+Shift+D', due],
      [card?.susp ? 'Unsuspend card' : 'Suspend card', '@', () => { S.suspendCard(id); after(card?.susp ? 'Card unsuspended.' : 'Card suspended. It won\'t come up until you unsuspend it (from its kanji page).'); }],
      ['Options', 'O', () => { location.hash = '#/settings?s=cards'; }],
      ['Card info', 'I', () => info(id)],
      ['Previous card info', 'Ctrl+Alt+I', () => info(prevCard)],
      ['-'],
      [S.isMarked(c) ? 'Unmark note' : 'Mark note', '*', () => { S.toggleMark(id); after(S.isMarked(c) ? 'Marked.' : 'Unmarked.', true); }],
      ['Bury note', null],
      [card?.susp ? 'Unsuspend note' : 'Suspend note', '!', () => { S.suspendNote(id); after(card?.susp ? 'Both cards unsuspended.' : 'Both cards of this kanji are suspended.'); }],
      ['Mark as learned…', 'Ctrl+Delete', learned],
      ['-'],
      ['Replay audio', 'R', () => S.speak(word())],
      ['Record own voice', 'Shift+V', record],
      ['Replay own voice', 'V', replay],
      [auto ? 'Stop auto advance' : 'Auto advance', 'Shift+A', toggleAuto],
      ['-'],
      [S.undoLabel() && !practice ? `Undo ${S.undoLabel().toLowerCase()}` : 'Undo', 'Ctrl+Z', doUndo],
    ].filter(x => x[1] !== null);
    const menu = $('#menu'), moreBtn = $('#more');
    const closeMenu = () => { menu.hidden = true; moreBtn.setAttribute('aria-expanded', 'false'); };
    menu.innerHTML = ITEMS.map((x, i) => x[0] === 'flags'
      ? `<div class="fc-flags" role="group" aria-label="Flag card"><span class="small muted">Flag</span>${S.FLAGS.slice(1).map(([n, col], f) => `<button class="fc-flag ${card?.flag === f + 1 ? 'on' : ''}" data-flag="${f + 1}" style="--c:${col}" title="${n} (Ctrl+${f + 1})" aria-label="${n} flag"></button>`).join('')}</div>`
      : x[0] === '-' ? '<hr>' : `<button data-i="${i}" ${x[0].startsWith('Undo') && (practice || !S.undoLabel()) ? 'disabled' : ''}><span>${x[0]}</span><kbd>${x[1]}</kbd></button>`).join('');
    moreBtn.onclick = e => { e.stopPropagation(); menu.hidden = !menu.hidden; moreBtn.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) menu.querySelector('button:not([disabled])')?.focus(); };
    menu.onclick = e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); closeMenu();
      if (b.dataset.flag) { const f = +b.dataset.flag; S.flag(id, f); after(S.cardOf(id).flag ? `${S.FLAGS[f][0]} flag.` : 'Flag removed.', true); } else ITEMS[+b.dataset.i][2](); };
    menu.onkeydown = e => { if (e.key === 'Escape') { closeMenu(); moreBtn.focus(); } };
    root.onclick = e => { if (!e.target.closest('.fc-more')) closeMenu(); };
    $('#flip').onclick = flip; $('#edit').onclick = edit; $('#undo')?.addEventListener('click', doUndo);
    // Shortcuts, the same as Anki's
    keys = e => {
      // Shift+1, Shift+2 and Shift+8 are !, @ and * (some keyboards report the digit instead).
      const key = e.shiftKey && /^\d$/.test(e.key) && { Digit1: '!', Digit2: '@', Digit8: '*' }[e.code] || e.key, low = key.length === 1 ? key.toLowerCase() : key, ctrl = e.ctrlKey || e.metaKey, alt = e.altKey;
      if (ctrl && !alt && low === 'z') return doUndo(), true;
      if (ctrl && !alt && !e.shiftKey && /^[0-7]$/.test(key)) { const f = +key || card?.flag || 0; if (f) { S.flag(id, f); after(S.cardOf(id).flag ? `${S.FLAGS[f][0]} flag.` : 'Flag removed.', true); } return true; }
      if (ctrl && alt && low === 'n') return ITEMS.find(x => x[1] === 'Ctrl+Alt+N')[2](), true;
      if (ctrl && e.shiftKey && low === 'd') return due(), true;
      if (ctrl && alt && low === 'i') return info(prevCard), true;
      if (ctrl && key === 'Delete') return learned(), true;
      if (ctrl || alt) return false;
      const byKey = { '-': 0, '=': 0, '@': 0, '!': 0, '*': 0 };
      if (key in byKey) { ITEMS.find(x => x[1] === key)[2](); return true; }
      if (e.shiftKey && low === 'v') return record(), true;
      if (e.shiftKey && low === 'a') return toggleAuto(), true;
      if (e.shiftKey) return false;
      if (low === 'r') return S.speak(word()), true;
      if (low === 'v') return replay(), true;
      if (low === 'i') return info(id), true;
      if (low === 'o') return location.hash = '#/settings?s=cards', true;
      if (low === 'e') return edit(), true;
      if (key === 'Escape') { closeMenu(); panel.innerHTML = ''; return true; }
      if (!flipped) { if (key === ' ' || key === 'Enter') return flip(), true; return false; }
      if (/^[1-4]$/.test(key)) return grade(+key), true;
      if (key === ' ' || key === 'Enter') return grade(3), true;
      return false;
    };
    keys.mods = true;
    if (reflip) flip();
  };
  function doUndo() {
    if (practice) return;
    const u = S.undo(); if (!u) return;
    if (u.what === 'Review') done = Math.max(0, done - 1);
    onChange(); show(u.id, `Undone: ${u.what.toLowerCase()}.`);
  }
  show();
}

/* ---------- Custom study (like Anki's) ---------- */
function customStudy(root, onChange) {
  const left = S.unstarted().length, today = S.today();
  const OPTS = [['new', 'Increase today\'s new card limit'], ['rev', 'Increase today\'s review card limit'], ['forgotten', 'Review forgotten cards'], ['ahead', 'Review ahead'], ['preview', 'Preview new cards'], ['state', 'Study by card state or tag']];
  root.innerHTML = `<div class="stage card cs"><h2>Custom study</h2>
    <div class="cs-opts" role="radiogroup">${OPTS.map(([v, t], i) => `<label><input type="radio" name="cs" value="${v}" ${i ? '' : 'checked'}> ${t}</label>`).join('')}</div>
    <div class="cs-box" id="csbox"></div>
    <p class="small muted" id="csnote"></p>
    <p class="row" style="justify-content:center"><button class="btn main" id="csok">OK</button><button class="btn" id="cscancel">Cancel</button></p><p class="msg" id="csmsg" aria-live="polite"></p></div>`;
  const $ = s => root.querySelector(s), FL = S.FLAGS.slice(1).map(([n], i) => [String(i + 1), `${n} flag`]);
  const STATES = [['any', 'Flagged cards (any flag)'], ...FL, ['marked', 'Marked notes'], ['leech', 'Leeches'], ['suspended', 'Suspended cards'], ['learning', 'Cards in learning'], ['review', 'Review cards, random order'], ['all', 'All started cards, random order']];
  const paint = () => {
    const v = root.querySelector('[name=cs]:checked').value, num = (label, val, unit) => `<label>${label} <input type="number" id="csn" min="1" max="9999" value="${val}" inputmode="numeric" style="width:6rem"> ${unit}</label>`;
    $('#csbox').innerHTML = {
      new: `<p class="small muted">Not started in your study list: ${left}. Added today: ${today.xn || 0}.</p>${num('Increase today\'s new card limit by', 10, 'cards')}`,
      rev: `<p class="small muted">Added today: ${today.xr || 0}.</p>${num('Increase today\'s review limit by', 50, 'cards')}`,
      forgotten: num('Review cards forgotten in the last', 1, 'days'),
      ahead: num('Review ahead by', 1, 'days'),
      preview: num('Preview', 10, 'new cards'),
      state: `${num('Select', 100, 'cards')}<label>from <select id="css">${STATES.map(([a, b]) => `<option value="${a}">${b}</option>`).join('')}</select></label>`,
    }[v];
    $('#csnote').textContent = v === 'new' || v === 'rev' ? 'The extra cards are added to today\'s normal flashcards.' : 'This is practice: your answers don\'t change when cards are due.';
  };
  root.querySelectorAll('[name=cs]').forEach(r => r.onchange = paint); paint();
  $('#cscancel').onclick = () => study(root, onChange);
  $('#csok').onclick = () => {
    const v = root.querySelector('[name=cs]:checked').value, n = Math.max(1, Math.min(9999, Math.round(+$('#csn').value) || 1));
    if (v === 'new' || v === 'rev') { S.extendLimit(v === 'new' ? 'new' : 'rev', n); onChange(); return study(root, onChange); }
    const kind = v === 'state' ? (/^\d$|^any$/.test($('#css').value) ? 'flag' : $('#css').value) : v, ids = S.customCards(kind, n, $('#css')?.value);
    if (!ids.length) return S.tell($('#csmsg'), 'No cards match that.', false);
    const label = { forgotten: 'Forgotten cards', ahead: 'Review ahead', preview: 'Preview new' }[v] || STATES.find(x => x[0] === $('#css').value)[1];
    study(root, onChange, { ids, label });
  };
}

/* ---------- Quiz ---------- */
export function makeQuestion(type, k, det) {
  // Wrong answers come from the same level, so an N1 quiz only shows N1 kanji and words.
  const others = S.shuffle(data.kanji.filter(o => o !== k && o.lv === k.lv));
  const uniq = (answer, list) => { const out = []; for (const x of list) if (x && x !== answer && !out.includes(x)) { out.push(x); if (out.length === 3) break; } return S.shuffle([answer, ...out]); };
  const overlap = o => o.k.filter(p => k.k.includes(p)).length;
  const meaning = o => o.m.slice(0, 2).join(', '), clash = o => o.m.some(m => k.m.includes(m));
  if (type === 'meaning') return { prompt: k.c, cls: 'big', ask: 'What does this kanji mean?', answer: meaning(k), choices: uniq(meaning(k), others.filter(o => !clash(o)).map(meaning)) };
  if (type === 'kanji') return { prompt: k.m.slice(0, 3).join(', '), cls: 'big en', ask: 'Which kanji is it?', answer: k.c, jp: true,
    choices: uniq(k.c, others.filter(o => !clash(o)).sort((a, b) => overlap(b) - overlap(a)).slice(0, 6).sort(() => Math.random() - .5).map(o => o.c)) };
  const ws = S.gameWords(k.c, det); if (!ws.length) return makeQuestion('meaning', k, det);
  const w = ws[Math.random() * Math.min(5, ws.length) | 0];
  const all = others.slice(0, 250).flatMap(o => det[o.c].w).filter(x => x.w !== w.w && x.w.length === w.w.length).map(x => x.r);
  const near = r => (r[0] === w.r[0]) + (r.slice(-2) === w.r.slice(-2)) * 2 - Math.abs(r.length - w.r.length) * 0.5;
  return { prompt: w.w, cls: 'big word', jpPrompt: true, ask: `How is this read? (${w.g[0]})`, answer: w.r, jp: true, choices: uniq(w.r, all.sort((a, b) => near(b) - near(a))) };
}
async function quiz() {
  const me = token, det = await S.load('details'); if (me !== token) return;
  const studying = data.kanji.filter(k => S.status(k.c) !== 'new');
  app.innerHTML = `<div class="stage card" style="text-align:left"><h1>Quiz</h1>
    <div class="field"><label for="qt">Question type</label><select id="qt"><option value="mix">Mixed</option><option value="meaning">Meaning</option><option value="reading">Word reading</option><option value="kanji">Pick the kanji</option></select></div>
    ${G.poolSelect(4, 'qp')}
    ${G.countField('Questions', S.countDefault('quiz'), 200, 1)}
    <p><button class="btn main" id="go">Start</button></p></div>`;
  app.querySelector('#go').onclick = () => {
    const v = id => app.querySelector(id).value, type = v('#qt'), p = v('#qp');
    const pool = G.poolFor(p);
    const n = G.readCount(app, S.countDefault('quiz'), 200, 1);
    // A set smaller than the question count goes round again, never asking the same kanji twice in a row.
    let list = [];
    while (list.length < n) { let round = S.shuffle(pool); if (round.length > 1 && round[0] === list.at(-1)) round.push(round.shift()); list.push(...round); }
    list.length = n;
    // From a kanji's page: that kanji every third question (starting with it), related kanji in between.
    if (pool.focus) { const f = pool[0], rest = list.filter(k => k !== f); for (let j = 0; j < n; j++) list[j] = j % 3 === 0 || !rest.length ? f : rest.shift(); }
    // qs: the questions asked, so "Redo" asks exactly the same ones again (answers in a new order). wrongQ: the ones answered wrong.
    let missed = [], i = 0, right = 0, qs = [], wrongQ = [];
    const again = (L, Q) => { list = L; qs = Q.map(q => ({ ...q, choices: S.shuffle(q.choices) })); missed = []; wrongQ = []; i = right = 0; ask(); };
    const ask = () => {
      if (me !== token) return;
      if (i === list.length) { keys = null; app.innerHTML = `<div class="stage card"><h1>${right} of ${list.length} correct</h1>${missed.length ? `<p>Worth another look:</p><div class="tiles">${missed.map(c => tile(c)).join('')}</div>` : '<p>No mistakes.</p>'}
        <p class="row" style="justify-content:center"><button class="btn" id="redo">Redo this quiz</button>${wrongQ.length ? `<button class="btn" id="redomiss">Redo the ${wrongQ.length} I got wrong</button>` : ''}<a class="btn main" href="#/quiz" id="more">New quiz</a></p></div>`;
        app.querySelector('#more').onclick = e => { e.preventDefault(); route(); };
        const same = [list.slice(), qs.slice()], wrong = S.shuffle(wrongQ.map(j => [list[j], qs[j]]));
        app.querySelector('#redo').onclick = () => again(...same);
        app.querySelector('#redomiss')?.addEventListener('click', () => again(wrong.map(x => x[0]), wrong.map(x => x[1])));
        return; }
      const k = list[i], q = qs[i] ??= makeQuestion(type === 'mix' ? ['meaning', 'reading', 'kanji'][Math.random() * 3 | 0] : type, k, det); let answered = false;
      app.innerHTML = `<div class="stage card"><p class="muted small">${i + 1} of ${list.length} · ${right} correct</p><p class="${q.cls}" ${q.cls === 'big en' ? '' : 'lang="ja"'}>${esc(q.prompt)}</p><p>${esc(q.ask)}</p>
        <div class="choices ${q.jp ? 'jp' : ''}">${q.choices.map((c, n) => `<button class="btn" data-n="${n}"><kbd class="key" aria-hidden="true">${n + 1}</kbd><span ${q.jp ? 'lang="ja"' : ''}>${esc(c)}</span></button>`).join('')}</div>
        <p class="small muted keys-tip">Press <kbd>1</kbd>–<kbd>${q.choices.length}</kbd> to pick an answer.</p><div id="after" aria-live="polite"></div></div>`;
      const btns = [...app.querySelectorAll('[data-n]')];
      const answer = n => {
        if (answered || !btns[n]) return; answered = true;
        const ok = q.choices[n] === q.answer; S.record(k.c, 'quiz', ok); S.state.quiz.total++; if (ok) { right++; S.state.quiz.right++; } else { wrongQ.push(i); if (!missed.includes(k.c)) missed.push(k.c); } S.save();
        btns.forEach((b, j) => { b.disabled = true; if (q.choices[j] === q.answer) b.classList.add('right'); else if (j === n) b.classList.add('wrong'); });
        app.querySelector('#after').innerHTML = `<p class="msg ${ok ? 'ok' : 'no'}">${ok ? 'Correct' : 'Not quite'}: <span lang="ja">${esc(k.c)}</span> ${esc(k.m.slice(0, 3).join(', '))}</p><button class="btn main" id="nx">Next <kbd>Space</kbd></button>`;
        app.querySelector('#nx').onclick = () => { i++; ask(); };
      };
      btns.forEach((b, n) => b.onclick = () => answer(n));
      keys = e => { if (!answered && '1234'.includes(e.key)) answer(+e.key - 1); else if (answered && (e.key === ' ' || e.key === 'Enter')) { i++; ask(); } else return false; return true; };
    };
    ask();
  };
}

/* ---------- Settings and about ---------- */
/* ---------- Flashcard options: the same groups and options as Anki's deck options ---------- */
const ONOFF = [['on', 'On'], ['off', 'Off']];
function cardsSection() {
  const F = S.srs(), s = S.state.settings, sel = (id, opts, cur, attr = '') => `<select id="${id}" ${attr}>${opts.map(([v, t]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const field = (label, hint, ctl, id) => `<div class="field"><label ${id ? `for="${id}"` : ''}>${label}${hint ? `<br><span class="small muted">${hint}</span>` : ''}</label>${ctl}</div>`;
  const num = (key, label, hint, min, max, step = 1) => field(label, hint, `<span class="count"><input type="number" id="o-${key}" data-srs="${key}" min="${min}" max="${max}" step="${step}" value="${F[key]}" inputmode="decimal"><span class="muted small">${min} to ${max}</span></span>`, 'o-' + key);
  const pick = (key, label, hint, opts) => field(label, hint, sel('o-' + key, opts, F[key], `data-srs="${key}"`), 'o-' + key);
  const steps = (key, label, hint) => field(label, hint, `<input type="text" id="o-${key}" data-srs="${key}" data-steps value="${esc(F[key])}" autocomplete="off" spellcheck="false" style="max-width:12rem">`, 'o-' + key);
  const group = (title, body, help) => `<h3>${title}</h3>${help ? `<p class="small muted">${help}</p>` : ''}${body}`;
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `<section class="card opts" id="s-cards"><h2>Flashcards</h2><p class="muted small">The same options as Anki's deck options. The defaults are Anki's defaults.</p>
    ${group('Daily limits', `
      ${field('New cards/day', 'New kanji started each day', `<span class="count"><input type="number" id="npd" min="0" max="9999" value="${+s.newPerDay}" inputmode="numeric"><span class="muted small">0 to 9999</span></span>`, 'npd')}
      ${num('maxReviews', 'Maximum reviews/day', 'Review cards shown each day at most', 0, 9999)}
      ${pick('newIgnoresLimit', 'New cards ignore review limit', 'When off, new cards stop once the review limit is reached', ONOFF)}`)}
    ${group('New cards', `
      ${steps('learnSteps', 'Learning steps', 'Delays before a new card graduates, like 1m 10m (s, m, h, d)')}
      ${num('graduating', 'Graduating interval', 'Days until the next review after the last learning step', 1, 365)}
      ${num('easyIvl', 'Easy interval', 'Days until the next review when a new card is answered Easy', 1, 365)}
      ${pick('newOrder', 'Insertion order', 'Which new kanji come first', [['set', 'Sequential (study set order, most common first)'], ['random', 'Random']])}
      ${field('Writing cards', 'Write-it-from-memory cards, added once you can read a kanji', sel('wr', [['1', 'On'], ['', 'Off']], s.writing ? '1' : ''), 'wr')}`)}
    ${group('Lapses', `
      ${steps('relearnSteps', 'Relearning steps', 'Delays after you forget a review card, like 10m')}
      ${num('minIvl', 'Minimum interval', 'Smallest interval, in days, after a forgotten card is relearned', 1, 365)}
      ${num('leechThreshold', 'Leech threshold', 'Times forgotten before a card counts as a leech', 1, 99)}
      ${pick('leechAction', 'Leech action', '', [['tag', 'Tag only'], ['suspend', 'Suspend card']])}`)}
    ${group('Display order', `
      ${pick('newReviewOrder', 'New/review order', '', [['mix', 'Mix with reviews'], ['after', 'Show after reviews'], ['before', 'Show before reviews']])}
      ${pick('reviewOrder', 'Review sort order', '', [['due', 'Due date, then random'], ['random', 'Random'], ['asc', 'Ascending intervals'], ['desc', 'Descending intervals'], ['overdue', 'Relative overdueness']])}`)}
    ${group('FSRS', `
      ${pick('algo', 'FSRS', 'Off uses Anki\'s default scheduler (SM-2). On uses FSRS, which gives longer intervals', ONOFF.map(([v, t]) => [v === 'on' ? 'fsrs' : 'sm2', t]))}
      ${field('Desired retention', 'Used when FSRS is on. Higher means more reviews', sel('ret', [.8, .85, .9, .95].map(v => [v, v * 100 + '%']), s.retention), 'ret')}`)}
    ${group('Burying', pick('burySiblings', 'Bury siblings', 'After you answer a kanji\'s reading card, its writing card waits until tomorrow (and the other way round)', ONOFF))}
    ${group('Audio', pick('autoAudio', 'Read the answer aloud automatically', 'Says the kanji\'s first word when the answer is shown. R replays it', ONOFF))}
    ${group('Timers', `
      ${num('maxAnswerSecs', 'Maximum answer seconds', 'Longer answers are counted as this long in card info', 1, 600)}
      ${pick('showTimer', 'Show on-screen timer', '', ONOFF)}
      ${pick('stopTimer', 'Stop on-screen timer on answer', '', ONOFF)}`)}
    ${group('Auto advance', `
      ${num('autoQ', 'Seconds to show question for', '0 means it waits for you', 0, 600, 0.5)}
      ${num('autoA', 'Seconds to show answer for', '0 means it waits for you', 0, 600, 0.5)}
      ${pick('autoAAction', 'Answer action', '', [['bury', 'Bury card'], ['again', 'Answer Again'], ['hard', 'Answer Hard'], ['good', 'Answer Good']])}`,
      'Start or stop it while reviewing with Shift+A, or More → Auto advance.')}
    ${group('Easy days', `<div class="easydays">${DAYS.map((d, i) => field(d, '', sel('o-ed' + i, [[1, 'Normal'], [0.5, 'Reduced'], [0, 'Minimum']], F.easyDays[i], `data-ed="${i}"`), 'o-ed' + i)).join('')}</div>`,
      'Days with fewer reviews. Intervals are nudged a day or two so cards land on other days.')}
    ${group('Advanced', `
      ${num('maxIvl', 'Maximum interval', 'Longest interval, in days', 1, 36500)}
      ${num('startEase', 'Starting ease', 'Ease of a card when it graduates', 1.31, 5, 0.01)}
      ${num('easyBonus', 'Easy bonus', 'Extra multiplier when a review card is answered Easy', 1, 5, 0.01)}
      ${num('ivlMod', 'Interval modifier', 'Multiplies every review interval', 0.5, 2, 0.01)}
      ${num('hardIvl', 'Hard interval', 'Multiplier when a review card is answered Hard', 0.5, 2, 0.01)}
      ${num('newIvl', 'New interval', 'Multiplier for the interval of a forgotten card (0 = start over)', 0, 1, 0.01)}
      ${num('rollover', 'Next day starts at', 'Hour (0 to 23) when a new day of reviews begins', 0, 23)}`)}
    <p class="row"><button class="btn small" id="o-reset">Reset flashcard options</button></p><p class="msg" id="omsg" aria-live="polite"></p></section>`;
}
function wireCards(app, settings) {
  const s = S.state.settings, $ = q => app.querySelector(q), msg = (t, ok = true) => S.tell($('#omsg'), t, ok);
  $('#npd').onchange = e => { s.newPerDay = Math.min(9999, Math.max(0, Math.round(+e.target.value) || 0)); e.target.value = s.newPerDay; S.save(); };
  $('#ret').onchange = async e => { s.retention = +e.target.value; S.save(); await S.makeScheduler(); };
  $('#wr').onchange = e => { s.writing = !!e.target.value; S.save(); };
  app.querySelectorAll('#s-cards [data-srs]').forEach(el => el.onchange = () => {
    const key = el.dataset.srs, label = el.closest('.field').querySelector('label').childNodes[0].textContent.trim();
    if ('steps' in el.dataset) {
      const parts = el.value.trim().split(/[\s,]+/).filter(Boolean), mins = R.parseSteps(el.value);
      if (parts.length !== mins.length) { el.value = S.srs()[key]; return msg(`${label}: use numbers with s, m, h or d, like 1m 10m 1d.`, false); }
      el.value = R.stepsText(mins); S.setSrs(key, el.value); return msg(`${label} saved.`);
    }
    if (el.type === 'number') {
      const v = Math.min(+el.max, Math.max(+el.min, +el.value)), ok = !isNaN(+el.value) && el.value !== '' && v === +el.value;
      const n = isNaN(v) ? S.SRS_DEFAULTS[key] : +(+v).toFixed(2); el.value = n; S.setSrs(key, n);
      return msg(ok ? `${label} saved.` : `${label} must be ${el.min} to ${el.max}, so it's set to ${n}.`, ok);
    }
    S.setSrs(key, el.value); msg(`${label} saved.`);
  });
  app.querySelectorAll('#s-cards [data-ed]').forEach(el => el.onchange = () => { const d = [...S.srs().easyDays]; d[+el.dataset.ed] = +el.value; S.setSrs('easyDays', d); msg('Easy days saved.'); });
  $('#o-reset').onclick = () => { S.resetSrs(); s.newPerDay = 10; s.writing = true; s.retention = 0.9; S.save(); S.makeScheduler(); settings('cards'); S.tell(app.querySelector('#omsg'), 'Flashcard options are back to their defaults.', true); };
}

function settings(jump, tab) {
  const s = S.state.settings, sel = (id, opts, cur) => `<select id="${id}">${opts.map(([v, t]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const added = S.addedKanji().length, removed = S.removedKanji().length, learned = S.learnedKanji().length;
  const SECTIONS = [['account', 'Account'], ['general', 'General'], ['look', 'Appearance'], ['study', 'Study'], ['cards', 'Flashcards'], ['display', 'Readings'], ['games', 'Game sizes'], ['challenge', 'Challenge'], ['backup', 'Backup and reset'], ['feedback', 'Feedback']];
  const L = Pf.look(), G = Pf.general(), opts = o => Object.entries(o).map(([v, t]) => [v, Array.isArray(t) ? t[0] : t]);
  app.innerHTML = `<h1>Settings</h1><p class="muted">Changes save straight away, in this browser.</p>
   <div class="subnav" role="navigation" aria-label="Settings sections">${SECTIONS.map(([id, t]) => `<button class="btn small" data-jump="${id}">${t}</button>`).join('')}</div>
   <section class="card" id="s-account"><h2>Account</h2><div id="acctbox"></div></section>
   <section class="card" id="s-general"><h2>General</h2><p class="muted small">How the site opens and behaves.</p>
    <div class="field"><label for="g-start">Start page<br><span class="small muted">What opens when you visit the site</span></label>${sel('g-start', opts(Pf.PAGES), G.start)}</div>
    <div class="field"><span>Menu items<br><span class="small muted">Settings always stays in the menu</span></span><span class="navpick">${Pf.NAV_ITEMS.map(id => `<label><input type="checkbox" data-nav="${id}" ${G.nav.includes(id) ? 'checked' : ''}> ${Pf.PAGES[id]}</label>`).join('')}</span></div>
    <div class="field"><label for="g-strokes">Stroke numbers<br><span class="small muted">On the stroke diagram of kanji pages</span></label>${sel('g-strokes', [['on', 'Show'], ['off', 'Hide']], G.strokeNums)}</div>
    <p class="row"><button class="btn small" id="g-reset">Reset general settings</button></p></section>
   <section class="card" id="s-look"><h2>Appearance</h2><p class="muted small">Changes show straight away.</p>
    <div class="field"><label for="l-theme">Theme</label>${sel('l-theme', opts(Pf.THEMES), L.theme)}</div>
    <div class="field"><span>Accent colour<br><span class="small muted">Buttons, links and highlights</span></span><span class="swatches" role="radiogroup" aria-label="Accent colour">${Object.entries(Pf.ACCENTS).map(([id, [name, c]]) => `<button class="swatch" role="radio" aria-checked="${L.accent === id}" data-accent="${id}" style="--c:${c}" title="${name}" aria-label="${name}"></button>`).join('')}</span></div>
    <div class="field"><label for="l-text">Text size</label><span class="range"><input type="range" id="l-text" min="80" max="140" step="5" value="${L.text}"><output id="l-text-v">${L.text}%</output></span></div>
    <div class="field"><label for="l-kfont">Kanji font<br><span class="small muted">Big kanji on cards and pages</span></label><span>${sel('l-kfont', opts(Pf.FONTS), L.kanjiFont)}<span class="fontdemo" lang="ja" style="font-family:var(--jp-serif)">書道</span></span></div>
    <div class="field"><label for="l-jfont">Japanese text font<br><span class="small muted">Words, readings and sentences</span></label><span>${sel('l-jfont', opts(Pf.FONTS), L.jpFont)}<span class="fontdemo" lang="ja">日本語</span></span></div>
    <div class="field"><label for="l-width">Page width</label>${sel('l-width', [['normal', 'Normal'], ['wide', 'Wide'], ['full', 'Full width']], L.width)}</div>
    <div class="field"><label for="l-density">Spacing</label>${sel('l-density', [['compact', 'Compact'], ['comfy', 'Comfortable'], ['roomy', 'Roomy']], L.density)}</div>
    <div class="field"><label for="l-corners">Corners</label>${sel('l-corners', [['round', 'Rounded'], ['square', 'Square']], L.corners)}</div>
    <div class="field"><label for="l-motion">Motion<br><span class="small muted">Card flips and other animations</span></label>${sel('l-motion', [['system', 'Match my device'], ['full', 'Always animate'], ['reduce', 'Reduce motion']], L.motion)}</div>
    <div class="field"><label for="l-keys">Keyboard hints<br><span class="small muted">The 1–4 and Space badges on buttons</span></label>${sel('l-keys', [['on', 'Show'], ['off', 'Hide']], L.keys)}</div>
    <p class="row"><button class="btn small" id="l-reset">Reset appearance</button></p></section>
   <section class="card" id="s-study"><h2>Study</h2><p class="muted small">What you study.</p>
    <div class="field"><span>Study sets</span><span><b>${esc(S.setsLabel())}</b> · <a href="#/sets">Change</a></span></div>
    <div class="field"><span>My study list<br><span class="small muted">Your sets plus single kanji you added</span></span><span><b>${S.studyKanji().length} kanji</b>${added ? ` · ${added} added` : ''}${removed ? ` · ${removed} taken out` : ''}${learned ? ` · ${learned} learned` : ''} · <a href="#/sets">Manage</a></span></div>
    <p class="small"><a href="#/settings?s=cards">Flashcard options</a> (new cards per day, learning steps, intervals and more) are in their own section.</p></section>
   ${cardsSection()}
   <section class="card" id="s-display"><h2>Readings</h2><p class="muted small">How readings and sentences are shown and spoken.</p>
    <div class="field"><label for="hon">On'yomi readings<br><span class="small muted">Chinese-derived readings, like ニチ in 日</span></label>${sel('hon', [['', 'Katakana (ニチ)'], ['1', 'Hiragana (にち)']], s.hiraganaOn ? '1' : '')}</div>
    <div class="field"><label for="fur">Furigana in example sentences<br><span class="small muted">Small readings above the kanji</span></label>${sel('fur', [['1', 'Show'], ['', 'Hide']], s.furigana ? '1' : '')}</div>
    <div class="field"><label for="g-speech">Pronunciation buttons<br><span class="small muted">The 🔊 buttons that read Japanese aloud</span></label>${sel('g-speech', [['on', 'On'], ['off', 'Off']], G.speech)}</div>
    <div class="field"><label for="g-rate">Speaking speed</label><span class="range"><input type="range" id="g-rate" min="0.5" max="1.5" step="0.1" value="${G.rate}"><output id="g-rate-v">${(+G.rate).toFixed(1)}×</output><button class="btn small" id="g-test" type="button">Try it</button></span></div>
    <div class="field"><label for="g-voice">Voice<br><span class="small muted">Japanese voices installed on this device</span></label><select id="g-voice"></select></div></section>
   <section class="card" id="s-games"><h2>Game sizes</h2><p class="muted small">How many questions, pairs or words each mode starts with. You can still change the number before each game.</p>
    ${Object.entries(S.COUNTS).filter(([m]) => m !== 'challenge').map(([m, c]) => `<div class="field"><label for="d-${m}">${c.label} <span class="muted small">(${c.unit})</span></label>
      <span class="count"><input type="number" id="d-${m}" data-mode="${m}" min="${c.min}" max="${c.max}" step="1" inputmode="numeric" value="${S.countDefault(m)}" aria-describedby="d-${m}-r"><span class="muted small" id="d-${m}-r">${c.min} to ${c.max}</span></span></div>`).join('')}
    <p class="row"><button class="btn small" id="dreset">Reset game sizes</button></p><p class="msg" id="dmsg" aria-live="polite"></p></section>
   <section id="s-challenge">${C.optionsCard()}</section>
   <section class="card" id="s-backup"><h2>Backup and reset</h2><p>Progress is saved only in this browser. Clearing browsing data erases it, so save a backup now and then. A backup can be restored here or in another browser.</p>
    <p class="row"><button class="btn" id="ex">Save a backup file</button><label class="btn">Restore from a file<input type="file" id="im" accept=".json,application/json" hidden></label></p>
    <p class="row"><button class="btn" id="rset">Reset all settings</button><span class="small muted">Every option on this page goes back to its default. Progress, study sets and your study list stay.</span></p>
    <p class="row"><button class="btn danger" id="rs">Erase all progress</button><span class="small muted">Flashcards, history, challenges and learned kanji. Your settings and study list stay.</span></p>
    <p class="msg" id="msg" aria-live="polite"></p><p class="small"><a href="#/about">Data sources and licenses</a></p></section>
   <section class="card" id="s-feedback"><h2>Feedback and suggestions</h2><p>Have an idea, found a bug, or spotted a wrong reading? Tell us.</p><p><a class="btn" href="#/feedback">Send feedback</a></p></section>`;
  app.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => app.querySelector('#s-' + b.dataset.jump).scrollIntoView({ block: 'start' }));
  if (jump && app.querySelector('#s-' + jump)) requestAnimationFrame(() => app.querySelector('#s-' + jump).scrollIntoView({ block: 'start' }));
  C.wireOptions(app);
  accountBox(app.querySelector('#acctbox'), tab);
  // General
  const $$ = id => app.querySelector(id);
  $$('#g-start').onchange = e => Pf.setGeneral('start', e.target.value);
  app.querySelectorAll('[data-nav]').forEach(b => b.onchange = () => Pf.setGeneral('nav', [...app.querySelectorAll('[data-nav]')].filter(x => x.checked).map(x => x.dataset.nav)));
  $$('#g-strokes').onchange = e => Pf.setGeneral('strokeNums', e.target.value);
  $$('#g-reset').onclick = () => { Pf.resetGeneral(); settings('general'); };
  // Appearance: each control applies at once
  for (const [id, key] of [['l-theme', 'theme'], ['l-kfont', 'kanjiFont'], ['l-jfont', 'jpFont'], ['l-width', 'width'], ['l-density', 'density'], ['l-corners', 'corners'], ['l-motion', 'motion'], ['l-keys', 'keys']])
    $$('#' + id).onchange = e => Pf.setLook(key, e.target.value);
  app.querySelectorAll('[data-accent]').forEach(b => b.onclick = () => { Pf.setLook('accent', b.dataset.accent); app.querySelectorAll('[data-accent]').forEach(x => x.setAttribute('aria-checked', x === b)); });
  $$('#l-text').oninput = e => { $$('#l-text-v').textContent = e.target.value + '%'; Pf.setLook('text', +e.target.value); };
  $$('#l-reset').onclick = () => { Pf.resetLook(); settings('look'); };
  // Readings: pronunciation
  $$('#g-speech').onchange = e => Pf.setGeneral('speech', e.target.value);
  $$('#g-rate').oninput = e => { $$('#g-rate-v').textContent = (+e.target.value).toFixed(1) + '×'; Pf.setGeneral('rate', +e.target.value); };
  $$('#g-test').onclick = () => { if (Pf.general().speech === 'off') return S.tell($$('#msg'), 'Turn pronunciation on first.', false); S.speak('漢字を勉強しましょう'); };
  const voices = () => {
    const ja = 'speechSynthesis' in window ? speechSynthesis.getVoices().filter(v => v.lang.replace('_', '-').startsWith('ja')) : [], vs = $$('#g-voice'); if (!vs) return;
    vs.innerHTML = ja.length ? `<option value="">Default</option>${ja.map(v => `<option ${v.name === Pf.general().voice ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}` : '<option value="">No Japanese voice on this device</option>';
    vs.disabled = !ja.length;
  };
  voices(); if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = voices;
  $$('#g-voice').onchange = e => Pf.setGeneral('voice', e.target.value);
  $$('#rset').onclick = () => {
    if (!confirm('Put every setting back to its default? Your progress, study sets and study list are kept.')) return;
    const keep = ['studySets', 'studySet', 'level', 'set', 'added', 'removed'];
    for (const k of Object.keys(s)) if (!keep.includes(k)) delete s[k];
    Object.assign(s, { newPerDay: 10, retention: 0.9, writing: true, furigana: true });
    S.save(); S.makeScheduler(); Pf.apply(); settings('backup'); S.tell(app.querySelector('#msg'), 'All settings are back to their defaults.', true);
  };
  app.querySelector('#fur').onchange = e => { s.furigana = !!e.target.value; S.save(); };
  const $ = id => app.querySelector(id), msg = t => $('#msg').textContent = t;
  wireCards(app, settings);
  $('#hon').onchange = e => { s.hiraganaOn = !!e.target.value; S.save(); };
  const dIn = [...app.querySelectorAll('[data-mode]')], dmsg = $('#dmsg');
  dIn.forEach(i => i.onchange = () => { const m = i.dataset.mode, c = S.COUNTS[m], n = S.setCountDefault(m, i.value); const fixed = String(n) !== i.value.trim(); i.value = n;
    S.tell(dmsg, fixed ? `${c.label} must be ${c.min} to ${c.max}, so it's set to ${n}.` : `${c.label} now starts with ${n} ${c.unit}.`, !fixed); });
  $('#dreset').onclick = () => { s.counts = { challenge: s.counts?.challenge }; S.save(); dIn.forEach(i => i.value = S.countDefault(i.dataset.mode)); S.tell(dmsg, 'Game sizes are back to their starting values.', true); };
  $('#ex').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S.state)], { type: 'application/json' })); a.download = `zakodou-backup-${S.dayKey()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  $('#im').onchange = async e => {
    try { const raw = JSON.parse(await e.target.files[0].text()); if (!raw.cards || !raw.settings) throw 0;
      if (!confirm('Replace the progress in this browser with the backup?')) return;
      S.replaceState(raw); location.reload(); } catch { msg('That file is not a Zakodou backup.'); } };
  $('#rs').onclick = () => { if (confirm('Erase all progress (flashcards, history, challenges and learned kanji)? This cannot be undone.')) { S.resetState(); msg('Progress erased.'); } };
}
function about() {
  const a = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  app.innerHTML = `<h1>Data sources and licenses</h1><p class="muted">Zakodou (雑魚道, "the way of the small fry") is a free kanji study site: start as a tiny zako and grow into a bigger fish as you learn.</p><div class="card"><ul>
   <li>Kanji, vocabulary and component data come from KANJIDIC2, JMdict and KRADFILE, the property of the ${a('https://www.edrdg.org/', 'Electronic Dictionary Research and Development Group')}, used under the Group's ${a('https://www.edrdg.org/edrdg/licence.html', 'licence')} (CC BY-SA 4.0).</li>
   <li>Stroke data comes from ${a('https://kanjivg.tagaini.net/', 'KanjiVG')} © Ulrich Apel, ${a('https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 3.0')}.</li>
   <li>Example sentences come from the Tanaka Corpus, maintained by the ${a('https://tatoeba.org/', 'Tatoeba')} project, ${a('https://creativecommons.org/licenses/by/2.0/fr/', 'CC BY 2.0 FR')}.</li>
   <li>JLPT levels come from ${a('https://github.com/davidluzgouveia/kanji-data', 'kanji-data')} (MIT). There is no official JLPT kanji list, so levels are a community estimate.</li>
   <li>Flashcards are scheduled like Anki's default scheduler; the FSRS option uses ${a('https://github.com/open-spaced-repetition/ts-fsrs', 'ts-fsrs')} (MIT). Kana conversion uses ${a('https://wanakana.com/', 'WanaKana')} (MIT).</li>
   <li>Optional accounts use ${a('https://firebase.google.com/', 'Firebase')} Authentication and Cloud Firestore. Signed-in users' email address and progress are stored there; guests send nothing.</li></ul>
   <p class="muted">The data was filtered and reformatted for this site. The adapted CC BY-SA data in <code>site/data</code> stays under the same licenses.</p></div>`;
}

/* ---------- Study sets: a wheel of every level, each ring cut into small sets ---------- */
function sets(arg) {
  const levels = S.setLevels(), mine = S.studySets(), has = set => mine.includes(set);
  let view = S.getSet(arg) || mine[0];
  const R0 = 13, R1 = 98, ringW = (R1 - R0) / levels.length, GAP = 1.4;
  const pt = (r, a) => `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`;
  const sector = (r0, r1, a0, a1) => `M${pt(r1, a0)}A${r1},${r1} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${pt(r1, a1)}L${pt(r0, a1)}A${r0},${r0} 0 ${a1 - a0 > Math.PI ? 1 : 0} 0 ${pt(r0, a0)}Z`;
  // Learned kanji count as known on the wheel.
  const share = set => { const p = S.progressOf(set.kanji), l = set.kanji.filter(k => S.isLearned(k.c) && S.status(k.c) !== 'known').length; return Math.min(1, (p.known + l + p.learning * 0.4) / p.total); };
  // Alternate shades so neighbouring sets stay distinct before any progress shows.
  const fill = set => has(set) ? 'var(--shu)' : `color-mix(in srgb, var(--ok) ${Math.round(10 + (set.n % 2) * 9 + share(set) * 76)}%, var(--ok-soft))`;
  const paths = levels.map((lv, ring) => {
    const list = data.sets.filter(x => x.lv === lv), r0 = R0 + ring * ringW + GAP / 2, r1 = r0 + ringW - GAP, step = 2 * Math.PI / list.length;
    return list.map((set, i) => {
      const a0 = -Math.PI / 2 + i * step, a1 = a0 + step, p = S.progressOf(set.kanji);
      const label = `${S.setLabel(set)}, ${set.kanji.length} kanji, ${p.known} known, ${p.learning} learning${has(set) ? ', in your study sets' : ''}`;
      return `<path class="sec" d="${sector(r0, r1, a0, a1)}" data-id="${set.id}" style="fill:${fill(set)}" tabindex="0" role="button" aria-label="${esc(label)}"><title>${esc(label)}</title></path>`;
    }).join('');
  }).join('');
  const total = S.progressOf(data.kanji);
  app.innerHTML = `<h1>Study set</h1>
    <p class="muted">Every JLPT kanji is on this wheel: N5 in the middle, N1 on the outside. Each ring is cut into sets of about ${S.SET_SIZE} kanji,
      most common first. You can study one set or several; new flashcards come from them first.
      <b class="small">Click a sector to add it to your study sets; click it again to take it out.</b></p>
    <div class="wheelwrap">
      <div class="wheelcol"><svg class="wheel" viewBox="-100 -100 200 200" role="group" aria-label="Study set wheel">${paths}
        <circle r="${R0 - 2}" class="hub"/><text class="hubtext" y="1.5">漢</text>
        <path class="outline" id="viewline"/><path class="outline kbdline" id="focusline"/></svg>
        <div class="legend small"><span><i style="background:color-mix(in srgb, var(--ok) 12%, var(--ok-soft))"></i>Not started</span><span><i style="background:color-mix(in srgb, var(--ok) 50%, var(--ok-soft))"></i>Partly learned</span>
          <span><i style="background:var(--ok)"></i>Known</span><span><i style="background:var(--shu)"></i>Your study sets</span></div>
        <p class="small muted" style="margin:.2rem 0">Add or remove a whole level:</p>
        <div class="row ringpick">${levels.map(lv => { const l = data.sets.filter(x => x.lv === lv), all = l.every(has);
          return `<button class="btn" data-lv="${lv}" aria-pressed="${all}" title="${all ? 'Remove' : 'Add'} all ${l.length} ${lv} sets">${all ? '✓ ' : ''}${lv}</button>`; }).join('')}</div><p class="msg small" id="ringmsg" aria-live="polite"></p>
        <p class="small muted">Overall: ${total.known} known · ${total.learning} learning · ${total.fresh} not started, of ${total.total} kanji.</p></div>
      <div class="setcol"><div class="card curset"><div class="row" style="justify-content:space-between;width:100%"><span class="muted small">Your study sets · ${S.studyKanji().length} kanji</span>
          ${mine.length > 1 ? `<button class="btn linkish" id="only1">Keep only ${esc(S.setLabel(mine[0]))}</button>` : ''}</div>
        <div class="chips setchips">${mine.map(x => `<span class="setchip"><button class="go" data-view="${x.id}">${esc(S.setLabel(x))}</button>${mine.length > 1 ? `<button class="x" data-drop="${x.id}" aria-label="Remove ${esc(S.setLabel(x))}">×</button>` : ''}</span>`).join('')}</div></div>
        <div class="card" id="detail" aria-live="polite"></div>
        <div class="card" id="mylist">${myListCard()}</div></div></div>`;
  const svg = app.querySelector('.wheel'), detail = app.querySelector('#detail');
  const show = set => {
    view = set;
    // The outline is its own shape drawn last, so neighbouring sectors can't cover parts of it.
    svg.querySelector('#viewline').setAttribute('d', svg.querySelector(`.sec[data-id="${set.id}"]`).getAttribute('d'));
    const lvSets = data.sets.filter(x => x.lv === set.lv), lvCount = lvSets.reduce((a, x) => a + x.kanji.length, 0), p = S.progressOf(set.kanji);
    const i = data.sets.indexOf(set), prev = data.sets[i - 1], next = data.sets[i + 1];
    const toLearn = set.kanji.find(k => S.status(k.c) !== 'known') || set.kanji[0];
    detail.innerHTML = `<p class="muted small" style="margin:0">${esc(set.lv)} · ${esc(S.LEVEL_NAMES[set.lv] || '')}</p>
      <p class="small">${esc(set.lv)} has ${lvCount} kanji in ${lvSets.length} sets.</p>
      <h2>Set ${set.n} <span class="muted small">· ${set.kanji.length} kanji</span></h2>
      <div class="row" style="justify-content:space-between"><span class="small muted">${pickMode ? 'Click a kanji to add it to your study list or take it out. Learned kanji are put back.' : ''}</span>
        <button class="btn small" id="pick" aria-pressed="${pickMode}">${pickMode ? 'Done picking' : 'Pick single kanji'}</button></div>
      <div class="tiles setkanji">${set.kanji.map(k => { const tip = esc(k.m.slice(0, 2).join(', ')), learned = S.isLearned(k.c), inn = S.inStudy(k.c);
        return pickMode
          ? `<button class="tile sm pick ${learned ? 'learned' : inn ? 'in' : ''}" lang="ja" data-k="${esc(k.c)}" aria-pressed="${inn}" title="${tip}${learned ? ' (learned)' : inn ? ' (in your study list)' : ''}">${esc(k.c)}</button>`
          : `<a class="tile sm ${S.status(k.c) === 'new' ? '' : S.status(k.c)} ${learned ? 'learned' : has(set) && !inn ? 'out' : ''}" lang="ja" href="${link(k.c)}" title="${tip}${learned ? ' (learned)' : has(set) && !inn ? ' (taken out of your study list)' : ''}">${esc(k.c)}</a>`; }).join('')}</div>
      <div class="bar" role="img" aria-label="${p.known} known, ${p.learning} learning, of ${p.total}"><i class="a" style="width:${p.known / p.total * 100}%"></i><i class="b" style="width:${p.learning / p.total * 100}%"></i></div>
      <p class="small muted">${p.known} known · ${p.learning} learning · ${p.fresh} not started · ${Math.round((p.known + p.learning) / p.total * 100)}% started${(n => n ? ` · ${n} marked as learned` : '')(set.kanji.filter(k => S.isLearned(k.c)).length)}</p>
      <p class="row">${has(set)
        ? `<span class="inset">✓ In your study sets</span><button class="btn" id="flip">Remove</button>${mine.length > 1 ? '<button class="btn" id="only">Study only this set</button>' : ''}`
        : '<span class="muted">Not in your study sets</span><button class="btn main" id="flip">Add</button><button class="btn" id="only">Study only this set</button>'}</p>
      <div class="row setlearn">${(() => { const n = set.kanji.filter(k => S.isLearned(k.c)).length, all = n === set.kanji.length;
        return all ? `<span class="inset">✓ Set marked as learned</span><button class="btn" id="unlearnset">Unmark set</button>`
          : `<button class="btn" id="learnset">Mark set as learned</button>${n ? `<span class="small muted">${n} of ${set.kanji.length} already learned</span><button class="btn small" id="unlearnset">Unmark those</button>` : ''}`; })()}</div>
      <p class="msg small" id="setmsg" aria-live="polite"></p>
      <div class="row setacts"><a class="btn" href="#/quiz?set=${set.id}">Quiz</a><a class="btn" href="#/match?set=${set.id}">Match</a><a class="btn" href="#/memory?set=${set.id}">Memory</a>
        <a class="btn" href="#/wordsearch?set=${set.id}">Word search</a><a class="btn" href="#/draw/${encodeURIComponent(toLearn.c)}">Draw</a></div>
      <div class="row setnav">${prev ? `<button class="btn" data-go="${prev.id}">‹ ${esc(S.setLabel(prev))}</button>` : ''}<span style="flex:1"></span>${next ? `<button class="btn" data-go="${next.id}">${esc(S.setLabel(next))} ›</button>` : ''}</div>`;
    const ids = mine.map(x => x.id);
    detail.querySelector('#flip')?.addEventListener('click', () => toggle(set));
    detail.querySelector('#pick').onclick = () => { pickMode = !pickMode; show(set); };
    // Mark a whole set as learned (asks once first), or put it back.
    const ks = set.kanji.map(k => k.c), lb = detail.querySelector('#learnset');
    lb?.addEventListener('click', () => {
      if (!lb.dataset.sure) { lb.dataset.sure = 1; lb.textContent = `Yes, mark all ${ks.length} as learned`; lb.classList.add('main');
        return S.tell(detail.querySelector('#setmsg'), `Learned kanji are left out of flashcards, quizzes and games until you put them back. Press again to confirm.`); }
      S.learnMany(ks); redraw(set); S.tell(app.querySelector('#setmsg'), `${S.setLabel(set)} marked as learned.`, true);
    });
    detail.querySelector('#unlearnset')?.addEventListener('click', () => { S.unlearnMany(ks); redraw(set); S.tell(app.querySelector('#setmsg'), `${S.setLabel(set)}'s kanji are back in play.`, true); });
    detail.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const c = b.dataset.k; S.inStudy(c) ? S.removeKanji(c) : S.addKanji(c); redraw(set); });
    detail.querySelector('#only')?.addEventListener('click', () => change([set.id], set));
    detail.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(S.getSet(b.dataset.go)));
  };
  // Redraw the page (wheel counts, your list), keeping the same set in view.
  const redraw = keep => { sets(keep.id); history.replaceState(null, '', `#/sets/${keep.id}`); };
  app.querySelector('#mylist').addEventListener('click', e => {
    const out = e.target.closest('[data-unadd]'), back = e.target.closest('[data-readd]');
    if (out) S.removeKanji(out.dataset.unadd); else if (back) S.addKanji(back.dataset.readd); else return;
    redraw(view);
  });
  // Save the new list and redraw the page, keeping the same set in view.
  const change = (ids, keep) => { if (!ids.length) return; S.setStudySets(ids); sets(keep.id); history.replaceState(null, '', `#/sets/${keep.id}`); };
  // One click adds a set or takes it out again, the same as the level buttons.
  const toggle = set => {
    const ids = mine.map(x => x.id), next = has(set) ? ids.filter(id => id !== set.id) : [...ids, set.id];
    if (!next.length) { show(set); return S.tell(app.querySelector('#ringmsg'), 'You need at least one study set. Add another set first.', false); }
    change(next, set);
  };
  svg.addEventListener('pointerdown', () => svg.classList.remove('kbd'));
  svg.addEventListener('click', e => { const p = e.target.closest('.sec'); if (!p) return; toggle(S.getSet(p.dataset.id)); });
  app.querySelector('.setchips').addEventListener('click', e => {
    const v = e.target.closest('[data-view]'), d = e.target.closest('[data-drop]');
    if (v) show(S.getSet(v.dataset.view)); else if (d) change(mine.map(x => x.id).filter(id => id !== d.dataset.drop), view);
  });
  app.querySelector('#only1')?.addEventListener('click', () => change([mine[0].id], view));
  svg.addEventListener('keydown', e => { svg.classList.add('kbd'); const p = e.target.closest('.sec'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(S.getSet(p.dataset.id)); } });
  // A level button adds that whole ring to your study sets, or takes it out again.
  app.querySelectorAll('[data-lv]').forEach(b => b.onclick = () => {
    const ring = data.sets.filter(x => x.lv === b.dataset.lv), ids = mine.map(x => x.id), all = ring.every(has);
    const next = all ? ids.filter(id => !ring.some(x => x.id === id)) : [...ids, ...ring.map(x => x.id)];
    if (!next.length) return S.tell(app.querySelector('#ringmsg'), 'You need at least one study set. Add another set first.', false);
    change(next, all ? (S.getSet(next[0])) : (ring.find(x => S.progressOf(x.kanji).known < x.kanji.length) || ring[0]));
  });
  svg.addEventListener('focusin', e => { const p = e.target.closest('.sec'); if (p) svg.querySelector('#focusline').setAttribute('d', p.getAttribute('d')); });
  show(view);
}

let pickMode = false;
/** Single kanji you added or took out, and kanji you marked as learned. */
function myListCard() {
  const added = S.addedKanji(), removed = S.removedKanji(), learned = S.learnedKanji();
  const chips = (list, attr, sym, label) => `<div class="chips setchips">${list.map(k => `<span class="setchip"><a class="go" lang="ja" href="${link(k.c)}" title="${esc(k.m.slice(0, 2).join(', '))}">${esc(k.c)}</a><button class="x" ${attr}="${esc(k.c)}" aria-label="${label} ${esc(k.c)}" title="${label}">${sym}</button></span>`).join('')}</div>`;
  return `<h2>My study list</h2>
    <p class="small muted">${S.studyKanji().length} kanji: your study sets${added.length ? `, plus ${added.length} added` : ''}${removed.length ? `, minus ${removed.length} taken out` : ''}${learned.length ? `, minus ${learned.length} learned` : ''}.
      Use <b>Pick single kanji</b> above, or the buttons on a kanji's page.</p>
    ${added.length ? `<h3 class="small">Added one by one (${added.length})</h3>${chips(added, 'data-unadd', '×', 'Take out')}` : ''}
    ${removed.length ? `<h3 class="small">Taken out (${removed.length})</h3>${chips(removed, 'data-readd', '↺', 'Put back')}` : ''}
    <h3 class="small">Learned (${learned.length})</h3>
    ${learned.length ? `<p class="small muted">These don't come up in any exercise or review. ↺ puts one back in your study list.</p>${chips(learned, 'data-readd', '↺', 'Re-add')}`
      : '<p class="small muted">None yet. Use "Mark as learned" on a kanji\'s page or on a flashcard to hide a kanji you already know.</p>'}`;
}

/* ---------- Overall progress ---------- */
function progress() {
  const all = data.kanji, hs = all.map(k => [k, S.historyOf(k.c)]).filter(([, h]) => h?.seen);
  const tot = S.progressOf(all), answers = hs.reduce((a, [, h]) => a + h.seen, 0), right = hs.reduce((a, [, h]) => a + h.right, 0);
  const modes = Object.entries(S.MODES).map(([m, name]) => { let n = 0, r = 0, ks = 0; for (const [, h] of hs) if (h.x[m]) { n += h.x[m][0]; r += h.x[m][1]; ks++; } return { name, n, r, ks }; });
  const hard = hs.filter(([, h]) => h.seen >= 3 && h.right < h.seen).sort((a, b) => a[1].right / a[1].seen - b[1].right / b[1].seen || b[1].seen - a[1].seen).slice(0, 16);
  const activeDays = Object.values(S.state.days).filter(d => d.r).length;
  app.innerHTML = `<h1>Progress</h1>
    <div class="stats"><div class="stat"><b>${tot.known}</b>kanji known</div><div class="stat"><b>${tot.learning}</b>learning</div><div class="stat"><b>${hs.length}</b>kanji practised</div>
      <div class="stat"><b>${answers}</b>answers</div><div class="stat"><b>${pct(right, answers)}</b>success rate</div><div class="stat"><b>${activeDays}</b>days studied</div></div>
    <div class="card"><h2>Every kanji, by level</h2><p class="small muted">Each square is one kanji: <span class="sw known"></span> known, <span class="sw learning"></span> learning, <span class="sw"></span> not started. Select one to open it.</p>
      ${S.setLevels().map(lv => { const ks = all.filter(k => k.lv === lv), p = S.progressOf(ks);
        return `<div class="lvrow"><div class="row" style="justify-content:space-between"><b>${lv} <span class="muted small">${S.LEVEL_NAMES[lv]}</span></b><span class="small muted">${p.known} known · ${p.learning} learning · ${p.total} kanji · ${pct(p.known + p.learning, p.total)} started</span></div>
          <div class="bar"><i class="a" style="width:${p.known / p.total * 100}%"></i><i class="b" style="width:${p.learning / p.total * 100}%"></i></div>
          <div class="kmap">${ks.map(k => `<a class="${S.status(k.c)}" href="${link(k.c)}" title="${esc(k.c + ' ' + k.m[0])}" aria-label="${esc(k.c)}"></a>`).join('')}</div></div>`; }).join('')}</div>
    <div class="grid2"><div class="card"><h2>By exercise</h2><table class="hist"><thead><tr><th>Exercise</th><th>Answers</th><th>Kanji</th><th>Success</th></tr></thead><tbody>
      ${modes.map(x => `<tr><td>${x.name}</td><td>${x.n}</td><td>${x.ks}</td><td>${x.n ? `${rateBar(x.r, x.n)} ${pct(x.r, x.n)}` : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div>
      <div class="card"><h2>Hardest for you</h2>${hard.length ? `<p class="small muted">Lowest success rate, among kanji practised at least 3 times.</p><div class="tiles hardtiles">${hard.map(([k, h]) =>
        `<a class="tile sm" lang="ja" href="${link(k.c)}" title="${esc(k.m[0])}">${esc(k.c)}<small>${pct(h.right, h.seen)}</small></a>`).join('')}</div>` : '<p class="muted">Nothing yet. Kanji you often miss will show up here.</p>'}</div></div>
    <div class="card"><h2>Kanji history</h2>
      <div class="row histctl"><label>Sort <select id="hs"><option value="last">Last practised</option><option value="most">Most practised</option><option value="low">Lowest success</option><option value="high">Highest success</option><option value="first">First practised</option></select></label>
        <label>Level <select id="hl"><option value="">All</option>${S.setLevels().map(l => `<option>${l}</option>`).join('')}</select></label><span class="muted small" id="hn"></span></div>
      <div id="hlist"></div></div>`;
  let limit = 50;
  const draw = () => {
    const sort = app.querySelector('#hs').value, lv = app.querySelector('#hl').value, rate = h => h.right / h.seen;
    const list = hs.filter(([k]) => !lv || k.lv === lv).sort(([, a], [, b]) => sort === 'most' ? b.seen - a.seen : sort === 'low' ? rate(a) - rate(b) || b.seen - a.seen
      : sort === 'high' ? rate(b) - rate(a) || b.seen - a.seen : sort === 'first' ? a.f - b.f : b.t - a.t);
    app.querySelector('#hn').textContent = `${list.length} kanji`;
    app.querySelector('#hlist').innerHTML = list.length ? `<table class="hist wide"><thead><tr><th>Kanji</th><th>Level</th><th>Flashcards</th><th>Practised</th><th>Success</th><th>Exercises</th><th>Last</th></tr></thead><tbody>
      ${list.slice(0, limit).map(([k, h]) => `<tr><td><a class="hk" lang="ja" href="${link(k.c)}">${esc(k.c)}</a> <span class="muted small">${esc(k.m[0])}</span></td><td>${k.lv}</td><td>${S.status(k.c) === 'new' ? '<span class="muted">not added</span>' : S.status(k.c)}</td>
        <td>${h.seen}</td><td>${rateBar(h.right, h.seen)} ${pct(h.right, h.seen)}</td><td class="small">${Object.keys(h.x).map(m => S.MODES[m].replace('Flashcards: ', 'Cards: ')).join(', ')}</td><td class="small muted">${ago(h.t)}</td></tr>`).join('')}</tbody></table>
      ${list.length > limit ? '<p><button class="btn" id="more">Show more</button></p>' : ''}` : '<p class="muted">No kanji practised yet. Flashcards, the quiz and every game add to this history.</p>';
    app.querySelector('#more')?.addEventListener('click', () => { limit += 100; draw(); });
  };
  app.querySelector('#hs').onchange = app.querySelector('#hl').onchange = () => { limit = 50; draw(); };
  draw();
}

/* ---------- Games hub ---------- */
const GAMES = [['challenge', '挑', 'Challenge', 'One kanji through random tests and games. Choose which ones, and how many stages.'], ['swim', '泳', 'Swim & Eat', 'Swim as a fish with a kanji on it and eat the food with its reading.'], ['fishing', '釣', 'Fishing', 'Hook the fish carrying the kanji that matches the clue.'], ['chase', '逃', 'Shark Chase', 'A shark is after you: eat the right readings to stay ahead. It speeds up!'], ['match', '合', 'Matching', 'Drag bouncing kanji onto their readings.'], ['memory', '記', 'Memory', 'Turn over cards two at a time to find pairs.'],
  ['wordsearch', '探', 'Word search', 'Drag a line across the grid to circle hidden words.'], ['crossword', '縦', 'Crossword', 'Type the readings of kanji words into the grid.']];
function gamesHub() {
  app.innerHTML = `<h1>Games</h1><div class="gamegrid">${GAMES.map(([h, g, t, d]) => `<a class="card game" href="#/${h}"><span class="glyph" lang="ja" aria-hidden="true">${g}</span><span><b>${t}</b><span class="muted small">${d}</span></span></a>`).join('')}</div>`;
}

/* ---------- Account: sign in, register, verify email, forgot password ---------- */
let acctTab = 'signin', acctOff = null;
/** Account messages: one at a time (no "in a row" counts, since each can be a different problem). */
const acctSay = (t, ok) => { const el = document.querySelector('#s-account #amsg'); if (el) { el.textContent = t; el.className = 'msg' + (ok === true ? ' ok' : ok === false ? ' no' : ''); } };
const ago2 = ms => { const s = (Date.now() - ms) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
/** The Account section of Settings. Guests only load the account service once they choose to sign in or register. */
async function accountBox(box, tab) {
  if (tab === 'register' || tab === 'forgot' || tab === 'signin') acctTab = tab;
  const me = token;
  if (!tab && !Acc.wasSignedIn() && !Acc.acct.user) {
    box.innerHTML = `<p class="muted">An account is optional. It keeps your flashcards, settings and history safe online and syncs them between your devices. Without one, progress stays in this browser.</p>
      <p class="row"><button class="btn main" data-open="signin">Sign in</button><button class="btn" data-open="register">Create an account</button></p>`;
    box.querySelectorAll('[data-open]').forEach(b => b.onclick = () => accountBox(box, b.dataset.open));
    return;
  }
  box.innerHTML = `<p class="muted">Connecting to the account service…</p>`;
  try { await Acc.load(); } catch (e) {
    if (me === token) box.innerHTML = `<div><p>The account service couldn't be reached. Check your internet connection and reload the page.</p><p class="muted small">You can keep studying: progress is saved in this browser.</p></div>`;
    return;
  }
  if (me !== token) return;
  acctOff?.(); acctOff = Acc.onChange(() => { if (me === token && box.isConnected) draw(); else { acctOff?.(); acctOff = null; } });
  const field = (id, label, type, auto, extra = '') => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type}" autocomplete="${auto}" ${extra} required></div>`;
  const pw = (id, label, auto) => field(id, label, 'password', auto, 'minlength="8"');
  function draw() {
    const u = Acc.acct.user;
    if (!u) {
      const tabs = [['signin', 'Sign in'], ['register', 'Register'], ['forgot', 'Forgot password']];
      box.innerHTML = `
        <p class="muted">An account is optional. It keeps your flashcards, settings and history safe online and syncs them between your devices. Without one, progress stays in this browser.</p>
        <div class="acct">
          <div class="subnav" role="tablist">${tabs.map(([id, t]) => `<button class="btn small ${acctTab === id ? 'main' : ''}" role="tab" aria-selected="${acctTab === id}" data-tab="${id}">${t}</button>`).join('')}</div>
          <form id="af" novalidate>
          ${acctTab === 'register' ? `${field('an', 'Name <span class="muted small">(optional)</span>', 'text', 'nickname', 'maxlength="40"').replace(' required', '')}${field('ae', 'Email', 'email', 'email')}${pw('ap', 'Password <span class="muted small">(8 or more characters)</span>', 'new-password')}${pw('ap2', 'Password again', 'new-password')}`
            : acctTab === 'forgot' ? `<p class="small muted">Type your account's email. We'll send a link to choose a new password.</p>${field('ae', 'Email', 'email', 'email')}`
            : `${field('ae', 'Email', 'email', 'email')}${pw('ap', 'Password', 'current-password').replace('minlength="8"', '')}`}
          ${acctTab !== 'forgot' ? '<label class="small"><input type="checkbox" id="ashow"> Show password</label>' : ''}
          <p class="row"><button class="btn main" type="submit">${{ signin: 'Sign in', register: 'Create account', forgot: 'Send reset link' }[acctTab]}</button>
            ${acctTab === 'signin' ? '<button class="linkbtn small" type="button" data-tab="forgot">Forgot your password?</button>' : ''}</p>
          <p class="msg" id="amsg" aria-live="polite"></p></form>
          ${acctTab === 'register' ? '<p class="small muted">We\'ll email you a link to verify your address. Syncing starts once it\'s verified. Your email is only used for signing in, verification and password resets.</p>' : ''}
        </div>`;
      box.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { acctTab = b.dataset.tab; draw(); box.querySelector('#ae')?.focus(); });
      box.querySelector('#ashow')?.addEventListener('change', e => box.querySelectorAll('input[autocomplete$=password]').forEach(i => i.type = e.target.checked ? 'text' : 'password'));
      const msg = (t, ok) => acctSay(t, ok), val = id => box.querySelector('#' + id)?.value || '';
      box.querySelector('#af').onsubmit = async e => {
        e.preventDefault(); const btn = e.target.querySelector('[type=submit]'), email = val('ae').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return msg('Type a valid email address.', false);
        if (acctTab === 'register') {
          if (val('ap').length < 8) return msg('Choose a password of at least 8 characters.', false);
          if (val('ap') !== val('ap2')) return msg('The two passwords are different.', false);
        } else if (acctTab === 'signin' && !val('ap')) return msg('Type your password.', false);
        btn.disabled = true; msg('One moment…');
        try {
          if (acctTab === 'register') { await Acc.register(email, val('ap'), val('an')); }
          else if (acctTab === 'signin') { await Acc.signIn(email, val('ap')); }
          else { await Acc.resetPassword(email); msg(`If there's an account for ${email}, a reset link is on its way. Check your spam folder too.`, true); btn.disabled = false; }
        } catch (err) { msg(Acc.message(err), false); btn.disabled = false; }
      };
      return;
    }
    if (!u.emailVerified) {
      box.innerHTML = `<div class="acct"><h2>Verify your email</h2>
        <p>We sent a link to <b>${esc(u.email)}</b>. Open it to verify your address, then come back here.</p>
        <p class="small muted">No email? Check your spam folder, or send it again. Your progress syncs once the address is verified.</p>
        <p class="row"><button class="btn main" id="vdone">I've verified it</button><button class="btn" id="vsend">Send the email again</button><button class="btn" id="vout">Sign out</button></p>
        <p class="msg" id="amsg" aria-live="polite"></p></div>`;
      const msg = (t, ok) => acctSay(t, ok);
      box.querySelector('#vdone').onclick = async () => { try { if (!await Acc.checkVerified()) msg('Not verified yet. Open the link in the email first.', false); } catch (e) { msg(Acc.message(e), false); } };
      box.querySelector('#vsend').onclick = async e => { e.target.disabled = true; try { await Acc.resendVerification(); msg('Sent. It can take a minute to arrive.', true); } catch (err) { msg(Acc.message(err), false); } setTimeout(() => e.target.isConnected && (e.target.disabled = false), 30000); };
      box.querySelector('#vout').onclick = () => Acc.signOut();
      return;
    }
    const a = Acc.acct, since = u.metadata?.creationTime ? new Date(u.metadata.creationTime).toLocaleDateString() : '';
    const syncText = { syncing: 'Syncing…', synced: `Synced ${a.syncedAt ? ago2(a.syncedAt) : ''}`, error: 'Not synced', off: 'Starting…' }[a.sync] || '';
    box.innerHTML = `
      <div class="acct"><h2>${esc(u.displayName || u.email)}</h2>
        <p class="small muted">${esc(u.email)} <span class="tag green">✓ Verified</span>${since ? ` · member since ${esc(since)}` : ''}</p>
        <div class="field"><span>Sync<br><span class="small muted">Flashcards, settings and history, between your devices</span></span>
          <span><b class="${a.sync === 'error' ? 'no' : ''}">${syncText}</b> <button class="btn small" id="snow">Sync now</button></span></div>
        ${a.error ? `<p class="msg no">${esc(a.error)}</p>` : ''}
        <p class="row"><button class="btn" id="sout">Sign out</button></p>
        <p class="small muted">Signing out keeps a copy of your progress in this browser.</p></div>
      <div class="acct"><h2>Account settings</h2>
        <details><summary>Change name</summary><form class="row" id="fname"><input id="nn" type="text" maxlength="40" value="${esc(u.displayName || '')}" autocomplete="nickname"><button class="btn small">Save</button></form></details>
        <details><summary>Change email</summary><form id="femail">${field('ne', 'New email', 'email', 'email')}${pw('np1', 'Current password', 'current-password').replace('minlength="8"', '')}<p><button class="btn small">Send a verification link to the new email</button></p></form></details>
        <details><summary>Change password</summary><form id="fpass">${pw('cp', 'Current password', 'current-password').replace('minlength="8"', '')}${pw('np', 'New password <span class="muted small">(8 or more characters)</span>', 'new-password')}<p><button class="btn small">Change password</button></p></form></details>
        <details><summary>Delete account</summary><form id="fdel"><p class="small">This deletes your account and the copy of your progress stored online. Progress in this browser stays.</p>${pw('dp', 'Password', 'current-password').replace('minlength="8"', '')}<p><button class="btn danger small">Delete my account</button></p></form></details>
        <p class="msg" id="amsg" aria-live="polite"></p></div>`;
    const msg = (t, ok) => acctSay(t, ok), val = id => box.querySelector('#' + id).value;
    const run = (form, fn, done) => box.querySelector(form).onsubmit = async e => { e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true;
      try { await fn(); if (done) msg(done, true); } catch (err) { msg(Acc.message(err), false); } b.disabled = false; };
    box.querySelector('#snow').onclick = () => Acc.syncNow().catch(() => {});
    box.querySelector('#sout').onclick = () => Acc.signOut();
    run('#fname', () => Acc.setName(val('nn')), 'Name saved.');
    run('#femail', () => Acc.changeEmail(val('np1'), val('ne')), 'Check the new address for a link. The change happens when you open it.');
    run('#fpass', () => { if (val('np').length < 8) throw { message: 'Choose a new password of at least 8 characters.' }; return Acc.changePassword(val('cp'), val('np')); }, 'Password changed.');
    run('#fdel', async () => { if (!confirm('Delete your account and its online copy of your progress? This cannot be undone.')) throw { message: 'Not deleted.' }; await Acc.deleteAccount(val('dp')); }, 'Account deleted.');
  }
  draw();
}
/** The menu's Settings link notes the account state (the Account section lives in Settings). */
function paintAccountLink() {
  const a = document.querySelector('nav a[href="#/settings"]'); if (!a) return;
  const u = Acc.acct.user;
  a.title = u ? `Settings · signed in as ${u.email}${u.emailVerified ? '' : ' (email not verified yet)'}` : 'Settings and account';
  a.classList.toggle('warn', !!u && !u.emailVerified);
}

/* ---------- Feedback and suggestions ---------- */
let lastPage = '#/';
const FB_TYPES = [['suggestion', 'Suggestion or idea'], ['bug', 'Something isn\'t working'], ['data', 'A kanji, reading or meaning looks wrong'], ['other', 'Something else']];
function feedbackPage() {
  const from = lastPage.startsWith('#/feedback') ? '#/' : lastPage;
  app.innerHTML = `<h1>Feedback and suggestions</h1>
    <p class="muted">Ideas for new games, things that don't work, mistakes in a kanji's data: all of it helps Zakodou grow. Thank you!</p>
    <form class="card fbform" id="fbf" novalidate>
      <div class="field"><label for="fbt">What is it about?</label><select id="fbt">${FB_TYPES.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
      <label for="fbx"><b>Your message</b> <span class="small muted">(5 to 2000 characters)</span></label>
      <textarea id="fbx" rows="7" maxlength="2000" placeholder="For example: a game where…, or: on the 衛 page, the reading … is wrong" required></textarea>
      <p class="small muted right" id="fbn">0 / 2000</p>
      <div class="field"><label for="fbe">Your email <span class="small muted">(optional, only if you'd like a reply)</span></label><input id="fbe" type="email" autocomplete="email" maxlength="200"></div>
      <label class="fb-hp" aria-hidden="true">Leave this empty <input id="fbh" tabindex="-1" autocomplete="off"></label>
      <p class="small muted">Sent with it: the page you came from (<code>${esc(from)}</code>) and the site version. Nothing else about you, and nobody but the site's owner can read it.</p>
      <p class="row"><button class="btn main" type="submit">Send</button><a class="btn" href="${esc(from)}">Back</a></p>
      <p class="msg" id="fbm" aria-live="polite"></p></form>`;
  const $ = q => app.querySelector(q), say = (t, ok) => { const m = $('#fbm'); m.textContent = t; m.className = 'msg' + (ok === true ? ' ok' : ok === false ? ' no' : ''); };
  $('#fbx').oninput = e => $('#fbn').textContent = `${e.target.value.length} / 2000`;
  $('#fbf').onsubmit = async e => {
    e.preventDefault(); const btn = e.target.querySelector('[type=submit]'), text = $('#fbx').value.trim(), email = $('#fbe').value.trim();
    if ($('#fbh').value) return say('Thanks!', true); // a bot filled the hidden box
    if (text.length < 5) return say('Write a little more, please (at least 5 characters).', false);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say('That email address doesn\'t look right. You can also leave it empty.', false);
    const wait = 60 - Math.round((Date.now() - (+sessionStorage.getItem('zk.fbAt') || 0)) / 1000);
    if (wait > 0) return say(`Thanks for all the feedback! Please wait ${wait} seconds before sending more.`, false);
    btn.disabled = true; say('Sending…');
    try {
      const version = document.querySelector('script[src*="app.js"]')?.src.split('v=')[1] || '';
      await Acc.sendFeedback({ type: $('#fbt').value, text, email, page: from, version });
      sessionStorage.setItem('zk.fbAt', Date.now());
      app.querySelector('#fbf').innerHTML = `<div class="center"><div class="endfish">${F.fishSVG(F.levelInfo().rank, { label: 'Your fish says thanks' })}</div>
        <h2>Thank you!</h2><p>Your message was sent.${email ? ' If a reply is needed, it will go to ' + esc(email) + '.' : ''}</p>
        <p class="row" style="justify-content:center"><a class="btn main" href="${esc(from)}">Back to where I was</a><button class="btn" type="button" id="fbmore">Send another</button></p></div>`;
      app.querySelector('#fbmore').onclick = () => feedbackPage();
    } catch (err) { console.error(err); btn.disabled = false; say(err?.code === 'permission-denied' ? 'The message couldn\'t be saved. Try a shorter message.' : 'It couldn\'t be sent. Check your internet connection and try again.', false); }
  };
}

/* ---------- Router ---------- */
let currentPage = '#/';
function route() {
  token++; keys = null; speechSynthesis?.cancel?.(); app._game = null;
  if (location.hash !== currentPage) { lastPage = currentPage; currentPage = location.hash || '#/'; }
  checkLevel();
  const [path, query] = location.hash.slice(2).split('?'), [page, arg] = path.split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  const pages = { '': () => home(), k: () => kanjiPage(arg), browse, study: () => home(true), quiz, match: () => M.match({ app, link }), crossword: () => G.crossword({ app, link }), games: gamesHub, sets: () => sets(arg), progress, challenge: () => C.challenge({ app, link }), wordsearch: () => P.wordsearch({ app, link }), swim: () => FG.swim({ app, link }), fishing: () => FG.fishing({ app, link }), chase: () => FG.chase({ app, link }), memory: () => P.memory({ app, link }), draw: () => drawPage(arg), feedback: feedbackPage, settings: () => settings(new URLSearchParams(query).get('s'), new URLSearchParams(query).get('t')), account: () => { location.replace(`#/settings?s=account${arg ? '&t=' + arg : ''}`); }, about, search: () => searchPage(new URLSearchParams(query).get('q') || '') };
  const navPage = GAMES.some(x => x[0] === page) ? 'games' : page === 'study' ? '' : page;
  document.querySelectorAll('nav a').forEach(a => { const on = a.hash === '#/' + navPage; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  if (page !== 'search') qInput.value = '';
  scrollTo(0, 0);
  const me = token;
  Promise.resolve().then(pages[page] || home).then(() => { if (me === token) jpTitle(pages[page] ? page : ''); }).catch(fail);
}
// A small Japanese name after each page title.
const JP = { '': '暗記カード', study: '暗記カード', quiz: 'クイズ', games: 'ゲーム', match: 'マッチング', memory: '神経衰弱', wordsearch: '言葉探し', crossword: 'クロスワード', swim: '泳いで食べよう', fishing: '釣り', chase: 'サメから逃げろ',
  challenge: '挑戦', draw: '書き取り', browse: '漢字一覧', sets: '学習セット', progress: '進歩', settings: '設定', account: 'アカウント', feedback: 'ご意見', about: '出典', search: '検索' };
function jpTitle(page) { const h = app.querySelector(':scope > h1, :scope > .stage > h1:first-child'); if (h && JP[page] && !h.querySelector('.jp-sub')) h.insertAdjacentHTML('beforeend', ` <span class="jp-sub" lang="ja">${JP[page]}</span>`); }
const fail = e => { console.error(e); app.innerHTML = `<div class="card"><h1>Something went wrong</h1><p>${esc(e.message || e)}</p><p class="muted">Try reloading the page. If you opened index.html straight from a folder, start the site with start.bat instead.</p></div>`; };
H.setupPad({ button: document.getElementById('pad-btn'), link });
document.getElementById('search').onsubmit = e => { e.preventDefault(); const q = qInput.value.trim(); if (q) location.hash = '#/search?' + new URLSearchParams({ q }); };
document.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b) S.speak(b.dataset.say); });
document.addEventListener('keydown', e => {
  if (!keys || ((e.ctrlKey || e.metaKey || e.altKey) && !keys.mods) || e.repeat || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.target.closest?.('a') && e.key === 'Enter') return;
  if (keys(e)) e.preventDefault();
});
addEventListener('hashchange', route);
// Progress downloaded from the account: redraw with it.
addEventListener('fude:remote', () => { Pf.apply(); route(); });
S.init().then(() => {
  Pf.apply();
  Acc.onChange(paintAccountLink); paintAccountLink(); Acc.boot(); paintSeal();
  // Open on the chosen start page (only when the address has no page in it).
  const start = Pf.general().start; if (start !== 'home' && Pf.PAGES[start] && ['', '#', '#/'].includes(location.hash)) history.replaceState(null, '', '#/' + start);
  route();
}).catch(fail);
