// What's printed on the paper that hangs from the rail.
import { plural } from '../shop/jobs';
type G = CanvasRenderingContext2D;
export const CW = 640, CH = 440; const SANS = '"Bricolage Grotesque"', MONO = '"DM Mono"', INK = '#2b1d14', DIM = '#4a3926';
export function wrap(g: G, text: string, x: number, y: number, width: number, line: number, most = 9): number { let row = '', n = 0; for (const w of text.split(' ')) { const next = row ? `${row} ${w}` : w; if (g.measureText(next).width > width && row) { g.fillText(row, x, y + n * line); row = w; if (++n >= most) return n; } else row = next; } g.fillText(row, x, y + n * line); return n + 1; }
const font = (g: G, size: number, weight = 800, face = SANS) => { g.font = `${weight} ${size}px ${face}`; };
/** As big as fits on one line. */
const fit = (g: G, text: string, size: number, width: number, weight = 800, face = SANS) => { do font(g, size, weight, face); while (g.measureText(text).width > width && (size -= 2) > 20); };
export function paper(g: G, color: string, faded: boolean) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.textAlign = 'left'; g.clearRect(0, 0, CW, CH); g.fillStyle = color; g.beginPath(); g.moveTo(0, 0); g.lineTo(CW, 0); for (let x = CW, i = 0; x >= 0; x -= 20, i++) g.lineTo(x, i % 2 ? CH - 14 : CH - 2); g.closePath(); g.fill(); g.globalAlpha = faded ? 0.42 : 1; }
export function stamp(g: G, text: string) { g.globalAlpha = 0.88; g.translate(462, 326); g.rotate(-0.2); g.strokeStyle = g.fillStyle = '#cf2f22'; g.lineWidth = 13; font(g, 80); g.textAlign = 'center'; const w = g.measureText(text).width / 2 + 28; g.beginPath(); g.roundRect(-w, -54, w * 2, 108, 18); g.stroke(); g.fillText(text, 0, 28); }
const money = (g: G, text: string, color = '#177a4b') => { g.fillStyle = color; fit(g, text, 82, 400); g.fillText(text, 34, 388); };

export interface Card { key: string; kind: 'slip' | 'sheet' | 'offer' | 'perk' | 'review'; color?: string; done?: string; click?: () => void; draw: (g: G) => void }
export const fields = (rows: [string, string][], note: string, pay: string) => (g: G) => { const gap = note ? 60 : 68; rows.forEach(([k, v], i) => { const y = 92 + i * gap; g.fillStyle = DIM; font(g, 41, 700, MONO); g.fillText(k, 34, y); g.fillStyle = INK; fit(g, v, 56, 360); g.fillText(v, 256, y); }); if (note) { g.fillStyle = INK; fit(g, note, 40, 572, 700); g.fillText(note, 34, 280); } money(g, pay); };
/** The biggest size at which the text still fits in this height. */
const body = (g: G, text: string, y: number, height: number, most: number, least: number) => { text = text.replace(/ (\d+\.?)$/, '\u00a0$1'); /* no line that is only a number */ let size = most; for (;;) { font(g, size, 700); let row = '', n = 1; for (const w of text.split(' ')) { const next = row ? `${row} ${w}` : w; if (g.measureText(next).width > 572 && row) { n++; row = w; } else row = next; } if (n * size * 1.06 <= height || size <= least) break; size -= 2; } wrap(g, text, 34, y + size * 0.86, 572, size * 1.06, 7); };
export const letter = (who: string, text: string, pay: string) => (g: G) => { g.fillStyle = INK; fit(g, who, 50, 572); g.fillText(who, 34, 80); body(g, text, 98, 208, 60, 34); money(g, pay); };
export const sheet = (name: string, columns: string[]) => (g: G) => { g.fillStyle = '#143a86'; g.fillRect(0, 0, CW, 118); g.fillStyle = '#f3eedf'; fit(g, name, 72, 560, 700, MONO); g.fillText(name, 34, 86); g.fillStyle = INK; font(g, 46, 500, MONO); const two = columns.length > 4; columns.forEach((c, i) => g.fillText(c, two && i % 2 ? 336 : 34, 184 + (two ? i >> 1 : i) * 66)); };
export const offer = (title: string, text: string, sql: string, cost: string) => (g: G) => { g.fillStyle = INK; fit(g, title, 52, 572); g.fillText(title, 34, 84); font(g, 42, 700); wrap(g, text, 34, 136, 572, 46, 2); font(g, 41, 500, MONO); wrap(g, sql, 34, 236, 590, 50, 2); money(g, cost, '#1c4a55'); };
export const perk = (title: string, text: string, cost: string, note = '') => (g: G) => { g.fillStyle = INK; fit(g, title, 56, 572); g.fillText(title, 34, 90); font(g, 50, 700); wrap(g, text, 34, 158, 572, 54, 3); money(g, cost, '#1c4a55'); if (note) { g.fillStyle = INK; g.textAlign = 'right'; font(g, 46, 700); g.fillText(note, 606, 386); g.textAlign = 'left'; } };
export const review = (who: string, stars: number, text: string) => (g: G) => { for (let i = 0; i < 5; i++) { g.fillStyle = i < stars ? '#c96a00' : '#c9bda3'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 11 : 26; g.lineTo(60 + i * 60 + Math.cos(a) * r, 66 + Math.sin(a) * r); } g.closePath(); g.fill(); } g.fillStyle = INK; body(g, text, 112, 240, 54, 32); g.fillStyle = DIM; fit(g, who, 40, 572); g.fillText(who, 34, 396); };
/** The label under a crate: how many are in it, and how many of them the query takes. */
export const LW = 424; /** What the things in a crate have on them, as far as today's slips ask for it. */
export interface Inside { dates?: string; twice?: number; broken?: number; held?: number }
const marksOf = (x: Inside) => [x.twice && `${x.twice} twice`, x.broken && `${x.broken} broken`, x.held && `${x.held} on hold`].filter(Boolean).join(' ');
/** Dates and marks don't fit on one line, so a label with both is taller. */
export const tall = (x?: Inside) => !!x?.dates && !!marksOf(x);
const inside = (g: G, x: Inside) => {
  const rows = [{ text: marksOf(x), color: '#b3261a' }, { text: x.dates ?? '', color: DIM }].filter((p) => p.text); g.textAlign = 'center';
  rows.forEach((p, i) => { g.fillStyle = p.color; fit(g, p.text, rows.length > 1 ? 42 : 44, LW - 20, 700, MONO); g.fillText(p.text, LW / 2, rows.length > 1 ? 94 + i * 42 : 106); }); g.textAlign = 'left';
};
export const crateTag = (item: string, n: number, take = 0, info?: Inside) => (g: G, h: number) => { g.fillStyle = take ? '#ffe2a6' : '#d9cdb4'; g.fillRect(0, 0, LW, h); g.fillStyle = INK; const text = `${take ? `${take} of ` : ''}${n} ${n === 1 ? item : plural(item)}`; fit(g, text, 62, LW - 28, 700, MONO); g.textAlign = 'center'; g.fillText(text, LW / 2, info ? (tall(info) ? 50 : 56) : 68); g.textAlign = 'left'; if (info) inside(g, info); };
/** The label under a thing: its item and tag, and the other columns that are needed today. */
export const tag = (item: string, no: number, twice: boolean, date: string | undefined, off?: string) => (g: G, h: number) => {
  g.fillStyle = '#d9cdb4'; g.fillRect(0, 0, LW, h);
  let room = LW - 28; if (off) { font(g, 44, 700, MONO); g.fillStyle = '#b3261a'; g.textAlign = 'right'; g.fillText(off, LW - 14, 48); g.textAlign = 'left'; room -= g.measureText(off).width + 14; } g.fillStyle = INK; fit(g, item, 60, room, 700, MONO); g.fillText(item, 14, 52); const small = date ? (twice ? 34 : 38) : 44; font(g, small, 700, MONO); g.fillStyle = DIM; g.fillText(`tag ${no}`, 14, 102); if (twice) { const w = g.measureText(`tag ${no} `).width; g.fillStyle = '#b3261a'; g.fillText('x2', 14 + w, 102); } if (date) { g.textAlign = 'right'; g.fillStyle = DIM; g.fillText(date, LW - 14, 102); g.textAlign = 'left'; } };
