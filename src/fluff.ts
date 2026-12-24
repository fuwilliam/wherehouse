/** Real SQLFluff, in its own worker. It loads in the background: never make a player wait for it. */
import { signal } from '@preact/signals';
export interface Violation { code: string; name: string; line: number; pos: number; text: string } // code PRS: SQLFluff couldn't parse it
export const fluffReady = signal<'idle' | 'loading' | 'ready' | 'failed'>('idle');
let worker: Worker | undefined, seq = 0, opening: Promise<void> | undefined; const waiting = new Map<number, [(v: any) => void, (e: Error) => void]>();
const send = <T,>(fn: string, sql = '') => new Promise<T>((ok, no) => {
  if (!worker) { worker = new Worker(new URL('./fluff.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = ({ data: d }) => { const w = waiting.get(d.id); waiting.delete(d.id); w && (d.error ? w[1](new Error(d.error)) : w[0](d.result)); }; worker.onerror = () => { for (const [, no] of waiting.values()) no(new Error('SQLFluff stopped')); waiting.clear(); worker = undefined; opening = undefined; fluffReady.value = 'failed'; }; }
  const id = ++seq; waiting.set(id, [ok, no]); worker.postMessage({ id, fn, sql, base: import.meta.env.BASE_URL.replace(/\/?$/, '/') });
});
export const openFluff = () => (opening ??= (fluffReady.value = 'loading', send<void>('open').then(() => { fluffReady.value = 'ready'; }, (e) => { opening = undefined; fluffReady.value = 'failed'; throw e; })));
export const lint = (sql: string) => openFluff().then(() => send<Violation[]>('lint', sql));
export const tidy = (sql: string) => openFluff().then(() => send<string>('tidy', sql));
