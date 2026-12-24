import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameProps } from '../contract'; import { openDuck } from '../duck'; import Text from '../Text';
import Scene, { previewOf, type Act } from './Scene'; import { friendly, judge, run, warm } from './db'; import { BLANK, clause, paint, toBlank, word, type Edit } from './edit'; import * as fx from './fx';
import { BOARDS, DAYS, TRUCKS, attempt, best, credit, deal, lawOf, lessonOf, levelOf, newGame, next, nightly, progress, receipt, restore, result, send, shapeOf, skipSmall, styled, tomorrow, trip, waiting, type Box, type State, type Trip } from './engine';
import { Details, Receipt, Review, Trucks, money, type Notes } from './Panel'; import { TECH, TECHS } from './techniques'; import { fluffReady, lint, openFluff, tidy } from '../fluff'; import './theme.css'; import './game.css';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, mouse = () => matchMedia('(pointer: fine)').matches;
/** Words that need more than themselves when tapped. */
const WORDS: Record<string, string> = { 'row_number()': 'row_number() over (order by __) as hour', 'partition by': 'partition by __' };
// Techniques found in any game. A reason to come back, so it lives outside the saved run.
const SHELF = 'wherehouse.techniques.v1', shelf = (): string[] => { try { const x = JSON.parse(localStorage.getItem(SHELF) ?? '[]'); return Array.isArray(x) ? x.filter((t) => TECH[t]) : []; } catch { return []; } };
interface Seen { sql: string; floor: Box[]; k: Trip; hours?: Map<number, number> }
interface Note { text: string; good?: boolean }
export default function Game({ seed, firstTime, tutorial, saved, save, onProgress, onEnd }: GameProps) {
  const [s, setS] = useState<State>(() => restore(saved) ?? newGame(seed, tutorial ?? firstTime)), [ready, setReady] = useState(false), [slow, setSlow] = useState(false), [seen, setSeen] = useState<Seen>(), [note, setNote] = useState<Note>(), [miss, setMiss] = useState(''), [misses, setMisses] = useState(0), [night, setNight] = useState(''), [act, setAct] = useState<Act>(), [hints, setHints] = useState(0), [open, setOpen] = useState(false), [big, setBig] = useState<number>(), [demo, setDemo] = useState<Box[]>(), [notes, setNotes] = useState<Notes>({ state: 'off', sql: '', list: [] }), [known, setKnown] = useState(shelf), [typing, setTyping] = useState(false), [value, setValue] = useState<number>();
  const law = useMemo(() => lawOf(s), [s.n, s.part]), shape = useMemo(() => shapeOf(s), [s.n, s.part]), lesson = lessonOf(s), level = levelOf(s), learn = !!lesson, area = useRef<HTMLTextAreaElement>(null), edit = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), now = useRef(s), alive = useRef(true), skip = useRef(false), ended = useRef(false), busy = useRef(false), sel = useRef<[number, number]>([0, 0]), stage = useRef<HTMLDivElement>(null), settled = useRef<Promise<void>>(Promise.resolve());
  const put = (n: State) => { now.current = n; setS(n); save(n); };
  const wait = (ms: number) => new Promise<void>((r) => { const t0 = performance.now(), t = setInterval(() => { if (skip.current || !alive.current || performance.now() - t0 >= ms) { clearInterval(t); r(); } }, 12); });
  useEffect(() => { alive.current = true; openDuck().then(() => alive.current && setReady(true), () => {}); if (s.phase === 'over' && lessonOf(s)) put(next(s)); return () => { alive.current = false; }; }, []);
  // Nothing before Tuesday needs these.
  useEffect(() => { if (!ready || s.n < 2) return; void warm(); openFluff().then(() => { const n = now.current; if (alive.current && n.last && n.phase === 'over' && !busy.current) checkStyle(n.last, n.n); }, () => {}); }, [s.n > 1, ready]);
  useEffect(() => { onProgress(progress(s)); if (s.phase === 'done' && !ended.current) { ended.current = true; onEnd(result(s)); } }, [s]);
  const place = (e: Edit, focus = true) => { put({ ...now.current, sql: e.sql }); setNote(undefined); setMiss(''); sel.current = [e.from, e.to]; const a = area.current; if (!a) return; if (a.value !== e.sql) a.value = e.sql; /* now, not next frame, or fast typing lands in the wrong place */ if (focus) { a.focus({ preventScroll: true }); a.setSelectionRange(e.from, e.to); } }, whole = (sql: string) => place({ sql, from: sql.length, to: sql.length }, mouse());
  const refocus = () => { if (mouse()) requestAnimationFrame(() => area.current?.focus({ preventScroll: true })); };
  useEffect(() => { if (s.phase === 'over') { if (!learn) button.current?.focus({ preventScroll: true }); return; } setHints(0); setNote(undefined); setMiss(''); setMisses(0); setOpen(false); sel.current = [s.sql.length, s.sql.length]; refocus(); }, [s.n, s.part, s.phase]);
  // Jiggle what the query would load. While it's unfinished the last preview stays, faded.
  const here = seen?.floor === s.floor ? seen : undefined;
  useEffect(() => { if (!ready || s.phase !== 'write' || act || s.sql.includes(BLANK) || here?.sql === s.sql) return; if (!s.sql.trim()) { setSeen(undefined); return; } let off = false, late = 0; const { floor, sql } = s, trouble = (text: string) => { if (!learn) late = window.setTimeout(() => setNote({ text }), 900); };
    const t = setTimeout(() => run(floor, sql, () => off).then((r) => { if (off || !r) return; const hours = r.result.columns.includes('hour'); if (typeof r.plan !== 'string' && (hours || !lesson?.timed)) setSeen({ sql, floor, k: trip(law, floor, r.plan, shape.limit), hours: hours ? r.plan : undefined }); else if (typeof r.plan !== 'string') setSeen(undefined); else { setSeen(undefined); trouble(r.plan); } }, (e) => { if (!off) trouble(friendly(e)); }), 180); return () => { off = true; clearTimeout(t); clearTimeout(late); };
  }, [ready, s.sql, s.floor, s.phase, !!act]);

  const shake = (px: number, ms: number) => { if (!calm()) stage.current?.animate(Array.from({ length: 12 }, (_, i) => ({ transform: i === 11 ? 'none' : `translate(${(i % 2 ? 1 : -1) * px * (1 - i / 11)}px, ${((i % 3) - 1) * px * 0.4 * (1 - i / 11)}px)` })), ms); };
  /** Boxes hop on step by step. One that doesn't fit wobbles and slides back. Click anywhere to skip. */
  async function load(from: Box[], k: Trip, pace = 1) {
    skip.current = false; const truck: Box[][] = [], aboard: Act['aboard'] = new Map(), single = k.steps.length > 2 && k.steps.every((x) => x.tried.length === 1) ? 0.75 : 1; if (!mouse()) stage.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    for (let i = 0; i < k.steps.length && alive.current; i++) {
      const st = k.steps[i], gap = Math.max(0.55, 1 - i * 0.07) * pace * single, moved = new Set(st.back.map((b) => b.id)), show = (wobble = new Set<number>(), out = false) => setAct({ floor: out ? st.floor : st.floor.filter((b) => !moved.has(b.id)), aboard: new Map(out ? aboard : [...aboard, ...st.back.map((box, j) => [box.id, { box, at: law.spot(st.on.length ? [...truck, st.on] : truck, st.back.slice(0, j + 1), box, shape.width) }] as const)]), wobble, step: i + 1 });
      st.on.forEach((box) => aboard.set(box.id, { box, at: law.spot(truck, st.on, box, shape.width) })); show(); await wait(280 * gap); if (st.on.length) { fx.pop(i, st.on.length); shake(Math.min(5, 1 + st.on.length), 140); }
      if (st.back.length) { show(moved); fx.clink(); await wait(430 * Math.max(0.7, gap)); show(new Set(), true); await wait(260 * gap); } truck.push(st.on); await wait(110 * gap);
    }
    return { floor: k.floor, aboard, wobble: new Set<number>(), step: k.steps.length } as Act;
  }
  async function leave(a: Act, pace = 1) { setAct({ ...a, door: true }); fx.door(); await wait(300 * pace); setAct({ ...a, door: true, gone: true }); fx.drive(); await wait(720 * pace); }
  /** Real SQLFluff on exactly what the player typed. It never holds anything up: money first, bonus when it arrives. */
  function checkStyle(sql: string, n: number) {
    if (fluffReady.value !== 'ready') { setNotes({ state: 'off', sql, list: [] }); if (fluffReady.value === 'failed') openFluff().catch(() => {}); return; } setNotes({ state: 'wait', sql, list: [] });
    lint(sql).then(async (list) => { const mine = () => alive.current && now.current.n === n && now.current.last === sql; await settled.current; if (!mine()) return; if (list.some((v) => v.code === 'PRS')) { setNotes({ state: 'unread', sql, list: [] }); return; }
      put(styled(now.current, list.length)); setNotes({ state: 'done', sql, list }); if (list.length) tidy(sql).then((tidied) => mine() && setNotes({ state: 'done', sql, list, tidied }), () => {}); }, () => alive.current && setNotes({ state: 'off', sql, list: [] }));
  }
  async function go() {
    if (busy.current || s.phase !== 'write') return; if (!now.current.sql.trim() && lesson?.ghost) whole(lesson.ghost); const { sql, floor } = now.current, nudge = () => { if (!calm()) edit.current?.animate([0, -6, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 220); refocus(); }; if (!sql.trim()) return nudge(); if (sql.includes(BLANK)) { place(toBlank(sql, 0)); return; } busy.current = true;
    let k = here?.sql === sql ? here.k : undefined, trouble = '';
    if (!k) { setSlow(true); try { await openDuck(); const r = (await run(floor, sql))!; if (typeof r.plan === 'string') trouble = r.plan; else if (lesson?.timed && !r.result.columns.includes('hour')) trouble = 'Every box needs an hour'; else k = trip(law, floor, r.plan, shape.limit); } catch (e) { trouble = friendly(e); } if (!alive.current) return; setSlow(false); }
    if (!k) { fx.clink(); if (learn) { setMiss(trouble); setMisses(misses + 1); } else setNote({ text: trouble }); busy.current = false; nudge(); return; }
    if (!mouse()) area.current?.blur(); setMiss(''); setNote(undefined);
    if (learn) {
      const a = attempt(now.current, k), won = a.state.phase === 'over'; save(a.state); const end = await load(floor, k); if (!alive.current) return;
      if (won) { skip.current = false; await leave(end); if (!alive.current) return; busy.current = false; setAct(undefined); setSeen(undefined); fx.arrive(); put(next(a.state)); return; }
      setAct(end); setMiss(a.miss); setMisses(misses + 1); skip.current = false; await wait(1100); if (!alive.current) return; busy.current = false; setAct(undefined); put(a.state); refocus(); return;
    }
    const before = now.current; let n = send(before, k), done = () => {}; if (n === before) { await load(floor, k); busy.current = false; setAct(undefined); setNote({ text: k.note || 'Nothing loaded' }); refocus(); return; }
    settled.current = new Promise((r) => { done = r; }); save(n); if (n.n > 1) checkStyle(sql, s.n);
    // Worked out while the truck loads, so nobody waits for it.
    const rest = (async () => { const v = await judge(law, floor, shape.limit, sql), m = v ? credit(n, v, known) : n; if (alive.current) save(m); return { v, m }; })();
    const end = await load(floor, k); skip.current = false; await leave(end); const { v, m } = await rest; if (!alive.current) return done(); n = m;
    if (v?.earned.some((x) => !known.includes(x))) { const all = TECHS.map((x) => x.id).filter((x) => known.includes(x) || v.earned.includes(x)); setKnown(all); try { localStorage.setItem(SHELF, JSON.stringify(all)); } catch { /* play on without saving */ } }
    if (!waiting(n).length) { if (n.sent === 1) { fx.finale(); shake(9, 420); } await count(receipt(n).total, n.sent === 1 ? 900 : 450); if (!alive.current) return done(); }
    busy.current = false; setAct(undefined); put(n); done(); if (n.phase === 'write') { setNote({ text: `${k.loaded} loaded, ${waiting(n).length} to go${k.note ? `. ${k.note}.` : ''}`, good: true }); refocus(); }
  }
  /** Money counting up over the floor. */
  async function count(total: number, hold: number) { if (calm()) setBig(total); else for (let i = 1; i <= 16 && !skip.current; i++) { setBig(Math.round(total * (1 - (1 - i / 16) ** 3))); if (i % 2) fx.tick(); await wait(30); } setBig(total); fx.land(); await wait(hold); if (alive.current) setBig(undefined); }
  /** Between two days the last query runs by itself on new boxes, quickly. */
  async function overnight() {
    busy.current = true; const later = deal(s.seed, s.n, ':tomorrow'), all = waiting({ ...s, floor: later }).length; skip.current = false; setNight('Your last query runs again'); setDemo(later); fx.arrive(); let m = now.current; await wait(700);
    try { const r = (await run(later, s.last!))!; if (typeof r.plan === 'string') m = tomorrow(now.current, r.plan); else { const k = trip(law, later, r.plan, shape.limit); m = tomorrow(now.current, k); if (k.loaded) await leave(await load(later, k, 0.55), 0.6); else await load(later, k, 0.55); } } catch (e) { m = tomorrow(now.current, friendly(e)); }
    if (!alive.current) return; skip.current = false; const t = m.tomorrow!; setNight(`${t.boxes}/${all} loaded${t.boxes < all && t.why ? `. ${t.why}` : ''}`); await count(t.money, t.boxes < all ? 1500 : 800); if (!alive.current) return; busy.current = false; setAct(undefined); setDemo(undefined); setNight(''); leaveDay(m);
  }
  async function watch() { if (busy.current) return; busy.current = true; const f = deal(s.seed, s.n); setDemo(f); try { const r = await run(f, law.one); if (r && typeof r.plan !== 'string') { await leave(await load(f, trip(law, f, r.plan, shape.limit))); } } catch (e) { setNote({ text: friendly(e) }); } busy.current = false; if (alive.current) { setAct(undefined); setDemo(undefined); } }
  // After anything but one full truck, work out what one would have made.
  useEffect(() => { if (!ready || learn || s.phase !== 'over' || (s.sent === 1 && !waiting(s).length)) return; const f = deal(s.seed, s.n); run(f, law.one).then((r) => alive.current && r && typeof r.plan !== 'string' && setValue(best(s, trip(law, f, r.plan, shape.limit))), () => {}); }, [ready, s.phase, s.n]);
  const leaveDay = (m: State) => { setNotes({ state: 'off', sql: '', list: [] }); setValue(undefined); setSeen(undefined); fx.arrive(); put(next(m)); }, forward = () => { if (busy.current) return; if (nightly(s)) void overnight(); else leaveDay(s); }, quit = () => { if (busy.current) return; setSeen(undefined); put(skipSmall(s)); };

  const preview = s.phase === 'write' && here && !demo ? previewOf(here.k, here.hours) : undefined, over = s.phase === 'over' && !learn, trucks = TRUCKS - s.sent - (act?.gone && !learn && !demo ? 1 : 0), left = waiting(s).length, piece = lesson && misses > 0 && !act && !s.sql.includes(BLANK) ? lesson.piece(s.sql) : undefined, fill = !s.sql.trim() && !act ? lesson?.ghost ?? s.prev : '';
  const hold = (e: Event) => e.preventDefault(), at = () => { const a = area.current; return a && document.activeElement === a ? [a.selectionStart, a.selectionEnd] as const : sel.current; }, chip = (w: string, cls = '') => <button type="button" key={w} class={`gb-chip ${cls}`} disabled={!!act} onPointerDown={hold} onClick={() => { fx.tick(); const [f, t] = at(); place(w === 'where' ? clause(s.sql, 'where __') : word(s.sql, f, t, WORDS[w] ?? w), mouse()); }}>{w}</button>;
  return <div class={`gb ${learn ? 'learn' : ''} ${s.n ? '' : 'first'} ${typing && !act && !over ? 'typing' : ''}`} onClick={(e) => { if (busy.current && !(e.target as Element).closest('button')) skip.current = true; /* the click on Run itself must not skip */ }}>
    <div class="gb-top"><p class="gb-story">{night ? 'Overnight. New boxes came in.' : shape.story}</p><h2 class={`gb-goal ${miss ? 'miss' : ''}`} aria-live="polite">{miss || night || (over && !demo ? (left ? `${s.size - left}/${s.size} boxes, ` : '') + `${s.sent} ${s.sent === 1 ? 'truck' : 'trucks'}` : shape.goal)}</h2></div>
    <div class="gb-stage" ref={stage}>{(!over || demo) && <Scene key={`${s.n}.${s.part}${night && 'n'}`} shape={shape} floor={demo ?? s.floor} act={act} preview={preview} faded={!!here && here.sql !== s.sql} truck={s.sent} away={over && !demo} size={s.size} />}{big !== undefined && <b class="gb-big" role="status">{money(big)}</b>}</div>
    {!over ? <>
      <div class="gb-edit" ref={edit}><div class="gb-table">{chip('boxes')}{shape.columns.map((c) => chip(c, 'col'))}</div><div class="gb-text"><pre aria-hidden="true">{!s.sql && lesson?.ghost ? <span class="ghost">{lesson.ghost}</span> : paint(s.sql).map((b, i) => (b.kind ? <span key={i} class={b.kind}>{b.text}</span> : b.text))}{'\n'}</pre>
        <textarea ref={area} aria-label="Query" value={s.sql} readOnly={!!act} spellcheck={false} autocapitalize="off" autocomplete="off" {...{ autocorrect: 'off' }}
          onInput={(e) => { const a = e.currentTarget, p = a.selectionStart, v = a.value.replace(/[‘’]/g, "'"); setMiss(''); setNote(undefined); put({ ...now.current, sql: v }); if (v !== a.value) { a.value = v; a.setSelectionRange(p, p); } }} onFocus={() => { if (!mouse()) setTyping(true); }} onBlur={() => setTyping(false)} onSelect={(e) => { sel.current = [e.currentTarget.selectionStart, e.currentTarget.selectionEnd]; }}
          onKeyDown={(e) => { const a = e.currentTarget, i = a.selectionStart; if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || (learn && !e.shiftKey && !e.isComposing))) { e.preventDefault(); void go(); } else if (e.key === 'Tab' && !e.shiftKey && fill) { e.preventDefault(); whole(fill); } else if (e.key === 'Tab' && !e.shiftKey && s.sql.includes(BLANK)) { e.preventDefault(); place(toBlank(s.sql, a.selectionEnd)); } else if (e.key === 'Enter' && !act) { e.preventDefault(); const line = s.sql.slice(0, i).split('\n').pop()!, pad = line.match(/^ */)![0] + (/(\(|select)\s*$/i.test(line) ? '    ' : ''), to = i + 1 + pad.length; place({ sql: `${s.sql.slice(0, i)}\n${pad}${s.sql.slice(a.selectionEnd)}`, from: to, to }); } }} /></div></div>
      {!learn && note && <p class={`gb-note ${note.good ? 'good' : ''}`} role="status">{note.text}</p>}
      {lesson?.tip && misses > 0 && <p class="gb-tip"><Text>{lesson.tip}</Text></p>}
      {!learn && hints > 0 && <ol class="gb-hints">{law.ideas.slice(0, hints).map((h) => <li key={h}><Text>{h}</Text></li>)}</ol>}
      <div class="gb-cast"><button ref={button} type="button" class="go gb-go" disabled={!!act || slow} onPointerDown={hold} onClick={go}>{slow ? 'Loading…' : 'Run'}</button>
        {fill && !lesson?.ghost && <button type="button" class="gb-chip" onPointerDown={hold} onClick={() => { fx.tick(); whole(s.prev); }}>Last query{mouse() && <kbd>Tab</kbd>}</button>}
        {learn ? piece && <button type="button" class="gb-chip fn" onPointerDown={hold} onClick={() => { fx.tick(); place(piece.edit(s.sql)); }}>{piece.label}</button> : <Trucks left={trucks} />}</div>
      {!learn && <div class="gb-chips">{level.words.map((w) => chip(w, 'fn'))}{hints < law.ideas.length && <button type="button" class="gb-chip quiet" disabled={!!act} onClick={() => { fx.tick(); setHints(hints + 1); }}>Hint</button>}</div>}
    </> : night ? null : <section class="gb-over"><Receipt s={s} /><Review s={s} />
      <div class="gb-cast"><button ref={button} type="button" class="go gb-go" disabled={!!demo} onClick={forward}>{s.n >= BOARDS ? 'Finish' : 'Next day'}</button>{s.n > 1 && <button type="button" class="gb-chip quiet" aria-expanded={open} onClick={() => setOpen(!open)}>Details</button>}</div>
      {open && <Details key={s.n} s={s} law={law} notes={notes} worth={value} watch={ready && !demo ? watch : undefined} />}</section>}
    {learn && <p class="gb-steps">{DAYS[s.n].name} {s.part + 1}/{DAYS[s.n].small.length} <button type="button" class="gb-chip quiet" onClick={quit}>Skip</button></p>}
  </div>;
}
