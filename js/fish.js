// Zakodou's fish: levels from the kanji you learn, a bigger fish every 10 levels, and the fish drawings.
import * as S from './store.js?v=20261130174921';

/** Every 10 levels you become a bigger fish. Level 100 is the whale. */
export const RANKS = [
  { jp: '雑魚', name: 'Zako', en: 'small fry', body: '#8fb8c9', belly: '#e3f1f6', fin: '#6f9fb3', rx: 34, ry: 20 },
  { jp: 'メダカ', name: 'Medaka', en: 'rice fish', body: '#e9b44c', belly: '#fbecc6', fin: '#d39a2c', rx: 36, ry: 19 },
  { jp: 'イワシ', name: 'Iwashi', en: 'sardine', body: '#5d86b3', belly: '#e8eef5', fin: '#4a6f99', rx: 40, ry: 17, dots: true },
  { jp: 'アジ', name: 'Aji', en: 'horse mackerel', body: '#7ea6a1', belly: '#eef3f1', fin: '#c9b45a', rx: 40, ry: 19, line: true },
  { jp: 'サバ', name: 'Saba', en: 'mackerel', body: '#3f7f8f', belly: '#eef5f6', fin: '#2f6573', rx: 42, ry: 18, waves: true },
  { jp: 'タイ', name: 'Tai', en: 'sea bream', body: '#e8607a', belly: '#fde1e6', fin: '#d24660', rx: 38, ry: 25, sparkle: true },
  { jp: 'カツオ', name: 'Katsuo', en: 'skipjack', body: '#33507a', belly: '#dfe6ef', fin: '#263d5e', rx: 42, ry: 22, stripes: true },
  { jp: 'マグロ', name: 'Maguro', en: 'tuna', body: '#1f3d6b', belly: '#d7dfea', fin: '#e0b83a', rx: 46, ry: 23, finlets: true },
  { jp: 'カジキ', name: 'Kajiki', en: 'marlin', body: '#2d5f9e', belly: '#dce8f5', fin: '#1d4677', rx: 44, ry: 19, bill: true, sail: true },
  { jp: 'サメ', name: 'Same', en: 'shark', body: '#7c8c99', belly: '#eef1f3', fin: '#66757f', rx: 46, ry: 20, shark: true },
  { jp: 'クジラ', name: 'Kujira', en: 'whale', body: '#3a6fa8', belly: '#cfe2f3', fin: '#2d5a8a', rx: 48, ry: 27, whale: true },
];
export const MAX_LEVEL = 100;
/** Total XP needed to reach a level: a gentle curve, so early levels come quickly. */
export const xpFor = level => Math.round(4 * Math.pow(Math.max(0, level - 1), 1.6));
/** XP from your kanji: 1 for each kanji you've started, 3 once it's known (or marked as learned). */
export function xpOf() {
  let xp = 0;
  for (const k of S.data.kanji) { const st = S.status(k.c); xp += st === 'known' || S.isLearned(k.c) ? 3 : st === 'learning' ? 1 : 0; }
  return xp;
}
export const rankOf = level => level >= MAX_LEVEL ? RANKS.length - 1 : Math.min(RANKS.length - 2, Math.floor((level - 1) / 10));
export function levelInfo(xp = xpOf()) {
  let level = 1; while (level < MAX_LEVEL && xpFor(level + 1) <= xp) level++;
  const rank = rankOf(level), next = level < MAX_LEVEL ? xpFor(level + 1) : null, from = xpFor(level);
  const nextRankLevel = level >= MAX_LEVEL ? null : rank === RANKS.length - 2 ? MAX_LEVEL : (rank + 1) * 10 + 1;
  return { xp, level, rank, fish: RANKS[rank], from, next, pct: next ? (xp - from) / (next - from) : 1, nextRankLevel, nextFish: nextRankLevel ? RANKS[rankOf(nextRankLevel)] : null };
}

/** A cute fish facing right, as SVG markup. opts: { kanji, label, cls, flip } */
export function fishSVG(rank = 0, opts = {}) {
  const f = RANKS[rank] || RANKS[0], cx = 64, cy = 42, { rx, ry } = f, nose = cx + rx, tailX = cx - rx + 4;
  const id = 'f' + Math.random().toString(36).slice(2, 8);
  const parts = [];
  if (f.whale) {
    parts.push(`<path d="M${tailX + 2} ${cy - 2} C${tailX - 10} ${cy - 6} ${tailX - 16} ${cy - 18} ${tailX - 18} ${cy - 22} C${tailX - 8} ${cy - 18} ${tailX - 2} ${cy - 14} ${tailX + 4} ${cy - 8} Z M${tailX + 2} ${cy - 2} C${tailX - 10} ${cy + 2} ${tailX - 16} ${cy + 12} ${tailX - 18} ${cy + 16} C${tailX - 8} ${cy + 12} ${tailX - 2} ${cy + 8} ${tailX + 6} ${cy + 4} Z" fill="${f.fin}"/>`);
    parts.push(`<path d="M${tailX} ${cy} C${tailX + 6} ${cy - ry - 4} ${nose - 6} ${cy - ry - 6} ${nose} ${cy - 4} C${nose + 2} ${cy + ry - 6} ${tailX + 20} ${cy + ry + 2} ${tailX} ${cy} Z" fill="${f.body}"/>`);
    parts.push(`<path d="M${tailX + 14} ${cy + 6} C${tailX + 30} ${cy + ry - 2} ${nose - 14} ${cy + ry - 4} ${nose - 2} ${cy + 4} C${nose - 18} ${cy + 10} ${tailX + 30} ${cy + 12} ${tailX + 14} ${cy + 6} Z" fill="${f.belly}"/>`);
    for (let i = 0; i < 4; i++) parts.push(`<path d="M${nose - 30 + i * 6} ${cy + 9} q2 4 4 0" stroke="${f.fin}" stroke-width="1.2" fill="none" opacity=".6"/>`);
    parts.push(`<path d="M${cx + 16} ${cy - ry - 2} q-4 -10 -10 -12 M${cx + 16} ${cy - ry - 2} q2 -10 8 -13 M${cx + 16} ${cy - ry - 2} v-12" stroke="#7cc8f0" stroke-width="2.4" stroke-linecap="round" fill="none"/>`);
  } else {
    // tail
    parts.push(`<path d="M${tailX + 6} ${cy} L${tailX - 16} ${cy - ry * .8} Q${tailX - 8} ${cy} ${tailX - 16} ${cy + ry * .8} Z" fill="${f.fin}"/>`);
    // dorsal fin
    if (f.shark) parts.push(`<path d="M${cx - 8} ${cy - ry + 3} L${cx + 2} ${cy - ry - 18} L${cx + 14} ${cy - ry + 4} Z" fill="${f.fin}"/>`);
    else if (f.sail) parts.push(`<path d="M${cx - 24} ${cy - ry + 4} Q${cx - 6} ${cy - ry - 22} ${cx + 20} ${cy - ry + 2} Z" fill="${f.fin}" opacity=".9"/>`);
    else parts.push(`<path d="M${cx - 14} ${cy - ry + 3} Q${cx - 2} ${cy - ry - 12} ${cx + 10} ${cy - ry + 2} Z" fill="${f.fin}"/>`);
    if (f.bill) parts.push(`<path d="M${nose - 4} ${cy - 3} L${nose + 26} ${cy - 1} L${nose - 4} ${cy + 3} Z" fill="${f.fin}"/>`);
    // body and belly
    parts.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${f.body}"/>`);
    parts.push(`<clipPath id="${id}"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/></clipPath>`);
    parts.push(`<g clip-path="url(#${id})"><ellipse cx="${cx + 4}" cy="${cy + ry * .75}" rx="${rx}" ry="${ry * .62}" fill="${f.belly}"/>`);
    if (f.dots) for (let i = 0; i < 6; i++) parts.push(`<circle cx="${cx - 22 + i * 9}" cy="${cy + 2}" r="2" fill="#2c4f78" opacity=".7"/>`);
    if (f.line) parts.push(`<path d="M${cx - rx} ${cy} Q${cx} ${cy - 6} ${nose} ${cy - 2}" stroke="#56807b" stroke-width="2" fill="none" stroke-dasharray="3 2"/>`);
    if (f.waves) for (let i = 0; i < 4; i++) parts.push(`<path d="M${cx - 30 + i * 13} ${cy - ry} q4 6 0 12 q-4 6 0 12" stroke="#1d4e59" stroke-width="2.4" fill="none" opacity=".75"/>`);
    if (f.stripes) for (let i = 0; i < 4; i++) parts.push(`<path d="M${cx - 30 + i * 9} ${cy + 3} L${cx - 18 + i * 9} ${cy + ry}" stroke="#4d6e99" stroke-width="2.2" opacity=".8"/>`);
    if (f.sparkle) for (const [x, y] of [[cx - 18, cy - 8], [cx - 4, cy - 12], [cx + 8, cy - 4], [cx - 12, cy + 4]]) parts.push(`<circle cx="${x}" cy="${y}" r="1.8" fill="#7fd3ff" opacity=".9"/>`);
    if (f.shark) for (let i = 0; i < 3; i++) parts.push(`<path d="M${nose - 30 + i * 4} ${cy - 6} q-2 6 0 12" stroke="#55626b" stroke-width="1.5" fill="none"/>`);
    parts.push('</g>');
    if (f.finlets) for (let i = 0; i < 4; i++) parts.push(`<path d="M${cx - 30 + i * 6} ${cy + ry - 2} l3 5 l3 -5 Z M${cx - 30 + i * 6} ${cy - ry + 2} l3 -5 l3 5 Z" fill="${f.fin}"/>`);
    // side fin
    parts.push(`<path d="M${cx + 6} ${cy + 6} q-12 4 -14 14 q10 -2 16 -10 Z" fill="${f.fin}" opacity=".9"/>`);
  }
  // face: eye, shine, blush, smile
  const ex = f.whale ? nose - 16 : nose - 15, ey = cy - (f.whale ? 4 : 6);
  parts.push(`<circle cx="${ex}" cy="${ey}" r="7.5" fill="#fff"/><circle cx="${ex + 1.5}" cy="${ey + .5}" r="4.4" fill="#1b2430"/><circle cx="${ex + 3}" cy="${ey - 1.5}" r="1.6" fill="#fff"/>`);
  parts.push(`<ellipse cx="${ex - 4}" cy="${ey + 10}" rx="4.5" ry="2.6" fill="#ff8fa6" opacity=".55"/>`);
  parts.push(`<path d="M${nose - 7} ${cy + 4} q3 3 6 0" stroke="#1b2430" stroke-width="1.6" fill="none" stroke-linecap="round"/>`);
  if (opts.kanji) parts.push(`<text x="${cx - 8}" y="${cy + 8}" text-anchor="middle" font-size="${f.whale ? 24 : 22}" font-weight="700" fill="#fff" stroke="#0b2236" stroke-width="3" paint-order="stroke" font-family="var(--jp-serif, serif)" lang="ja">${S.esc(opts.kanji)}</text>`);
  const w = f.bill ? 150 : 130, flip = opts.flip ? ` transform="translate(${w} 0) scale(-1 1)"` : '';
  return `<svg class="fish ${opts.cls || ''}" viewBox="-8 ${f.shark || f.whale ? -4 : 4} ${w} ${f.shark || f.whale ? 84 : 76}" role="img" aria-label="${S.esc(opts.label || `${f.name} (${f.en})`)}"><g${flip}>${parts.join('')}</g></svg>`;
}
