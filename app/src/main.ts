import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { Game } from './game';
import { runBoard } from './board';
import { decodeCard, drawCard } from './card';
import { applyTheme, C } from './core/theme';
import { parseChallenge } from './scoring';
import { cardBase } from './ui/results';

const q = new URLSearchParams(location.search);
const cv = document.getElementById('stage') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;

async function fontsReady() {
  // Canvas text needs the webfonts loaded first; they are bundled, so this works offline.
  const fams = ['800 40px "Barlow Condensed"', '700 40px "Barlow Condensed"', '600 40px "Barlow Condensed"', '500 40px "Barlow Condensed"', '700 20px "JetBrains Mono"', '500 20px "JetBrains Mono"', '400 20px "JetBrains Mono"', '600 20px "JetBrains Mono"'];
  try { await Promise.all(fams.map((f) => document.fonts.load(f))); } catch { /* fall back to system fonts */ }
}

/** Optional event re-skin (public/theme.json). Network first, cached copy offline, defaults if neither answers within 1.5 s. */
async function loadTheme() {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 1500);
  try {
    const name = q.get('theme');
    const res = await fetch(name && /^[\w-]+$/.test(name) ? `./theme-${name}.json` : './theme.json', { signal: ctl.signal });
    if (res.ok) applyTheme(await res.json());
    // the DOM layer (card-screen buttons, attract tools) reads the same colours as CSS variables
    document.documentElement.style.setProperty('--ice', C.ice);
    document.documentElement.style.setProperty('--volt', C.volt);
  } catch { /* defaults */ } finally { clearTimeout(t); }
}

async function boot() {
  await Promise.all([fontsReady(), loadTheme()]);
  if (location.hash.startsWith('#c=')) {
    // Phone view from the QR code: re-render the card from the URL, no server needed.
    const data = decodeCard(location.hash.slice(3));
    document.body.classList.add('cardview');
    cv.remove();
    if (!data) { ui.textContent = 'Card link is damaged.'; return; }
    const c = document.createElement('canvas');
    drawCard(c, data.r, data.m, 1);
    const a = document.createElement('a');
    a.className = 'btn primary'; a.textContent = 'SAVE IMAGE'; a.download = `scouted-${(data.m.name || 'player').toLowerCase()}.png`;
    c.toBlob((b) => { if (b) a.href = URL.createObjectURL(b); });
    // Challenge a friend: the link carries only initials and the overall score; it opens the game with a "BEAT ABC'S 82" line.
    const vs = `${cardBase(location)}?vs=${encodeURIComponent(`${data.m.name.replace(/[^A-Z0-9]/g, '').slice(0, 3)}-${data.r.overall}`)}`;
    const p = document.createElement('p');
    p.className = 'challenge'; p.textContent = `Think a friend can beat ${data.r.overall}? Send them the game.`;
    const ch = document.createElement('button');
    ch.className = 'btn'; ch.type = 'button'; ch.textContent = 'CHALLENGE A FRIEND';
    ch.addEventListener('click', async () => {
      const share = { title: 'SCOUTED', text: `I scored ${data.r.overall} on SCOUTED. Beat it:`, url: vs };
      try {
        if (navigator.share) { await navigator.share(share); return; }
        await navigator.clipboard.writeText(vs); ch.textContent = 'LINK COPIED';
      } catch { /* share sheet closed */ }
    });
    ui.append(c, a, p, ch);
    return;
  }
  if (q.get('board') === '1') {
    document.title = 'SCOUTED · Live board';
    runBoard(cv);
  } else {
    const seed = q.get('seed');
    const game = new Game(cv, ui, {
      seed: seed ? Number(seed) : undefined,
      fast: q.get('fast') === '1',
      debug: q.get('debug') === '1',
      muted: q.get('mute') === '1',
      challenge: parseChallenge(q.get('vs'))
    });
    (window as unknown as { __scouted: unknown }).__scouted = game.hooks();
  }
  document.body.classList.add('ready');
}

void boot();
if (!q.has('nosw')) registerSW({ immediate: true });
