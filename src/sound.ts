import { signal } from '@preact/signals';
const KEY = 'wherehouse.sound';
export const soundOn = signal((() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })());
let ctx: AudioContext | undefined, bus: AudioNode | undefined;
function open() {
  if (ctx) return; ctx = new AudioContext();
  const soft = ctx.createBiquadFilter(), main = ctx.createGain(), echo = ctx.createDelay(), wet = ctx.createGain(); soft.type = 'lowpass'; soft.frequency.value = 2600; main.gain.value = 0.5; echo.delayTime.value = 0.19; wet.gain.value = 0.16; // a little shaft echo
  soft.connect(main).connect(ctx.destination); soft.connect(echo).connect(wet).connect(main); wet.connect(echo); bus = soft;
}
export const toggleSound = () => { soundOn.value = !soundOn.value; try { localStorage.setItem(KEY, soundOn.value ? 'on' : 'off'); } catch {} play('squeak'); };
const tone = (at: number, f: number, len: number, vol: number, to = f, type: OscillatorType = 'triangle') => {
  const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(bus!); o.start(t); o.stop(t + len + 0.03);
};
const N = [220, 246.9, 277.2, 329.6, 370, 440, 493.9, 554.4, 659.3, 740, 880]; // A major pentatonic, so any order sounds fine
export type Sound = 'tap' | 'link' | 'hit' | 'thud' | 'perfect' | 'down' | 'creak' | 'squeak' | 'strike' | 'coin' | 'over' | 'win';
export function play(name: Sound, step = 0) {
  if (!soundOn.value) return;
  try {
    open(); if (ctx!.state === 'suspended') void ctx!.resume();
    if (name === 'tap') tone(0, 330, 0.06, 0.12, 300);
    if (name === 'link') { tone(0, 330, 0.08, 0.14); tone(0.05, 494, 0.1, 0.12); }
    if (name === 'hit') tone(0, N[Math.min(N.length - 1, 3 + step)], 0.22, 0.16);
    if (name === 'thud') { tone(0, 130, 0.2, 0.3, 62, 'sine'); tone(0.01, 92, 0.26, 0.2, 50, 'sine'); }
    if (name === 'perfect') [440, 554.4, 659.3, 880, 1108.7].forEach((f, i) => tone(i * 0.07, f, 0.3, 0.13));
    if (name === 'down') [659.3, 554.4, 440, 329.6].forEach((f, i) => tone(i * 0.11, f, 0.26, 0.11));
    if (name === 'down' || name === 'creak') for (let i = 0; i < 5; i++) tone(0.1 + i * 0.09, 150 + Math.random() * 60, 0.05, 0.05, 210, 'sawtooth');
    if (name === 'squeak') { tone(0, 700, 0.07, 0.12, 1250, 'sine'); tone(0.09, 1150, 0.1, 0.1, 620, 'sine'); }
    if (name === 'strike') { tone(0, 196, 0.12, 0.24, 98); tone(0.07, 440, 0.2, 0.12, 659); }
    if (name === 'coin') { tone(0, 659, 0.08, 0.1); tone(0.07, 988, 0.2, 0.1); }
    if (name === 'over') [330, 277, 220, 165].forEach((f, i) => tone(i * 0.2, f, 0.4, 0.13));
    if (name === 'win') [440, 554.4, 659.3, 554.4, 659.3, 880].forEach((f, i) => tone(i * 0.12, f, 0.34, 0.13));
  } catch { /* no audio device */ }
}
