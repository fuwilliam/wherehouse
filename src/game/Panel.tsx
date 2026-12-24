import { useState } from 'preact/hooks'; import Text from '../Text'; import type { Violation } from '../fluff';
import { paint } from './edit'; import { TRUCKS, receipt, review, waiting, type Law, type State } from './engine'; import { TECH, idleName } from './techniques';
export interface Notes { state: 'off' | 'wait' | 'done' | 'unread'; sql: string; list: Violation[]; tidied?: string }
export const money = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en')}`;
const Code = ({ sql, marks }: { sql: string; marks?: Set<number> }) => <pre class="gb-code">{sql.split('\n').map((l, i) => <span key={i} class={`gb-line ${marks?.has(i + 1) ? 'marked' : ''}`}>{paint(l).map((b, j) => (b.kind ? <span key={j} class={b.kind}>{b.text}</span> : b.text))}{'\n'}</span>)}</pre>;
export function Receipt({ s }: { s: State }) {
  const r = receipt(s), row = (label: string, n: string | number, value: number) => <li><span>{label} <i>{n}</i></span><b>{money(value)}</b></li>;
  return <ul class="gb-receipt">{row('Boxes', s.size - waiting(s).length, r.boxes)}{row('Trucks', s.sent, r.trucks)}{row('Hours', s.time, r.hours)}{r.fresh > 0 && row('New', s.fresh.map((t) => TECH[t].name).join(', '), r.fresh)}{r.style > 0 && row('Clean SQL', '', r.style)}<li class="total"><span>Total</span><b>{money(r.total)}</b></li></ul>;
}
/** The trucks still waiting outside. Each one fades when it leaves. */
export const Trucks = ({ left }: { left: number }) => <span class="gb-trucks"><span aria-hidden="true">{Array.from({ length: TRUCKS }, (_, i) => <svg key={i} class={i < left ? '' : 'sent'} viewBox="0 0 34 20"><rect x="1" y="2" width="20" height="13" rx="1.5" fill="none" stroke="currentColor" stroke-width="2" /><path d="M23 6h5l5 5v5H23z" fill="#ffd23f" /><circle cx="7" cy="17" r="2.6" fill="currentColor" /><circle cx="27" cy="17" r="2.6" fill="currentColor" /></svg>)}</span>{left === 1 ? 'Last truck' : `${left} trucks left`}</span>;
export function Review({ s }: { s: State }) { const { stars, text } = review(s); return <figure class="gb-review"><div role="img" aria-label={`${stars} of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} class={i <= stars ? 'on' : ''} />)}</div><blockquote>{text}</blockquote></figure>; }
function Mine({ notes, sql }: { notes: Notes; sql: string }) {
  const [tidy, setTidy] = useState(false), on = notes.state === 'done';
  return <div class="gb-style"><Code sql={on && tidy && notes.tidied ? notes.tidied : sql} marks={on && !tidy ? new Set(notes.list.map((v) => v.line)) : undefined} />{on && !tidy && notes.list.length > 0 && <ul>{notes.list.slice(0, 4).map((v, i) => <li key={i}><b>Line {v.line}</b> <Text>{v.text}</Text></li>)}{notes.list.length > 4 && <li>+{notes.list.length - 4} more</li>}</ul>}{on && !!notes.tidied && notes.tidied.trim() !== notes.sql.trim() && <div><button type="button" class="gb-chip" onClick={() => setTidy(!tidy)}>{tidy ? 'Show mine' : 'Tidy'}</button></div>}</div>;
}
/** The one-truck answer, and the player's query with style notes. Closed until asked for. */
export function Details({ s, law, notes, worth, watch }: { s: State; law: Law; notes: Notes; worth?: number; watch?: () => void }) {
  const [mine, setMine] = useState(false), T = (id: boolean, label: string) => <button type="button" role="tab" aria-selected={mine === id} class="gb-chip" onClick={() => setMine(id)}>{label}</button>;
  return <><div class="gb-tabs" role="tablist">{T(false, 'One truck')}{T(true, 'Your query')}</div>
    <div class="gb-tab">{!mine ? <><Code sql={law.one} /><p><Text>{law.how}</Text></p><div class="gb-cast"><button type="button" class="gb-chip" disabled={!watch} onClick={watch}>Watch</button>{!!worth && <span>{money(worth)}</span>}</div></> : <><Mine notes={notes} sql={s.last ?? ''} />{s.idle.length > 0 && <p class="gb-dim">Changed nothing: {s.idle.map(idleName).join(', ')}</p>}</>}</div></>;
}
