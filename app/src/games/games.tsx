// Мини-игры. Каждая по окончании вызывает done(result): { correct, total, xp, … }.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { useFluidHover, useRegisterFluidHoverItem } from '@/hooks/use-fluid-hover'
import { FluidHoverHighlight } from '@/components/fluid-hover-highlight'
import { spring } from '@/lib/springs'
import { cn } from '@/lib/utils'
import { DB, P, Q, U, hook, type Question } from '@/lib/chronist'
import { Tx, Feedback, Html, OptionList, Portrait, PortraitCredit, Surface, t, type OptState } from '@/app/ui'
import { GameFrame, NextButton, Prompt, score, type Done, type Res } from '@/games/frame'

const newRes = (): Res => ({ correct: 0, total: 0, xp: 0 })

function optStates(options: string[], answerIdx: number, picked: number | null): OptState[] | undefined {
  if (picked == null) return undefined
  return options.map((_, j) => j === answerIdx ? 'right' : j === picked ? 'wrong' : 'dim')
}

// ---------- Вопросы с вариантами (испытание, экзамен, архив, понятия памяток) ----------
export function Quiz({ title, back, questions, done, archiveMode }: { title: string; back: string; questions: Question[]; done: Done; archiveMode?: boolean }) {
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const res = useRef<Res>({ ...newRes(), wrong: [] }).current
  const q = questions[i]
  const ans = q.options.indexOf(q.answer)
  useEffect(() => { hook({ kind: 'quiz', expected: () => ans }) }, [i, ans])
  const pick = (k: number) => {
    if (picked != null) return
    const ok = k === ans
    const item = { type: q.type, ref: q.ref }
    score(res, ok, item)
    if (!ok) res.wrong.push(item)
    if (archiveMode && ok) P.fromArchive(item)
    setPicked(k)
  }
  const next = () => { if (i + 1 < questions.length) { setI(i + 1); setPicked(null) } else done(res) }
  const ok = picked === ans
  return (
    <GameFrame title={title} back={back} idx={i} total={questions.length}>
      <Prompt>{q.prompt}</Prompt>
      {q.body ? <Surface paper className={cn(t('body'), 'qbody')}><Html html={q.body} /></Surface> : null}
      <OptionList key={i} options={q.options} states={optStates(q.options, ans, picked)} disabled={picked != null} onPick={pick} />
      {picked != null && (
        <>
          <Feedback ok={ok} title={ok ? 'Верно' : 'Неверно. Правильный ответ: ' + q.answer}>
            <Html html={q.explain} />
            {!ok && !archiveMode ? <div className="mt-1 opacity-80">Добавлено в «Архив ошибок» — вернёмся к этому позже.</div> : null}
          </Feedback>
          <NextButton label={i + 1 < questions.length ? 'Дальше' : 'Завершить'} onClick={next} />
        </>
      )}
    </GameFrame>
  )
}

// ---------- Карточки ----------
export function Cards({ title, back, terms, done }: { title: string; back: string; terms: any[]; done: Done }) {
  const [deck, setDeck] = useState(() => U.shuffle(terms).map(t => ({ t, miss: 0 })))
  const [flipped, setFlipped] = useState(false)
  const total = terms.length
  const res = useRef<Res & { known: number }>({ ...newRes(), known: 0 }).current
  useEffect(() => { hook({ kind: 'cards' }) }, [])
  const fired = useRef(false)
  useEffect(() => { if (!deck.length && !fired.current) { fired.current = true; res.total = total; res.correct = res.known; done(res) } }, [deck.length])
  if (!deck.length) return null
  const c = deck[0]
  const know = () => { res.known++; res.xp += 2; P.answer(true); setFlipped(false); setDeck(d => d.slice(1)) }
  const again = () => {
    setFlipped(false)
    setDeck(d => {
      const [head, ...rest] = d
      if (head.miss === 0) return [...rest, { ...head, miss: 1 }] // покажем ещё раз в конце колоды
      P.toArchive({ type: 'term', ref: head.t.id }) // второй раз — в архив ошибок
      return rest
    })
  }
  return (
    <GameFrame title={title} back={back} idx={total - deck.length} total={total} counter={`ещё ${deck.length}`}>
      <Prompt>Вспомни определение, потом переверни карточку.</Prompt>
      <motion.button
        key={c.t.id + c.miss}
        type="button"
        data-flip
        aria-live="polite"
        onClick={() => setFlipped(true)}
        initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={spring.slow}
        className={cn('flash parchment flex min-h-64 w-full flex-col items-center justify-center gap-3 rounded-2xl p-6 text-center active:scale-[0.99]', flipped && 'flipped')}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {!flipped ? (
            <motion.span key="front" className="flex flex-col items-center gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: spring.moderate.exit }} transition={spring.moderate}>
              <span className={cn(t('display'), 'flash-term font-display font-extrabold')}><Tx s={c.t.t} /></span>
              <span className="hand text-muted-foreground">нажми, чтобы перевернуть</span>
            </motion.span>
          ) : (
            <motion.span key="back" className="flex flex-col items-center gap-3" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={spring.moderate}>
              <span className={cn(t('title'), 'flash-term font-display font-extrabold')}><Tx s={c.t.t} /></span>
              <span className={cn(t('body'), 'flash-def')}><Tx s={c.t.d} /></span>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
      {flipped && (
        <div className="grid grid-cols-2 gap-2" data-rate>
          <Button variant="secondary" className="h-12" data-again onClick={again}>Ещё не знаю</Button>
          <Button variant="primary" className="h-12" data-know onClick={know}>Знаю</Button>
        </div>
      )}
    </GameFrame>
  )
}

// ---------- Строка списка с общим fluid hover ----------
function HoverRow({ index, registerItem, className, children, ...rest }: any) {
  const ref = useRef<HTMLButtonElement>(null)
  useRegisterFluidHoverItem(registerItem, index, ref)
  return <button ref={ref} type="button" className={cn('relative z-10', className)} {...rest}>{children}</button>
}
function HoverList({ className, children }: { className?: string; children: (registerItem: any) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const hover = useFluidHover(ref)
  return (
    <div ref={ref} className={cn('relative', className)} {...hover.handlers}>
      <FluidHoverHighlight hover={hover} className="rounded-xl bg-hover shadow-[inset_0_0_0_1px_rgb(70_201_186/0.45)]" />
      {children(hover.registerItem)}
    </div>
  )
}

// ---------- Пары ----------
export function Pairs({ title, back, terms, done }: { title: string; back: string; terms: any[]; done: Done }) {
  const [rounds] = useState(() => {
    const eligible = terms.filter(t => t.d.length <= 190)
    const pick = U.sample(eligible.length >= 4 ? eligible : terms, Math.min(8, terms.length))
    const r: any[][] = []; for (let i = 0; i < pick.length; i += 4) r.push(pick.slice(i, i + 4))
    if (r.length > 1 && r[r.length - 1].length < 2) r[r.length - 2].push(...r.pop()!)
    return r.map(set => ({ set, chips: U.shuffle(set), defs: U.shuffle(set) }))
  })
  const [r, setR] = useState(0)
  const [sel, setSel] = useState<string | null>(null)
  const [doneIds, setDoneIds] = useState<string[]>([])
  const [missed] = useState(() => new Set<string>())
  const [msg, setMsg] = useState<{ ok: boolean | null; text: string } | null>(null)
  const [shake, setShake] = useState<string | null>(null)
  const res = useRef<Res>(newRes()).current
  const round = rounds[r]
  useEffect(() => { hook({ kind: 'pairs', pairs: () => round.set.map(t => t.id) }) }, [r])
  const pickDef = (id: string) => {
    if (doneIds.includes(id)) return
    if (!sel) { setMsg({ ok: null, text: 'Сначала выбери термин сверху.' }); return }
    if (id === sel) {
      score(res, !missed.has(sel), null)
      setDoneIds(d => [...d, sel]); setSel(null); setMsg(null)
    } else {
      if (!missed.has(sel)) { missed.add(sel); P.answer(false); P.toArchive({ type: 'term', ref: sel }) }
      setShake(id); setTimeout(() => setShake(null), 400)
      setMsg({ ok: false, text: 'Не подходит. Перечитай определение и попробуй ещё раз.' })
    }
  }
  const finished = doneIds.length === round.set.length
  const next = () => { if (r + 1 < rounds.length) { setR(r + 1); setDoneIds([]); setSel(null); setMsg(null) } else done(res) }
  return (
    <GameFrame title={title} back={back} idx={r} total={rounds.length} counter={`раунд ${r + 1}/${rounds.length}`}>
      <Prompt>Выбери термин, затем его определение.</Prompt>
      <div className="chips flex flex-wrap gap-2">
        {round.chips.map(tm => {
          const isDone = doneIds.includes(tm.id)
          return (
            <Button key={tm.id} data-term={tm.id} variant={sel === tm.id ? 'primary' : 'secondary'} disabled={isDone}
              className={cn('chip h-11', isDone && 'done line-through', sel === tm.id && 'sel')}
              onClick={() => { if (!isDone) { setSel(tm.id); setMsg(null) } }}><Tx s={tm.t} /></Button>
          )
        })}
      </div>
      <HoverList key={r} className="defs flex flex-col gap-2">
        {registerItem => round.defs.map((tm, i) => {
          const isDone = doneIds.includes(tm.id)
          return (
            <HoverRow key={tm.id} index={i} registerItem={registerItem} data-def={tm.id} onClick={() => pickDef(tm.id)}
              className={cn(t('caption'), 'def rounded-xl bg-[rgb(238_230_210/0.04)] px-4 py-3 text-left shadow-[inset_0_0_0_1px_var(--border)] transition-[background-color,box-shadow] duration-80',
                isDone && 'done bg-[color-mix(in_oklab,var(--success)_12%,transparent)] shadow-[inset_0_0_0_1.5px_var(--success)]',
                shake === tm.id && 'shake')}>
              {isDone ? <><b><Tx s={tm.t} /></b> — <Tx s={tm.d} /></> : <Tx s={Q.mask(tm.t, tm.d)} />}
            </HoverRow>
          )
        })}
      </HoverList>
      {msg && <Feedback ok={msg.ok} title={msg.text} />}
      {finished && <NextButton label={r + 1 < rounds.length ? 'Следующий раунд' : 'Завершить'} onClick={next} />}
    </GameFrame>
  )
}

// ---------- Лента времени ----------
const MIN = 1480, MAX = 1700
const pos = (y: number) => ((y - MIN) / (MAX - MIN) * 100).toFixed(1) + '%'
export function Timeline({ title, back, events, done }: { title: string; back: string; events: any[]; done: Done }) {
  const [list] = useState(() => U.sample(events, Math.min(5, events.length)))
  const [i, setI] = useState(0)
  const [year, setYear] = useState(1590)
  const [checked, setChecked] = useState<null | { exact: boolean; near: boolean; diff: number }>(null)
  const [summary, setSummary] = useState(false)
  const placed = useRef<{ e: any; year: number; exact: boolean }[]>([]).current
  const res = useRef<Res & { exact: number }>({ ...newRes(), exact: 0 }).current
  const e = list[i]
  const set = (y: number) => setYear(Math.max(MIN, Math.min(MAX, Math.round(y))))
  useEffect(() => { hook(summary ? { kind: 'summary' } : { kind: 'timeline', expected: () => e.y, set }) }, [i, summary])
  const check = () => {
    const lo = e.y, hi = e.approx ? e.y2 : e.y
    const diff = year < lo ? lo - year : year > hi ? year - hi : 0
    const exact = diff === 0, near = diff > 0 && diff <= 5
    score(res, exact, { type: 'year', ref: e.id }, 10)
    if (exact) res.exact++
    if (near) res.xp += 5
    placed.push({ e, year, exact })
    setChecked({ exact, near, diff })
  }
  const next = () => { if (i + 1 < list.length) { setI(i + 1); setYear(1590); setChecked(null) } else setSummary(true) }
  if (summary) {
    const sorted = placed.slice().sort((a, b) => a.e.y - b.e.y)
    return (
      <GameFrame title={title} back={back} idx={list.length} total={list.length} counter="итог">
        <Prompt>Твоя лента времени</Prompt>
        <TlList items={sorted.map(p => ({ key: p.e.id, date: p.e.date, text: U.cap(p.e.text), ok: p.exact, note: p.exact ? '' : `ты поставил(а): ${p.year}` }))} />
        <NextButton label="Завершить" onClick={() => { if (res.exact === list.length && list.length >= 2) P.grant('sharp_eye'); done(res) }} />
      </GameFrame>
    )
  }
  const years = (d: number) => `${d} ${U.plural(d, 'год', 'года', 'лет')}`
  return (
    <GameFrame title={title} back={back} idx={i} total={list.length}>
      <Prompt>{e.y2 && !e.approx ? 'В каком году это началось?' : 'Когда это было?'} Поставь событие на ленту.</Prompt>
      <Surface paper className={cn(t('body'), 'qbody')}>{U.cap(e.text)}</Surface>
      <div className="year font-display text-center text-[52px] font-black leading-[56px] tabular-nums text-brass-hi" aria-live="polite"><span data-year>{year}</span><span className="hand ml-1 text-[28px] text-brass">г.</span></div>
      <div className="px-1" data-range>
        <Slider variant="scrubber" label="Год" value={year} min={MIN} max={MAX} step={1} showValue={false} disabled={!!checked} fillClassName="!bg-[linear-gradient(90deg,rgb(214_166_79/0.55),rgb(70_201_186/0.75))]" onChange={v => set(v as number)} />
        <div className={cn(t('micro'), 'ruler mt-1 flex justify-between tabular-nums text-muted-foreground')}><span>{MIN}</span><span>1550</span><span>1600</span><span>1650</span><span>{MAX}</span></div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {[-10, -1, 1, 10].map(d => <Button key={d} variant="secondary" className="h-12 tabular-nums" data-d={d} disabled={!!checked} onClick={() => set(year + d)}>{d > 0 ? '+' + d : '−' + -d}</Button>)}
      </div>
      {!checked && <Button variant="primary" className="h-12 w-full" data-check onClick={check}>Проверить</Button>}
      {checked && (
        <>
          <Feedback ok={checked.exact} near={checked.near} title={checked.exact ? 'Точно!' : checked.near ? `Близко, но не точно (ошибка ${years(checked.diff)})` : `Мимо на ${years(checked.diff)}`}>
            <div className="line relative my-3 h-1.5 rounded-full bg-[color-mix(in_oklab,currentColor_15%,transparent)]">
              <i className="mark you absolute -top-1.5 size-4 -translate-x-1/2 rounded-full border-2 border-current bg-ocean" style={{ left: pos(year) }} title="твой ответ" />
              <i className="mark real absolute -top-1.5 size-4 -translate-x-1/2 rounded-full bg-current" style={{ left: pos(e.y) }} />
            </div>
            <div className="legend flex justify-between gap-2"><span>○ твой ответ: {year}</span><span>● верно: {e.date}</span></div>
            <div className="mt-1"><b>{e.date}</b> — {e.text}</div>
            {!checked.exact ? <div className="mt-1 opacity-80">Добавлено в «Архив ошибок».</div> : null}
          </Feedback>
          <NextButton label={i + 1 < list.length ? 'Дальше' : 'Посмотреть ленту'} onClick={next} />
        </>
      )}
    </GameFrame>
  )
}

export function TlList({ items }: { items: { key: string; date: string; text: string; ok?: boolean; note?: string }[] }) {
  return (
    <ol className="tl relative flex flex-col gap-3 border-l-2 border-dashed pl-4">
      {items.map(it => (
        <li key={it.key} className={cn('relative', it.ok === true && 'ok', it.ok === false && 'no')}>
          <span className={cn('absolute -left-[23px] top-1 size-3 rounded-full ring-4 ring-ocean', it.ok === false ? 'bg-destructive' : 'bg-brass')} />
          <b className="date block tabular-nums">{it.date}</b>
          <span className={t('body')}>{it.text}</span>
          {it.note ? <em className={cn(t('caption'), 'block not-italic text-destructive')}>{it.note}</em> : null}
        </li>
      ))}
    </ol>
  )
}

// ---------- Упорядочивание: цепочка событий и «Собери алгоритм» ----------
type OrderItem = { key: string; label: string; after?: string }
export function Order({ title, back, rounds, prompt, done, archiveType }: { title: string; back: string; rounds: OrderItem[][]; prompt: string; done: Done; archiveType?: string }) {
  const [r, setR] = useState(0)
  const items = rounds[r]
  const pile = useMemo(() => U.shuffle(items), [r])
  const [placed, setPlaced] = useState<OrderItem[]>([])
  const [errs, setErrs] = useState(0)
  const [msg, setMsg] = useState<string | null>(null)
  const [shake, setShake] = useState<string | null>(null)
  const res = useRef<Res & { errors: number }>({ ...newRes(), errors: 0 }).current
  const pos = placed.length
  useEffect(() => { hook({ kind: 'order', expected: () => items[pos] && items[pos].key }) }, [r, pos])
  const finished = pos === items.length
  const tap = (it: OrderItem) => {
    const want = items[pos]
    if (it.key === want.key) {
      const np = [...placed, want]; setPlaced(np); setMsg(null)
      if (np.length === items.length) {
        const ok = Math.max(0, items.length - errs)
        res.correct += ok; res.total += items.length; res.xp += ok * 5; res.errors += errs
        for (let k = 0; k < ok; k++) P.answer(true)
      }
    } else {
      setErrs(e => e + 1); P.answer(false)
      if (archiveType) P.toArchive({ type: archiveType, ref: it.key })
      setShake(it.key); setTimeout(() => setShake(null), 400)
      setMsg(archiveType ? 'Не это. Подумай: что из оставшегося было раньше всего?' : 'Не это. Подумай: какой шаг идёт следующим?')
    }
  }
  const next = () => { if (r + 1 < rounds.length) { setR(r + 1); setPlaced([]); setErrs(0); setMsg(null) } else done(res) }
  const left = pile.filter(it => !placed.includes(it))
  return (
    <GameFrame title={title} back={back} idx={r} total={rounds.length} counter={rounds.length > 1 ? `раунд ${r + 1}/${rounds.length}` : ''}>
      <Prompt>{prompt}</Prompt>
      <ol className="placed flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {placed.map(it => (
            <motion.li key={it.key} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={spring.moderate}
              className={cn(t('caption'), 'rounded-xl bg-[rgb(70_201_186/0.08)] px-4 py-3 shadow-[inset_0_0_0_1px_rgb(70_201_186/0.4)]')}>
              {it.after ? <b className="font-display mr-1.5 font-extrabold tabular-nums text-brass-hi">{it.after}</b> : null}{it.label}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
      {left.length > 0 && (
        <HoverList key={r} className="pile flex flex-col gap-2">
          {registerItem => left.map((it, i) => (
            <HoverRow key={it.key} index={i} registerItem={registerItem} data-key={it.key} onClick={() => tap(it)}
              className={cn(t('body'), 'tile rounded-xl bg-[rgb(238_230_210/0.04)] px-4 py-3 text-left shadow-[inset_0_0_0_1px_var(--border)]', shake === it.key && 'shake')}>
              {it.label}
            </HoverRow>
          ))}
        </HoverList>
      )}
      {msg && !finished && <Feedback ok={false} title={msg} />}
      {finished && (
        <>
          <Feedback ok={!errs} title={errs ? `Готово, ошибок: ${errs}` : 'Без ошибок!'} />
          <NextButton label={r + 1 < rounds.length ? 'Следующий раунд' : 'Завершить'} onClick={next} />
        </>
      )}
    </GameFrame>
  )
}

// ---------- Кто я? ----------
export function Who({ title, back, persons, done }: { title: string; back: string; persons: any[]; done: Done }) {
  const [list] = useState(() => U.shuffle(persons))
  const [i, setI] = useState(0)
  const p = list[i]
  const q = useMemo(() => Q.person(p), [p])
  const [shown, setShown] = useState(1)
  const [picked, setPicked] = useState<number | null>(null)
  const res = useRef<Res>(newRes()).current
  const ans = q.options.indexOf(q.answer)
  useEffect(() => { hook({ kind: 'quiz', expected: () => ans }) }, [i, ans])
  const pick = (k: number) => {
    if (picked != null) return
    score(res, k === ans, { type: 'person', ref: p.id }, Math.max(4, 12 - (shown - 1) * 4))
    setPicked(k)
  }
  const next = () => { if (i + 1 < list.length) { setI(i + 1); setShown(1); setPicked(null) } else done(res) }
  const ok = picked === ans
  return (
    <GameFrame title={title} back={back} idx={i} total={list.length}>
      <Prompt>Кто я? Подсказки открываются по одной: чем меньше подсказок, тем больше очков.</Prompt>
      <Surface paper className={cn(t('body'), 'qbody flex flex-col gap-2')} data-clues>
        {p.clues.slice(0, shown).map((c: string, k: number) => (
          <motion.div key={k} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={spring.moderate}>
            <span className={cn(t('micro'), 'block text-muted-foreground')}>Подсказка {k + 1}</span><span className="hand">{c}</span>
          </motion.div>
        ))}
      </Surface>
      {picked == null && shown < p.clues.length && <Button variant="ghost" className="h-11 self-start" data-more onClick={() => setShown(shown + 1)}>Ещё подсказка</Button>}
      <OptionList key={i} options={q.options} states={optStates(q.options, ans, picked)} disabled={picked != null} onPick={pick} />
      {picked != null && (
        <>
          <Feedback ok={ok} title={ok ? 'Верно!' : 'Неверно. Это ' + p.name}>
            <div className="person mt-1 flex gap-3">
              <Portrait p={p} size={64} />
              <div className="min-w-0"><b>{p.name}</b>{p.clues.map((c: string) => <div key={c}>{c}</div>)}<div className="mt-1"><PortraitCredit p={p} /></div></div>
            </div>
            {!ok ? <div className="mt-1 opacity-80">Добавлено в «Архив ошибок».</div> : null}
          </Feedback>
          <NextButton label={i + 1 < list.length ? 'Дальше' : 'Завершить'} onClick={next} />
        </>
      )}
    </GameFrame>
  )
}

// ---------- Сортировка ----------
export function Sort({ title, back, cfg, done }: { title: string; back: string; cfg: any; done: Done }) {
  const [items] = useState(() => U.shuffle(cfg.items as [string, number][]))
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const res = useRef<Res>(newRes()).current
  const [name, cat] = items[i]
  const tm = DB.termByName(name)
  useEffect(() => { hook({ kind: 'quiz', expected: () => cat }) }, [i])
  const pick = (k: number) => { if (picked != null) return; score(res, k === cat, tm && { type: 'term', ref: tm.id }); setPicked(k) }
  const next = () => { if (i + 1 < items.length) { setI(i + 1); setPicked(null) } else done(res) }
  return (
    <GameFrame title={title} back={back} idx={i} total={items.length}>
      <Prompt>{cfg.title}</Prompt>
      <Surface paper className={cn(t('display'), 'card big font-display py-8 text-center font-extrabold')}><Tx s={name} /></Surface>
      <OptionList key={i} options={cfg.cats} states={optStates(cfg.cats, cat, picked)} disabled={picked != null} onPick={pick} />
      {picked != null && (
        <>
          <Feedback ok={picked === cat} title={picked === cat ? 'Верно' : 'Правильно: ' + cfg.cats[cat]}>
            {tm ? <><b><Tx s={tm.t} /></b> — <Tx s={tm.d} /></> : null}
          </Feedback>
          <NextButton label={i + 1 < items.length ? 'Дальше' : 'Завершить'} onClick={next} />
        </>
      )}
    </GameFrame>
  )
}
