// Short sounds: each loading step climbs a pentatonic scale, a box that slides back clinks. Respects the shared sound switch.
import { soundOn } from '../sound';
let ctx: AudioContext | undefined, out: AudioNode | undefined, hiss: AudioBuffer | undefined;
function open() { if (!ctx) { ctx = new AudioContext(); const squash = ctx.createDynamicsCompressor(), g = ctx.createGain(); g.gain.value = 0.5; g.connect(squash).connect(ctx.destination); out = g; hiss = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ctx.state === 'suspended') void ctx.resume(); return ctx; }
function tone(at: number, f: number, len: number, vol: number, type: OscillatorType = 'triangle', to = f) { const c = open(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(out!); o.start(t); o.stop(t + len + 0.02); }
function puff(at: number, len: number, vol: number, freq: number) { const c = open(), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at; s.buffer = hiss!; f.type = 'bandpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f).connect(g).connect(out!); s.start(t); s.stop(t + len); }
const STEP = [0, 2, 4, 7, 9], note = (i: number) => 261.6 * 2 ** ((STEP[i % 5] + 12 * Math.floor(i / 5)) / 12);
const safe = (f: () => void) => () => { if (soundOn.value) try { f(); } catch { /* no audio device */ } };
/** `combo` is the step, `n` how many boxes went on. */
export const pop = (combo: number, n: number) => safe(() => { tone(0, note(combo), 0.32, 0.3); tone(0, note(combo) * 2, 0.18, 0.1, 'sine'); tone(0, 95, 0.16, 0.45, 'sine', 48); puff(0, 0.12, 0.3, 900 + combo * 220); for (let i = 1; i < Math.min(n, 5); i++) tone(i * 0.028, note(combo + i), 0.12, 0.07); })();
export const clink = safe(() => { tone(0, 1480, 0.07, 0.13, 'square', 1390); tone(0.05, 1110, 0.09, 0.09, 'square', 1050); });
export const finale = safe(() => { tone(0, 65, 0.9, 0.6, 'sine', 32); puff(0, 0.24, 0.5, 400); [0, 2, 4, 5, 7, 9, 10].forEach((i, k) => tone(0.05 + k * 0.06, note(i + 2), 0.5, 0.16)); });
export const tick = safe(() => tone(0, 520, 0.035, 0.07, 'sine'));
export const land = safe(() => { [0, 4, 7, 12].forEach((s) => tone(0, 261.6 * 2 ** (s / 12), 0.7, 0.14)); tone(0, 82, 0.4, 0.4, 'sine', 41); });
/** New boxes arriving. */
export const arrive = safe(() => { tone(0, 196, 0.12, 0.16); tone(0.1, 294, 0.16, 0.16); });
export const door = safe(() => { puff(0, 0.2, 0.3, 700); tone(0.16, 110, 0.14, 0.4, 'square', 60); });
export const drive = safe(() => { tone(0, 62, 0.8, 0.22, 'sawtooth', 128); puff(0, 0.7, 0.2, 260); });
