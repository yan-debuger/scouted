/** Visual identity: "combine report" — chalk on ink, ice signal, flare targets, volt highlights.
 * `ice` (primary) and `volt` (accent) can be re-skinned per event from theme.json; see applyTheme. */
export const C = {
  ink: '#0a0d12',
  ink2: '#111720',
  ink3: '#18212d',
  line: '#223041',
  dim: '#5d6b7c',
  chalk: '#eae6da',
  ice: '#5fd4ff',
  flare: '#ff5a36',
  volt: '#e8ff4a',
  paper: '#efeadf',
  paperInk: '#14171c',
  /** The reaction drill's "turns blue" signal. Never themed: the instruction names the colour. */
  signal: '#5fd4ff'
};

/** Event re-skin, loaded from theme.json at boot. Empty strings mean "not set". */
export const EVENT = { name: '', presentedBy: '' };

export interface ThemeFile { primary?: unknown; accent?: unknown; eventName?: unknown; presentedBy?: unknown }

const HEX = /^#[0-9a-f]{6}$/i;
const label = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) : '');

/** Applies a theme.json object. Invalid or missing fields keep the default, so a typo can't break the booth. Returns the fields applied. */
export function applyTheme(t: ThemeFile | null | undefined): string[] {
  const used: string[] = [];
  if (!t || typeof t !== 'object') return used;
  if (typeof t.primary === 'string' && HEX.test(t.primary)) { C.ice = t.primary; used.push('primary'); }
  if (typeof t.accent === 'string' && HEX.test(t.accent)) { C.volt = t.accent; used.push('accent'); }
  const n = label(t.eventName), p = label(t.presentedBy);
  if (n) { EVENT.name = n.toUpperCase(); used.push('eventName'); }
  if (p) { EVENT.presentedBy = p; used.push('presentedBy'); }
  return used;
}

export const F = {
  display: '"Barlow Condensed", "Arial Narrow", sans-serif',
  mono: '"JetBrains Mono", ui-monospace, Menlo, monospace'
} as const;

export function font(size: number, weight = 700, family: string = F.display): string {
  return `${weight} ${Math.round(size)}px ${family}`;
}

/** Text with letter spacing (canvas letterSpacing where supported). */
export function text(
  g: CanvasRenderingContext2D, s: string, x: number, y: number,
  opts: { size: number; weight?: number; family?: string; color?: string; align?: CanvasTextAlign; base?: CanvasTextBaseline; track?: number; alpha?: number }
): number {
  g.save();
  g.font = font(opts.size, opts.weight ?? 700, opts.family ?? F.display);
  g.fillStyle = opts.color ?? C.chalk;
  g.textAlign = opts.align ?? 'left';
  g.textBaseline = opts.base ?? 'alphabetic';
  if (opts.alpha !== undefined) g.globalAlpha = opts.alpha;
  const ls = opts.track ?? 0;
  (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${ls}px`;
  g.fillText(s, x, y);
  const w = g.measureText(s).width;
  g.restore();
  return w;
}

/** Crop/registration marks in the corners of a rect — the recurring "report" motif. */
export function cropMarks(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, len = 14, color: string = C.dim) {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = 1.5;
  g.beginPath();
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]] as const) {
    g.moveTo(cx, cy + dy * len); g.lineTo(cx, cy); g.lineTo(cx + dx * len, cy);
  }
  g.stroke();
  g.restore();
}

/** Ruler ticks along a horizontal line. */
export function ruler(g: CanvasRenderingContext2D, x: number, y: number, w: number, step: number, color: string = C.line) {
  g.save();
  g.strokeStyle = color;
  g.lineWidth = 1;
  g.beginPath();
  let i = 0;
  for (let px = x; px <= x + w + 0.5; px += step, i++) {
    const h = i % 10 === 0 ? 10 : i % 5 === 0 ? 6 : 3;
    g.moveTo(Math.round(px) + 0.5, y); g.lineTo(Math.round(px) + 0.5, y + h);
  }
  g.stroke();
  g.restore();
}
