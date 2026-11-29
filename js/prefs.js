// General and appearance preferences. They are applied to <html> as data attributes and CSS
// variables, so every page picks them up without re-rendering.
import * as S from './store.js?v=20261129170233';

export const THEMES = { system: 'Ocean (follows my device)', ocean: 'Ocean · shallows (light)', deepsea: 'Ocean · deep sea (dark)', light: 'Paper (plain light)', dark: 'Ink (plain dark)', sepia: 'Sepia (warm paper)', black: 'Black (for OLED screens)', contrast: 'High contrast' };
// Accent colour: [for light themes, for dark themes]
export const ACCENTS = {
  ocean: ['Ocean', '#0f6fa5', '#5cc8f0'], indigo: ['Indigo', '#2f4b7c', '#9db8ea'], vermilion: ['Vermilion', '#b8402a', '#ee8a72'], green: ['Pine', '#2f7a55', '#7fcfa3'],
  purple: ['Wisteria', '#6a4c93', '#c3a6ec'], teal: ['Teal', '#1f6f78', '#7fd0d6'], gold: ['Gold', '#8a6414', '#e0bd6a'], pink: ['Sakura', '#a23a6b', '#f09cc3'],
};
export const FONTS = {
  mincho: ['Mincho (printed, with brush strokes)', '"Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", "BIZ UDPMincho", "MS PMincho", serif'],
  textbook: ['Textbook (handwriting style)', '"UD Digi Kyokasho N-R", "UD デジタル 教科書体 N-R", "UD Digi Kyokasho NK-R", "Klee One", "Yu Mincho", serif'],
  gothic: ['Gothic (plain)', '"Yu Gothic UI", "Yu Gothic", "Hiragino Sans", "Noto Sans JP", Meiryo, sans-serif'],
  ud: ['UD Gothic (easy to read)', '"BIZ UDPGothic", "BIZ UDGothic", "Yu Gothic UI", "Hiragino Sans", "Noto Sans JP", sans-serif'],
};
export const PAGES = { home: 'Flashcards', quiz: 'Quiz', games: 'Games', draw: 'Draw', browse: 'Browse', sets: 'Study sets', progress: 'Progress', challenge: 'Challenge' };
const NAV = ['home', 'quiz', 'games', 'draw', 'browse', 'sets', 'progress'];

export const LOOK_DEFAULTS = { theme: 'system', accent: 'ocean', text: 100, kanjiFont: 'mincho', jpFont: 'gothic', width: 'normal', density: 'comfy', corners: 'round', motion: 'system', keys: 'on' };
export const GENERAL_DEFAULTS = { start: 'home', nav: NAV, speech: 'on', rate: 0.9, voice: '', strokeNums: 'on' };
export const look = () => ({ ...LOOK_DEFAULTS, ...S.state.settings.look });
export const general = () => ({ ...GENERAL_DEFAULTS, ...S.state.settings.general });
export const NAV_ITEMS = NAV;

export function setLook(key, value) { S.state.settings.look = { ...S.state.settings.look, [key]: value }; S.save(); apply(); }
export function setGeneral(key, value) { S.state.settings.general = { ...S.state.settings.general, [key]: value }; S.save(); apply(); }
export function resetLook() { delete S.state.settings.look; S.save(); apply(); }
export function resetGeneral() { delete S.state.settings.general; S.save(); apply(); }

const dark = matchMedia('(prefers-color-scheme: dark)');
export function apply() {
  const L = look(), G = general(), root = document.documentElement;
  const isDark = L.theme === 'dark' || L.theme === 'black' || L.theme === 'deepsea' || (L.theme === 'system' && dark.matches);
  Object.assign(root.dataset, { theme: L.theme, width: L.width, density: L.density, corners: L.corners, motion: L.motion, keys: L.keys, speech: G.speech });
  const a = ACCENTS[L.accent] || ACCENTS.indigo, ai = L.theme === 'contrast' ? '#0a2a8a' : isDark ? a[2] : a[1];
  root.style.setProperty('--ai', ai);
  root.style.setProperty('--ai-soft', `color-mix(in srgb, ${ai} ${isDark ? 22 : 13}%, var(--card))`);
  root.style.setProperty('--jp-serif', (FONTS[L.kanjiFont] || FONTS.mincho)[1]);
  root.style.setProperty('--jp', (FONTS[L.jpFont] || FONTS.gothic)[1]);
  root.style.fontSize = `${Math.min(140, Math.max(80, +L.text || 100))}%`;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', ai);
  // Menu: show only the chosen items (Settings always stays, so it can't be lost).
  document.querySelectorAll('nav a').forEach(el => { const id = el.hash.slice(2) || 'home'; el.hidden = id !== 'settings' && id !== 'account' && !G.nav.includes(id); });
}
dark.addEventListener('change', apply);
