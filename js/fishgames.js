// Fish minigames: Swim & Eat (swim as a fish with a kanji on it and eat the food with its reading)
// and Fishing (hook the fish that carries the right kanji).
import * as S from './store.js?v=20261130174921';
import { poolSelect, poolFor, focusFirst, countField, readCount, games, clock } from './games.js?v=20261130174921';
import { fishSVG, levelInfo } from './fish.js?v=20261130174921';
const { data, esc, shuffle } = S;
const hira = r => wanakana.toHiragana(String(r).replace(/^-|-$/g, '').replace('.', ''), { passRomaji: true });
/** Readings of a kanji: [display, normalised]. On'yomi follow the katakana/hiragana setting; kun'yomi drop the okurigana dot. */
function readingsOf(k) {
  const out = [], seen = new Set();
  for (const r of [...k.on.map(x => [S.kana(x), hira(x)]), ...k.kun.map(x => [x.replace(/^-|-$/g, '').replace('.', ''), hira(x)])]) if (!seen.has(r[1])) { seen.add(r[1]); out.push(r); }
  return out;
}
/** Decoy readings from other kanji of the same level that aren't readings of k. */
function decoys(k, n) {
  const mine = new Set(readingsOf(k).map(r => r[1])), out = [], used = new Set();
  for (const o of shuffle(data.kanji.filter(o => o !== k && o.lv === k.lv))) {
    const rs = readingsOf(o).filter(r => !mine.has(r[1]) && !used.has(r[1]));
    if (rs.length) { const r = rs[Math.random() * rs.length | 0]; used.add(r[1]); out.push(r); }
    if (out.length === n) break;
  }
  return out;
}
const hearts = n => '❤'.repeat(Math.max(0, n)) + '<span class="muted">' + '♡'.repeat(Math.max(0, 3 - n)) + '</span>';
const myRank = () => levelInfo().rank;

/* ---------- Ocean scenery for the game ponds ---------- */
// Layers, back to front: distant rocks, a school of fish, the reef, swaying kelp, the sandy floor, rising bubbles.
// In Shark Chase they scroll at different speeds, so the river feels deep.
const svgURI = (w, h, body) => `url(&quot;data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}&quot;)`;
const fishShape = (x, y, s, c) => `<g transform='translate(${x} ${y}) scale(${s})' fill='${c}'><ellipse cx='0' cy='0' rx='10' ry='5'/><path d='M-9 0 L-16 -5 L-16 5 Z'/></g>`;
const DECOR = {
  far: [900, 230, `<path d='M0 230 L0 150 Q60 92 130 128 Q190 60 270 118 Q330 82 400 136 Q470 66 560 122 Q640 84 720 132 Q800 96 900 150 L900 230Z' fill='#0c4568' opacity='.55'/>
    <path d='M0 230 L0 185 Q90 150 170 178 Q260 140 350 182 Q440 150 540 180 Q640 146 740 176 Q820 156 900 185 L900 230Z' fill='#0a3a59' opacity='.6'/>`],
  school: [1000, 260, [[120, 60, 1, 5], [520, 150, .8, 7], [820, 50, .9, 4]].map(([x, y, s, n]) =>
    Array.from({ length: n }, (_, i) => fishShape(x + (i % 3) * 26 + (i * 7 % 11), y + Math.floor(i / 3) * 16 + (i % 2) * 6, s, '#0b3c5d')).join('')).join('').replace(/fill='#0b3c5d'/g, "fill='#0b3c5d' opacity='.45'")],
  reef: [620, 190, `
    <ellipse cx='70' cy='182' rx='70' ry='26' fill='#5c6f80'/><ellipse cx='110' cy='176' rx='34' ry='18' fill='#6c8193'/>
    <g stroke='#e86a8a' stroke-width='7' stroke-linecap='round' fill='none'><path d='M200 190 V140 M200 160 L180 132 M200 150 L222 120 M222 120 L230 104 M180 132 L170 116'/></g>
    <g fill='#f4a742'><path d='M300 190 Q280 140 300 110 Q330 92 350 116 Q366 146 340 190 Z' opacity='.9'/></g>
    <g stroke='#c66f20' stroke-width='1.5' fill='none' opacity='.7'><path d='M320 188 L305 120 M320 188 L322 104 M320 188 L342 118'/></g>
    <circle cx='420' cy='176' r='16' fill='#9b6fd1'/><g stroke='#c9a6f5' stroke-width='3' stroke-linecap='round'><path d='M410 164 l-6 -12 M418 161 l-1 -14 M426 162 l5 -13 M432 167 l10 -9'/></g>
    <ellipse cx='520' cy='184' rx='60' ry='20' fill='#4f6273'/><ellipse cx='560' cy='178' rx='24' ry='14' fill='#61788b'/>
    <g fill='#ff7f6e'><circle cx='470' cy='186' r='5'/><circle cx='480' cy='182' r='4'/><circle cx='462' cy='182' r='3'/></g>`],
  sand: [380, 54, `<path d='M0 54 L0 18 Q40 8 90 16 T190 14 T290 18 T380 16 L380 54Z' fill='#dcc58f'/>
    <path d='M0 54 L0 30 Q60 22 130 30 T260 28 T380 30 L380 54Z' fill='#cfb57a'/>
    <path d='M60 26 l4 9 9 1 -7 6 2 9 -8 -5 -8 5 2 -9 -7 -6 9 -1Z' fill='#f08a5d'/>
    <g fill='#f6e7d0' stroke='#d9b98e' stroke-width='1'><path d='M200 34 q10 -12 20 0 z'/><path d='M206 34 v-8 M210 34 v-10 M214 34 v-8' stroke='#c9a77a'/></g>
    <ellipse cx='310' cy='30' rx='6' ry='4' fill='#f1d6e6'/><circle cx='140' cy='36' r='3' fill='#b99a62'/><circle cx='150' cy='40' r='2' fill='#b99a62'/>`],
};
const KELP = (h, c) => `<svg viewBox='0 0 40 ${h}' width='40' height='${h}' aria-hidden='true'><path d='M20 ${h} C8 ${h * .8} 32 ${h * .6} 18 ${h * .4} C6 ${h * .25} 28 ${h * .12} 20 0' stroke='${c}' stroke-width='7' fill='none' stroke-linecap='round'/>
  <path d='M19 ${h * .55} q-12 -6 -14 -16 M21 ${h * .3} q12 -6 12 -16' stroke='${c}' stroke-width='5' fill='none' stroke-linecap='round'/></svg>`;
/** Add scenery to a pond. Returns scroll(x) for moving scenery (Shark Chase); other ponds just drift. */
function decorate(pond) {
  pond.classList.add('decorated');
  const layer = (name, [w, h, body]) => `<div class="deco ${name}" style="background-image:${svgURI(w, h, body)};background-size:${w}px ${h}px;height:${h}px"></div>`;
  const kelps = Array.from({ length: 14 }, (_, i) => `<span class="kelp" style="left:${i * 180 + (i % 2 ? 40 : 0)}px;animation-delay:-${i * .7}s">${KELP(i % 2 ? 150 : 110, i % 2 ? '#2f8f5b' : '#3aa36a')}</span>`).join('');
  const bubbles = Array.from({ length: 14 }, (_, i) => `<i style="left:${(i * 37) % 100}%;width:${4 + i % 4 * 3}px;height:${4 + i % 4 * 3}px;animation-duration:${5 + i % 5}s;animation-delay:-${i * .9}s"></i>`).join('');
  pond.insertAdjacentHTML('afterbegin', `<div class="scenery" aria-hidden="true">${layer('far', DECOR.far)}${layer('school', DECOR.school)}${layer('reef', DECOR.reef)}<div class="kelps">${kelps}</div>${layer('sand', DECOR.sand)}<div class="bubbles">${bubbles}</div></div>`);
  const L = name => pond.querySelector('.deco.' + name), kelpEl = pond.querySelector('.kelps');
  const layers = [[L('far'), .12], [L('school'), .3], [L('reef'), .6], [L('sand'), 1]];
  return x => { for (const [el, f] of layers) el.style.backgroundPositionX = `${-(x * f)}px`; kelpEl.style.transform = `translateX(${-((x * .75) % 360)}px)`; };
}

/* ---------- Swim & Eat ---------- */
export async function swim({ app, link }) {
  const det = await S.load('details');
  app.innerHTML = `<div class="stage card" style="text-align:left"><h1>Swim &amp; Eat</h1>
    <p class="muted">You're a fish with a kanji on it. Swim to the food that shows its reading and eat it. Wrong food costs a heart.</p>
    ${poolSelect(6)}
    ${countField('Kanji', S.countDefault('swim'), 50, 3)}
    <div class="field"><label for="gs">Food speed</label><select id="gs"><option value="0.6">Calm</option><option value="1" selected>Normal</option><option value="1.6">Fast</option></select></div>
    <div class="field"><label for="gm">Show the meaning</label><select id="gm"><option value="1">Yes</option><option value="">No (harder)</option></select></div>
    <p class="small muted">Move with the arrow keys or WASD, or point where to swim (mouse or finger).</p>
    <p><button class="btn main" id="go">Start</button></p></div>`;
  app.querySelector('#go').onclick = () => {
    const v = id => app.querySelector(id).value, pool = poolFor(v('#gp')).filter(k => readingsOf(k).length), n = readCount(app, S.countDefault('swim'), 50, 3), speed = +v('#gs'), meaning = !!v('#gm');
    const pick = () => { const l = []; while (l.length < n) l.push(...focusFirst(pool)); return l.slice(0, n); };
    play(pick());
    function play(list) {
      const me = Symbol(); app._game = me;
      let i = 0, score = 0, lives = 3, right = 0, missedHere = false, foods = [], keysDown = new Set(), target = null, raf = 0, last = 0, lock = false, size = 1;
      const missed = [], began = Date.now();
      app.innerHTML = `<div class="stage card wide swimgame">
        <div class="row swimhud"><span id="sround"></span><span id="sscore"></span><span id="slives" aria-label="Hearts"></span></div>
        <div class="pond" id="pond" tabindex="0" aria-label="Pond. Use the arrow keys to swim.">
          <div class="swimmer" id="me"></div><p class="pondmsg" id="smsg" aria-live="polite"></p></div>
        <p class="small muted center" id="shint"></p></div>`;
      const pond = app.querySelector('#pond'), meEl = app.querySelector('#me'), msg = app.querySelector('#smsg');
      decorate(pond);
      const W = () => pond.clientWidth, H = () => pond.clientHeight, FW = 110; // the fish's width in px
      const p = { x: 40, y: 120, vx: 0, vy: 0, face: 1 };
      const hud = () => { app.querySelector('#sround').textContent = `Kanji ${Math.min(i + 1, list.length)} of ${list.length}`; app.querySelector('#sscore').textContent = `Score ${score}`; app.querySelector('#slives').innerHTML = hearts(lives); };
      const setFish = k => { meEl.innerHTML = fishSVG(myRank(), { kanji: k.c, label: `You: a fish carrying ${k.c}` }); meEl.style.setProperty('--s', size); };
      const round = () => {
        if (i >= list.length || lives <= 0) return end();
        const k = list[i], rs = readingsOf(k), good = rs[Math.random() * Math.min(rs.length, 2) | 0];
        missedHere = false; setFish(k); hud();
        app.querySelector('#shint').innerHTML = meaning ? `<span lang="ja">${esc(k.c)}</span> means ${esc(k.m.slice(0, 3).join(', '))}` : 'Eat the food that shows this kanji\'s reading.';
        foods.forEach(f => f.el.remove());
        const items = shuffle([[...good, true], ...decoys(k, 3).map(r => [...r, false])]);
        foods = items.map(([shown, norm, ok], j) => {
          const el = document.createElement('div'); el.className = 'food'; el.lang = 'ja'; el.innerHTML = `<span>${esc(shown)}</span>`; pond.append(el);
          const ang = Math.random() * Math.PI * 2, sp = (24 + Math.random() * 26) * speed;
          return { el, shown, norm, ok, x: W() * (0.35 + 0.6 * ((j + .5) / items.length)) - 30, y: 30 + Math.random() * (H() - 90), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, ph: Math.random() * 6 };
        });
        lock = false;
      };
      const eat = f => {
        if (lock) return;
        const k = list[i];
        if (f.ok) {
          lock = true; right += !missedHere; score += missedHere ? 5 : 10; S.record(k.c, 'swim', !missedHere); size = Math.min(1.6, size + 0.04);
          f.el.classList.add('eaten'); msg.textContent = `Yum! ${k.c} is read ${f.shown}.`; msg.className = 'pondmsg ok';
          i++; setTimeout(() => { if (app._game === me) { f.el.remove(); round(); } }, 700);
        } else {
          lives--; if (!missedHere) { missedHere = true; missed.push(k.c); }
          f.el.classList.add('yuck'); foods = foods.filter(x => x !== f); setTimeout(() => f.el.remove(), 500);
          msg.textContent = `Yuck! ${f.shown} isn't a reading of ${k.c}.`; msg.className = 'pondmsg no'; hud();
          if (lives <= 0) { lock = true; S.record(k.c, 'swim', false); setTimeout(() => app._game === me && end(), 700); }
        }
      };
      const step = t => {
        if (app._game !== me || !pond.isConnected) return cancelAnimationFrame(raf);
        const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
        // Swimming: keys push, a pointer pulls, water slows you down.
        let ax = 0, ay = 0; const acc = 900;
        if (keysDown.has('left')) ax -= acc; if (keysDown.has('right')) ax += acc; if (keysDown.has('up')) ay -= acc; if (keysDown.has('down')) ay += acc;
        if (target && !ax && !ay) { const dx = target.x - (p.x + FW / 2 * size), dy = target.y - (p.y + FW * .3 * size), d = Math.hypot(dx, dy); if (d > 6) { ax = dx / d * acc; ay = dy / d * acc; } }
        p.vx = (p.vx + ax * dt) * Math.pow(0.06, dt); p.vy = (p.vy + ay * dt) * Math.pow(0.06, dt);
        p.x = Math.max(0, Math.min(W() - FW * size, p.x + p.vx * dt)); p.y = Math.max(0, Math.min(H() - FW * .62 * size, p.y + p.vy * dt));
        if (Math.abs(p.vx) > 15) p.face = p.vx > 0 ? 1 : -1;
        meEl.style.transform = `translate(${p.x + (p.face < 0 ? FW * size : 0)}px, ${p.y}px) scale(${p.face * size}, ${size})`;
        const mouth = { x: p.x + (p.face > 0 ? FW * .88 : FW * .12) * size, y: p.y + FW * .33 * size };
        for (const f of foods) {
          f.x += f.vx * dt; f.y += (f.vy + Math.sin(t / 600 + f.ph) * 14) * dt;
          if (f.x < 0 || f.x > W() - 64) { f.vx *= -1; f.x = Math.max(0, Math.min(W() - 64, f.x)); }
          if (f.y < 0 || f.y > H() - 44) { f.vy *= -1; f.y = Math.max(0, Math.min(H() - 44, f.y)); }
          f.el.style.transform = `translate(${f.x}px, ${f.y}px)`;
          if (!lock && !f.el.classList.contains('yuck') && Math.hypot(mouth.x - (f.x + 32), mouth.y - (f.y + 22)) < 30) { eat(f); break; }
        }
        raf = requestAnimationFrame(step);
      };
      const KEYS = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };
      const down = e => { if (app._game !== me || !pond.isConnected) return removeEventListener('keydown', down); const k = KEYS[e.key]; if (k && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { keysDown.add(k); target = null; e.preventDefault(); } };
      const up = e => { if (app._game !== me || !pond.isConnected) return removeEventListener('keyup', up); const k = KEYS[e.key]; if (k) keysDown.delete(k); };
      addEventListener('keydown', down); addEventListener('keyup', up);
      const aim = e => { const r = pond.getBoundingClientRect(); target = { x: e.clientX - r.left, y: e.clientY - r.top }; };
      pond.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) aim(e); });
      pond.addEventListener('pointerdown', e => { aim(e); pond.focus(); });
      pond.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') target = null; });
      function end() {
        app._game = null; cancelAnimationFrame(raf);
        const ms = Date.now() - began, key = `swim-${list.length}`, best = games()[key], record = lives > 0 && (!best || score > best);
        if (record) games()[key] = score; games().swims = (games().swims || 0) + 1; S.save();
        app.innerHTML = `<div class="stage card"><div class="endfish">${fishSVG(myRank(), { label: 'Your fish' })}</div>
          <h1>${lives > 0 ? 'Full and happy!' : 'Out of hearts'}</h1>
          <p>Score ${score} · ${right} of ${list.length} eaten without a mistake · ${clock(ms)}${record ? ' · New best score' : best ? ` · Best: ${best}` : ''}</p>
          ${missed.length ? `<p>Worth another look:</p><div class="tiles">${missed.map(c => `<a class="tile" lang="ja" href="${link(c)}">${esc(c)}</a>`).join('')}</div>` : ''}
          <p class="row" style="justify-content:center"><button class="btn" id="redo">Same kanji again</button><button class="btn main" id="more">New game</button><a class="btn" href="#/games">Other games</a></p></div>`;
        app.querySelector('#redo').onclick = () => play(list); app.querySelector('#more').onclick = () => play(pick());
      }
      round(); pond.focus(); raf = requestAnimationFrame(step);
    }
  };
}

/* ---------- Fishing ---------- */
export async function fishing({ app, link }) {
  await S.load('details');
  app.innerHTML = `<div class="stage card" style="text-align:left"><h1>Fishing</h1>
    <p class="muted">Fish swim past carrying kanji. Hook the one that matches the clue. Click it, tap it, or press its number.</p>
    ${poolSelect(6)}
    ${countField('Fish to catch', S.countDefault('fishing'), 50, 3)}
    <div class="field"><label for="gk">Clue</label><select id="gk"><option value="meaning">The meaning</option><option value="reading">A reading</option><option value="mix">Either</option></select></div>
    <div class="field"><label for="gs">Fish speed</label><select id="gs"><option value="0.6">Calm</option><option value="1" selected>Normal</option><option value="1.6">Fast</option></select></div>
    <p><button class="btn main" id="go">Start</button></p></div>`;
  app.querySelector('#go').onclick = () => {
    const v = id => app.querySelector(id).value, pool = poolFor(v('#gp')), n = readCount(app, S.countDefault('fishing'), 50, 3), kind = v('#gk'), speed = +v('#gs');
    const pick = () => { const l = []; while (l.length < n) l.push(...focusFirst(pool)); return l.slice(0, n); };
    play(pick());
    function play(list) {
      const me = Symbol(); app._game = me;
      let i = 0, score = 0, caught = 0, misses = 0, raf = 0, last = 0, fish = [], lock = false, missedHere = false;
      const missed = [], began = Date.now();
      app.innerHTML = `<div class="stage card wide fishgame">
        <div class="row swimhud"><span id="fround"></span><span id="fscore"></span></div>
        <p class="clue-big" id="fclue" aria-live="polite"></p>
        <div class="pond fishpond" id="pond"><div class="boat" aria-hidden="true">🎣</div><p class="pondmsg" id="fmsg" aria-live="polite"></p></div></div>`;
      const pond = app.querySelector('#pond'), msg = app.querySelector('#fmsg');
      decorate(pond);
      const W = () => pond.clientWidth, H = () => pond.clientHeight;
      const hud = () => { app.querySelector('#fround').textContent = `Fish ${Math.min(i + 1, list.length)} of ${list.length}`; app.querySelector('#fscore').textContent = `Score ${score}`; };
      const round = () => {
        if (i >= list.length) return end();
        const k = list[i], useReading = kind === 'reading' || (kind === 'mix' && Math.random() < .5), rs = readingsOf(k);
        const clue = useReading && rs.length ? `the kanji read <b lang="ja">${esc(rs[0][0])}</b>` : `the kanji that means <b>${esc(k.m.slice(0, 2).join(', '))}</b>`;
        app.querySelector('#fclue').innerHTML = `Catch ${clue}`;
        missedHere = false; hud(); fish.forEach(f => f.el.remove());
        // Four other fish from the same level, none sharing the clue.
        const others = shuffle(data.kanji.filter(o => o !== k && o.lv === k.lv && (useReading ? !readingsOf(o).some(r => r[1] === rs[0]?.[1]) : !o.m.some(m => k.m.includes(m))))).slice(0, 4);
        const all = shuffle([k, ...others]), lane = (H() - 150) / Math.max(1, all.length - 1);
        fish = all.map((o, j) => {
          const el = document.createElement('button'), dir = Math.random() < .5 ? 1 : -1, rank = Math.random() * 7 | 0;
          el.className = 'swimfish'; el.type = 'button'; el.dataset.n = j + 1;
          el.innerHTML = `${fishSVG(rank, { kanji: o.c, flip: dir < 0, label: o.c })}<kbd class="key">${j + 1}</kbd>`; el.setAttribute('aria-label', `Fish ${j + 1}: ${o.c}`);
          pond.append(el);
          const f = { el, k: o, dir, x: Math.random() * (W() - 120), y: 48 + j * lane, sp: (40 + Math.random() * 40) * speed, ph: Math.random() * 6 };
          el.onclick = () => hook(f);
          return f;
        });
        lock = false;
      };
      const hook = f => {
        if (lock || f.gone) return;
        const k = list[i];
        if (f.k === k) {
          lock = true; caught += !missedHere; score += missedHere ? 5 : 10; S.record(k.c, 'fishing', !missedHere);
          f.el.classList.add('caught'); msg.textContent = `Caught! ${k.c}: ${k.m.slice(0, 2).join(', ')}`; msg.className = 'pondmsg ok';
          i++; setTimeout(() => app._game === me && round(), 900);
        } else {
          misses++; if (!missedHere) { missedHere = true; missed.push(k.c); }
          f.gone = true; f.sp *= 4; f.el.classList.add('fled'); f.el.disabled = true;
          msg.textContent = `That's ${f.k.c} (${f.k.m[0]}). It got away!`; msg.className = 'pondmsg no';
        }
      };
      const step = t => {
        if (app._game !== me || !pond.isConnected) return cancelAnimationFrame(raf);
        const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
        for (const f of fish) {
          f.x += f.dir * f.sp * dt;
          if (f.x > W()) f.x = -110; if (f.x < -110) f.x = W();
          f.el.style.transform = `translate(${f.x}px, ${f.y + Math.sin(t / 500 + f.ph) * 6}px)`;
        }
        raf = requestAnimationFrame(step);
      };
      const keys = e => { if (app._game !== me || !pond.isConnected) return removeEventListener('keydown', keys); const f = fish[+e.key - 1]; if (f && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); hook(f); } };
      addEventListener('keydown', keys);
      function end() {
        app._game = null; cancelAnimationFrame(raf);
        const ms = Date.now() - began, key = `fish-${list.length}`, best = games()[key], record = !best || score > best;
        if (record) games()[key] = score; games().fishing = (games().fishing || 0) + 1; S.save();
        app.innerHTML = `<div class="stage card"><div class="endfish">${fishSVG(myRank(), { label: 'Your fish' })}</div>
          <h1>A good catch!</h1><p>Score ${score} · ${caught} of ${list.length} caught first try · ${misses} miss${misses === 1 ? '' : 'es'} · ${clock(ms)}${record ? ' · New best score' : ` · Best: ${best}`}</p>
          ${missed.length ? `<p>Worth another look:</p><div class="tiles">${missed.map(c => `<a class="tile" lang="ja" href="${link(c)}">${esc(c)}</a>`).join('')}</div>` : ''}
          <p class="row" style="justify-content:center"><button class="btn" id="redo">Same kanji again</button><button class="btn main" id="more">New game</button><a class="btn" href="#/games">Other games</a></p></div>`;
        app.querySelector('#redo').onclick = () => play(list); app.querySelector('#more').onclick = () => play(pick());
      }
      round(); raf = requestAnimationFrame(step);
    }
  };
}

/* ---------- Shark Chase ---------- */
// An endless chase: you only swim up and down while the river carries food past. A shark follows behind and
// slowly closes in, faster as time goes on. The right reading pulls you ahead (three in a row gives an extra
// push), the wrong one lets the shark catch up. You can only get so far ahead. If the shark reaches you, it's over.
export async function chase({ app, link }) {
  await S.load('details');
  app.innerHTML = `<div class="stage card" style="text-align:left"><h1>Shark Chase</h1>
    <p class="muted">A shark is after you! Swim up and down to eat the food that shows your kanji's reading. Right food pulls you ahead,
      three in a row gives an extra burst, wrong food lets the shark catch up. It gets faster the longer you last.</p>
    ${poolSelect(6)}
    <div class="field"><label for="gs">Start speed</label><select id="gs"><option value="0.75">Calm</option><option value="1" selected>Normal</option><option value="1.3">Fast</option></select></div>
    <div class="field"><label for="gm">Show the meaning</label><select id="gm"><option value="1">Yes</option><option value="">No (harder)</option></select></div>
    <p class="small muted">Swim with ↑ and ↓ (or W and S), or point above or below your fish (mouse or finger).</p>
    <p><button class="btn main" id="go">Start</button></p></div>`;
  app.querySelector('#go').onclick = () => {
    const v = id => app.querySelector(id).value, pool = poolFor(v('#gp')).filter(k => readingsOf(k).length), speed0 = +v('#gs'), meaning = !!v('#gm');
    play();
    function play() {
      const me = Symbol(); app._game = me;
      const MAX = 1, START = 0.5, FW = 100, SW = 150, LANES = 4;
      let gap = START, t = 0, dist = 0, streak = 0, eaten = 0, wrongs = 0, raf = 0, last = 0, nextWave = 0.8, over = false;
      let order = focusFirst(pool), oi = 0, k = null, foods = [], target = null;
      const keysDown = new Set(), missed = [];
      app.innerHTML = `<div class="stage card wide chasegame">
        <div class="row swimhud"><span id="cdist">0 m</span><span id="cstreak"></span><span id="cbest"></span></div>
        <div class="gapmeter" role="img" id="gapm" aria-label="Distance from the shark"><span class="gm-shark" aria-hidden="true">🦈</span><div><i id="gapbar"></i></div><span class="small muted">max</span></div>
        <div class="pond chasepond" id="pond" tabindex="0" aria-label="River. Use the up and down arrow keys to swim.">
          <div class="shark" id="shark">${fishSVG(9, { label: 'The shark' })}</div><div class="swimmer chaser" id="me"></div>
          <p class="pondmsg" id="cmsg" aria-live="polite"></p></div>
        <p class="small muted center" id="chint"></p></div>`;
      const pond = app.querySelector('#pond'), meEl = app.querySelector('#me'), sharkEl = app.querySelector('#shark'), msg = app.querySelector('#cmsg');
      const scroll = decorate(pond);
      // gapShown eases toward gap and boost fades away, so bursts and setbacks speed up and slow down smoothly.
      let gapShown = START, boost = 0, scrollX = 0;
      const W = () => pond.clientWidth, H = () => pond.clientHeight, laneY = i => 30 + i * ((H() - 150) / (LANES - 1));
      const p = { y: H() / 2 - 30, vy: 0 };
      let sharkY = p.y;
      const say = (text, ok) => { msg.textContent = text; msg.className = 'pondmsg ' + (ok ? 'ok' : 'no'); };
      const nextKanji = () => {
        if (oi >= order.length) { order = focusFirst(pool); oi = 0; }
        k = order[oi++];
        meEl.innerHTML = fishSVG(myRank(), { kanji: k.c, label: `You: a fish carrying ${k.c}` });
        app.querySelector('#chint').innerHTML = meaning ? `<span lang="ja">${esc(k.c)}</span> means ${esc(k.m.slice(0, 3).join(', '))}` : 'Eat the food that shows your kanji\'s reading.';
        // Food already on its way was for the old kanji: it scatters.
        const old = foods; foods = []; old.forEach(f => f.el.classList.add('gone')); setTimeout(() => old.forEach(f => f.el.remove()), 300);
      };
      const wave = () => {
        // One right reading and two wrong ones, in different lanes.
        const rs = readingsOf(k), good = rs[Math.random() * Math.min(rs.length, 2) | 0], lanes = shuffle([...Array(LANES).keys()]).slice(0, 3);
        const items = [[...good, true], ...decoys(k, 2).map(r => [...r, false])];
        items.forEach(([shown, , ok], j) => {
          const el = document.createElement('div'); el.className = 'food'; el.lang = 'ja'; el.innerHTML = `<span>${esc(shown)}</span>`; pond.append(el);
          foods.push({ el, ok, shown, x: W() + 20 + j * 6, y: laneY(lanes[j]), ph: Math.random() * 6, kanji: k });
        });
      };
      const hud = () => {
        app.querySelector('#cdist').textContent = `${Math.floor(dist)} m`;
        app.querySelector('#cstreak').textContent = streak ? `🔥 ${streak} in a row` : '';
        const bar = app.querySelector('#gapbar'); bar.style.width = `${Math.max(0, gapShown / MAX) * 100}%`; bar.className = gap < .2 ? 'danger' : gap < .4 ? 'warn' : '';
        app.querySelector('#gapm').setAttribute('aria-label', `Distance from the shark: ${Math.round(Math.max(0, gap) / MAX * 100)}%`);
      };
      const eat = f => {
        f.el.remove(); foods = foods.filter(x => x !== f);
        if (f.ok) {
          streak++; eaten++; gap = Math.min(MAX, gap + 0.15); boost = Math.min(1, boost + 0.45); S.record(f.kanji.c, 'chase', true);
          if (streak % 3 === 0) { gap = Math.min(MAX, gap + 0.15); boost = Math.min(1.2, boost + 0.5); say(`Three in a row! A burst of speed. ${f.kanji.c} is ${f.shown}.`, true); }
          else say(`Yum! ${f.kanji.c} is read ${f.shown}.`, true);
          if (gap >= MAX) msg.textContent += ' You\'re as far ahead as you can get.';
          nextKanji();
        } else {
          streak = 0; wrongs++; gap -= 0.18; boost = Math.max(-0.45, boost - 0.45); S.record(f.kanji.c, 'chase', false); if (!missed.includes(f.kanji.c)) missed.push(f.kanji.c);
          say(`Yuck! ${f.shown} isn't a reading of ${f.kanji.c}. The shark gains on you!`, false);
          pond.classList.remove('hurt'); void pond.offsetWidth; pond.classList.add('hurt');
        }
      };
      const step = now => {
        if (app._game !== me || !pond.isConnected) return cancelAnimationFrame(raf);
        const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt;
        // Everything speeds up over time; the shark closes in a little faster too.
        boost *= Math.exp(-dt * 1.1);
        const speed = Math.min(2.6, speed0 * (1 + t / 60)), flow = 150 * speed * (1 + boost);
        scrollX += flow * dt; scroll(scrollX);
        dist += flow * dt / 30;
        gap -= (0.03 + Math.min(0.06, t / 2500)) * speed0 * dt;
        // Up and down: keys push, a pointer pulls, water slows you down.
        let ay = 0; const acc = 1500;
        if (keysDown.has('up')) ay -= acc; if (keysDown.has('down')) ay += acc;
        if (target !== null && !ay) { const d = target - (p.y + FW * .3); if (Math.abs(d) > 6) ay = Math.sign(d) * Math.min(acc, Math.abs(d) * 18); }
        p.vy = (p.vy + ay * dt) * Math.pow(0.03, dt); p.y = Math.max(0, Math.min(H() - FW * .62, p.y + p.vy * dt));
        gapShown += (Math.max(0, gap) - gapShown) * (1 - Math.exp(-dt * 3.5));
        const px = 30 + SW * .75 + gapShown * (W() * .55 - SW);
        meEl.style.transform = `translate(${px}px, ${p.y}px)`;
        // The shark follows your height, a little behind.
        sharkY += (p.y - 10 - sharkY) * Math.min(1, dt * 1.6);
        sharkEl.style.transform = `translate(${10 + Math.sin(t * 3) * 4}px, ${sharkY}px)`;
        nextWave -= dt; if (nextWave <= 0) { wave(); nextWave = Math.max(1.1, 2.6 / Math.sqrt(speed)); }
        const mouth = { x: px + FW * .88, y: p.y + FW * .33 };
        for (const f of [...foods]) {
          f.x -= flow * dt; f.el.style.transform = `translate(${f.x}px, ${f.y + Math.sin(now / 400 + f.ph) * 6}px)`;
          if (f.x < -80) { f.el.remove(); foods = foods.filter(x => x !== f); continue; }
          if (!over && Math.hypot(mouth.x - (f.x + 32), mouth.y - (f.y + 22)) < 32) eat(f);
        }
        hud();
        if (gap <= 0 && !over) return caught();
        raf = requestAnimationFrame(step);
      };
      const KEYS = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };
      const down = e => { if (app._game !== me || !pond.isConnected) return removeEventListener('keydown', down); const d = KEYS[e.key]; if (d && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { keysDown.add(d); target = null; e.preventDefault(); } };
      const up = e => { if (app._game !== me || !pond.isConnected) return removeEventListener('keyup', up); const d = KEYS[e.key]; if (d) keysDown.delete(d); };
      addEventListener('keydown', down); addEventListener('keyup', up);
      const aim = e => { target = e.clientY - pond.getBoundingClientRect().top; };
      pond.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) aim(e); });
      pond.addEventListener('pointerdown', e => { aim(e); pond.focus(); });
      pond.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') target = null; });
      function caught() {
        over = true; app._game = null; cancelAnimationFrame(raf);
        sharkEl.classList.add('bite');
        const m = Math.floor(dist), key = 'chase-best', prev = games()[key] || 0, record = m > prev;
        if (record) games()[key] = m; games().chases = (games().chases || 0) + 1; S.save();
        setTimeout(() => {
          if (!app.querySelector('#shark')) return;
          app.innerHTML = `<div class="stage card"><div class="endfish">${fishSVG(9, { label: 'The shark' })}</div>
            <h1>The shark caught you!</h1>
            <p>You swam <b>${m} m</b> and ate ${eaten} right food${eaten === 1 ? '' : 's'} (${wrongs} wrong)${record ? ' · <b>New record!</b>' : prev ? ` · Best: ${prev} m` : ''}</p>
            ${missed.length ? `<p>Worth another look:</p><div class="tiles">${missed.map(c => `<a class="tile" lang="ja" href="${link(c)}">${esc(c)}</a>`).join('')}</div>` : ''}
            <p class="row" style="justify-content:center"><button class="btn main" id="more">Swim again</button><a class="btn" href="#/games">Other games</a></p></div>`;
          app.querySelector('#more').onclick = play;
        }, 900);
      }
      app.querySelector('#cbest').textContent = games()['chase-best'] ? `Best ${games()['chase-best']} m` : '';
      nextKanji(); hud(); pond.focus(); raf = requestAnimationFrame(step);
    }
  };
}
