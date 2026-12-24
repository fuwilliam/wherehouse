/** Seeded, [0,1). Same seed, same game: never use Math.random() or Date for anything that affects play. */
export type Rng = () => number;
export interface Learned { concept: string; label: string }
export interface GameResult { score: number; won: boolean; headline: string; again: string; learned: Learned[]; grid?: string } // grid: short block-character summary for sharing, no emoji
export interface GameProps {
  /** True: start with the tutorial. False: skip it. Undefined: a saved run, which knows where it was. */
  tutorial?: boolean;
  seed: string; best: number; firstTime: boolean; // firstTime: teach the core move by doing, in under 60 seconds
  /** Call on every change. */
  onProgress: (p: { round: number; rounds: number; score: number }) => void;
  onEnd: (r: GameResult) => void;
  /** Resume point. Save small JSON after each move; it comes back as `saved` after a reload. */
  save: (state: unknown) => void; saved?: unknown;
}
export function makeRng(seed: string): Rng { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const pick = <T,>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
