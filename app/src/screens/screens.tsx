// Экраны «Хрониста».
import { useEffect, useMemo, useState } from 'react'
import { Lock, Check, Star, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardGroup, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Field, FieldLabel, FieldDescription, FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Tabs, TabsItem } from '@/components/ui/tabs'
import { Select, SelectTrigger, SelectContent, SelectItem } from '@/components/ui/select'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { ACHIEVEMENTS, DB, EVENTS, MEMOS, P, PERSONS, Path, Q, RANKS, STATIONS, Store, TERMS, U, hook } from '@/lib/chronist'
import { go } from '@/app/router'
import { CompassRose, Tx, H2, Meter, Muted, Page, PersonCard, Stars, Surface, Title, TopBar, plural, t, toast } from '@/app/ui'
import { Cards, Order, Pairs, Quiz, Sort, Timeline, TlList, Who } from '@/games/games'
import type { Res } from '@/games/frame'
import { Achievements } from '@/screens/share-card'

// ---------- Приветствие ----------
export function Welcome() {
  const [name, setName] = useState(P.s.name || '')
  const [err, setErr] = useState('')
  const start = () => {
    const v = name.trim().replace(/\s+/g, ' ')
    if (v.length < 2) { setErr('Напиши имя — хотя бы 2 буквы.'); (document.getElementById('name') as HTMLInputElement)?.focus(); return }
    P.s.name = v.slice(0, 24); Store.save(); go('#/map')
  }
  return (
    <main className="page welcome reveal-product mx-auto flex min-h-dvh w-full max-w-[560px] flex-col justify-center gap-5 px-5 py-10">
      <div className="flex flex-col items-center text-center">
        <CompassRose size={112} className="compass-spin mb-4 drop-shadow-[0_0_24px_rgb(214_166_79/0.25)]" />
        <div className="logo echo font-display text-[52px] font-black leading-[56px] tracking-[0.04em]" data-echo="ХРОНИСТ">ХРОНИСТ</div>
        <p className="lead hand mt-3 text-brass-hi">История Нового времени,<br />конец XV — XVII в.</p>
      </div>
      <Surface className={cn(t('body'), 'story flex flex-col gap-2')}>
        <p>Летопись 1488—1689 годов рассыпалась: события, люди и слова перепутались.</p>
        <p>Ты — хронист. Пройди <b>8 станций</b> в любом порядке, верни каждое событие на свой год и поднимись по лестнице сословий: от <b>пилигрима</b> до <b>курфюрста</b>.</p>
      </Surface>
      <Field data-invalid={!!err}>
        <FieldLabel htmlFor="name">Как тебя зовут?</FieldLabel>
        <Input id="name" maxLength={24} autoComplete="given-name" placeholder="Например, Аня" value={name} aria-invalid={!!err}
          onChange={e => { setName(e.target.value); setErr('') }} onKeyDown={e => { if (e.key === 'Enter') start() }} className="h-12" />
        <FieldDescription>Имя будет на карточках достижений.</FieldDescription>
        <FieldError id="err">{err}</FieldError>
      </Field>
      <Button variant="primary" className="h-12 w-full" id="start" onClick={start}>Начать путь</Button>
    </main>
  )
}

// ---------- Карта пути ----------
function RankHero() {
  const s = P.s, ri = P.rankIndex(), r = P.rank(), nx = RANKS[ri + 1]
  const toNext = nx ? Math.round((s.xp - r.xp) / (nx.xp - r.xp) * 100) : 100
  return (
    <Surface className="hero flex flex-col gap-2">
      <div className={cn(t('display'), 'hello font-display font-black')}>{s.name}</div>
      <div className={cn(t('body'), 'rank')}>Ранг: <b className="font-display text-[20px] font-extrabold text-brass-hi">{P.title()}</b></div>
      <div className="rank-def hand text-muted-foreground">{U.plain(r.term)} — <Tx s={r.def} /></div>
      <div className="xp mt-1 flex flex-col gap-1.5">
        <Meter value={toNext} />
        <small className={cn(t('micro'), 'text-muted-foreground tabular-nums')}>{s.xp} опыта{nx ? ` · до ранга «${nx.name || U.plain(nx.term)}»: ${nx.xp - s.xp}` : ' · высший ранг'}</small>
      </div>
      <div className="ladder mt-1 flex flex-wrap gap-1" aria-label="Лестница сословий">
        {RANKS.map((k, i) => (
          <Badge key={k.term} size="compact" variant={i === ri ? 'solid' : 'dot'} color={i === ri ? 'accent' : 'gray'} className={cn(i < ri && 'past opacity-60', i === ri && 'now')}>{k.name || U.plain(k.term)}</Badge>
        ))}
      </div>
    </Surface>
  )
}

export function MapScreen() {
  const s = P.s
  const finalOpen = P.allPassed()
  const finalPassed = !!(s.final && s.final.passed)
  const suggest = P.nextUnpassed()
  return (
    <Page title="Путь хрониста" nav="map">
      <RankHero />
      {s.archive.length > 0 && (
        <CardGroup border="outlined" className="glass !border-[rgb(226_87_103/0.55)]"><Card href="#/archive" data-go="#/archive" className="alert">
          <CardHeader><CardTitle><span className="text-crimson">Архив ошибок: {s.archive.length}</span></CardTitle><CardDescription>Исправь ошибки — получишь опыт</CardDescription></CardHeader>
          <CardFooter><ChevronRight size={18} className="text-muted-foreground" /></CardFooter>
        </Card></CardGroup>
      )}
      <H2>Станции</H2>
      <Muted>Открыты все восемь, 1488—1689 гг. Начинай с любой: порядок по годам — подсказка, а не правило.</Muted>
      <CardGroup orientation="inline" border="outlined" className="path route glass">
        {STATIONS.map((st, i) => {
          const state = P.stationState(st.id)
          const steps = Path.steps(st.id), done = steps.filter(x => P.stepDone(st.id, x.id)).length
          return (
            <Card key={st.id} href={`#/st/${st.id}`} data-go={`#/st/${st.id}`} label={`${i + 1}. ${st.title}`} className={cn('stop', state.passed ? 'passed' : 'open')}>
              <span className={cn('num coin size-9 text-[17px] tabular-nums', state.passed && 'on')}>
                {state.passed ? <Check size={18} strokeWidth={3} /> : i + 1}
              </span>
              <CardHeader className="stop-body">
                <CardTitle>{st.title}</CardTitle>
                <CardDescription><span className="hand text-brass-hi/80">{st.years}</span></CardDescription>
              </CardHeader>
              <CardFooter className="stop-st">
                {state.passed ? <Stars n={state.stars} /> : <Badge size="compact" variant="dot" color={done ? 'accent' : 'gray'}>{done}/{steps.length}</Badge>}
              </CardFooter>
            </Card>
          )
        })}
        <Card href="#/final" data-go="#/final" label="Итоговый экзамен хрониста" className={cn('stop final', finalPassed ? 'passed' : finalOpen ? 'open' : 'locked')}>
          <span className={cn('num coin size-9 text-[18px]', finalPassed || finalOpen ? 'on' : 'off')}>
            {finalPassed ? '♔' : finalOpen ? <Star size={16} /> : <Lock size={16} />}
          </span>
          <CardHeader className="stop-body"><CardTitle>Итоговый экзамен</CardTitle><CardDescription><span className="hand text-brass-hi/80">вся летопись 1488—1689</span></CardDescription></CardHeader>
          <CardFooter className="stop-st"><Badge size="compact" variant="dot" color="gray">{finalPassed ? 'сдан' : finalOpen ? 'открыт' : `печатей ${P.passedCount()}/8`}</Badge></CardFooter>
        </Card>
      </CardGroup>
      {suggest && P.passedCount() > 0 && <Muted>Ещё без печати: «{suggest.title}» и другие. Можно идти в любую.</Muted>}
      <H2>В стороне от пути</H2>
      <CardGroup orientation="inline" border="outlined" className="glass">
        <Card href="#/workshop" data-go="#/workshop" className="side">
          <CardHeader><CardTitle>Мастерская хрониста</CardTitle><CardDescription>Памятки: собери алгоритмы — {MEMOS.filter(m => s.algos[m.id]).length}/{MEMOS.length}</CardDescription></CardHeader>
          <CardFooter><ChevronRight size={18} className="text-muted-foreground" /></CardFooter>
        </Card>
        <Card href="#/dict/people" data-go="#/dict/people" className="side">
          <CardHeader><CardTitle>Линии жизни и портреты</CardTitle><CardDescription>Правители и деятели на одной ленте</CardDescription></CardHeader>
          <CardFooter><ChevronRight size={18} className="text-muted-foreground" /></CardFooter>
        </Card>
      </CardGroup>
    </Page>
  )
}

// ---------- Станция ----------
export function Station({ id }: { id: string }) {
  const st = DB.station(id)
  useEffect(() => { if (!st) go('#/map') }, [st])
  if (!st) return null
  const steps = Path.steps(id), state = P.stationState(id)
  const nextIdx = steps.findIndex(x => !P.stepDone(id, x.id))
  const terms = DB.terms(id), evs = DB.events(id), ps = DB.persons(id)
  return (
    <Page title={`Станция ${st.n}`} back="#/map">
      <div className="flex items-end gap-3">
        <span className="stroke-num font-display shrink-0 text-[76px] font-black leading-[64px]" aria-hidden>{String(st.n).padStart(2, '0')}</span>
        <span className="hand pb-1 text-brass-hi">{st.years}</span>
      </div>
      <Title text={st.title} />
      <Muted>{plural(terms.length, 'термин', 'термина', 'терминов')}{evs.length ? ` · ${plural(evs.length, 'дата', 'даты', 'дат')}` : ''}{ps.length ? ` · ${plural(ps.length, 'личность', 'личности', 'личностей')}` : ''}</Muted>
      {state.passed && (
        <Surface className="seal flex items-center gap-3 !border-brass/60">
          <span className="text-[26px] leading-[30px]"><Stars n={state.stars} /></span><div><b className={cn(t('body'), 'font-display font-bold text-brass-hi')}>Печать получена</b><div className={cn(t('caption'), 'text-muted-foreground')}>лучший результат: {state.best}%</div></div>
        </Surface>
      )}
      {nextIdx >= 0 && (
        <Button variant="primary" className="h-12 w-full" data-go={`#/play/${id}/${steps[nextIdx].id}`} onClick={() => go(`#/play/${id}/${steps[nextIdx].id}`)}>
          {nextIdx === 0 ? 'Начать' : 'Продолжить'}: {steps[nextIdx].title}
        </Button>
      )}
      <CardGroup orientation="inline" border="outlined" className="steps route glass">
        {steps.map((x, i) => {
          const done = P.stepDone(id, x.id), open = P.stepOpen(id, i)
          return (
            <Card key={x.id} href={open ? `#/play/${id}/${x.id}` : undefined} disabled={!open} data-go={`#/play/${id}/${x.id}`} className={cn('step', done ? 'done' : open ? 'open' : 'locked')}>
              <span className={cn('num coin ml-0.5 size-8 text-[15px] tabular-nums', done ? 'on' : !open && 'off')}>
                {done ? <Check size={16} strokeWidth={3} /> : open ? i + 1 : <Lock size={14} />}
              </span>
              <CardHeader><CardTitle>{x.title}</CardTitle><CardDescription><span className="hand">{x.hint}</span></CardDescription></CardHeader>
            </Card>
          )
        })}
      </CardGroup>
      <Muted>Шаги внутри станции идут по порядку: сначала свиток и тренировки, потом испытание.</Muted>
    </Page>
  )
}

// ---------- Итог шага ----------
type Ctx = { kind: string; st?: string; step?: string; memo?: string; title: string; back: string }
type Summary = { ctx: Ctx; res: Res; pct: number; passed: boolean; stars: number; xp: number; msg: string; nextHref: string | null; nextLabel: string }

function finish(ctx: Ctx, res: Res): Summary {
  const s = P.s; let msg = '', passed = true, stars = 0, extraXP = 0, nextHref: string | null = null, nextLabel = ''
  const pct = res.total ? Math.round(res.correct / res.total * 100) : 100
  if (ctx.kind === 'test') {
    const st = ctx.st!
    stars = pct === 100 ? 3 : pct >= 80 ? 2 : pct >= 60 ? 1 : 0
    passed = pct >= 60
    const prev = P.stationState(st)
    if (passed) {
      P.markStep(st, 'test')
      if (!prev.passed) { extraXP += 50; P.grant('seal_' + st) }
      if (stars > prev.stars) extraXP += 20 * (stars - prev.stars)
      if (stars === 3) P.grant('perfect')
      s.stations[st] = { passed: true, stars: Math.max(stars, prev.stars), best: Math.max(pct, prev.best) }
      msg = 'Печать станции получена!'
      const nx = P.nextUnpassed(st)
      if (nx) { nextHref = '#/st/' + nx.id; nextLabel = `Следующая станция: ${nx.title}` }
      else { nextHref = '#/final'; nextLabel = 'Все печати собраны: итоговый экзамен' }
    } else {
      s.stations[st] = Object.assign({}, prev, { best: Math.max(pct, prev.best) })
      msg = 'Нужно 60% и больше. Загляни в «Архив ошибок» или пройди карточки ещё раз — и попробуй снова.'
    }
  } else if (ctx.kind === 'final') {
    passed = pct >= 70
    if (passed) { if (!s.final || !s.final.passed) extraXP += 100; P.grant('chronist'); msg = 'Летопись 1488—1689 восстановлена. Ты — Хронист!' }
    else msg = 'Нужно 70% и больше. Повтори ошибки в архиве и попробуй снова.'
    s.final = { passed: passed || !!(s.final && s.final.passed), best: Math.max(pct, (s.final && s.final.best) || 0) }
  } else if (ctx.kind === 'algo' || ctx.kind === 'memoterms') {
    const key = ctx.kind === 'algo' ? ctx.memo! : 'terms'
    if (!s.algos[key]) extraXP += 15
    s.algos[key] = true
    if (MEMOS.every(m => s.algos[m.id])) P.grant('method')
  } else if (ctx.kind === 'archive') {
    msg = s.archive.length ? `В архиве осталось: ${s.archive.length}` : 'Архив пуст — все ошибки исправлены!'
  } else {
    const first = P.markStep(ctx.st!, ctx.step!)
    if (first) extraXP += (!res.total || pct >= 50) ? 20 : 5 // полный бонус — за старание, а не за «прокликивание»
    const steps = Path.steps(ctx.st!); const i = steps.findIndex(x => x.id === ctx.step)
    if (steps[i + 1]) { nextHref = `#/play/${ctx.st}/${steps[i + 1].id}`; nextLabel = `Дальше: ${steps[i + 1].title}` }
  }
  Store.save()
  P.addXP(res.xp + extraXP)
  return { ctx, res, pct, passed, stars, xp: res.xp + extraXP, msg, nextHref, nextLabel }
}

function Result({ sum, retry }: { sum: Summary; retry: () => void }) {
  const { ctx, res, pct, passed, stars, xp, msg, nextHref, nextLabel } = sum
  const s = P.s
  useEffect(() => { hook({ kind: 'result', passed }); const tm = setTimeout(() => Achievements.queue(), 250); return () => clearTimeout(tm) }, [])
  const exam = ctx.kind === 'test' || ctx.kind === 'final'
  return (
    <>
      <TopBar title={ctx.title} />
      <main className="page result reveal-product mx-auto flex w-full max-w-[560px] flex-col gap-3 px-4 pb-12 pt-6 text-center">
        <CompassRose size={72} className={cn('mx-auto mb-1', !passed && 'opacity-50 grayscale')} />
        <div className={cn(t('display'), 'res-head echo font-display font-black', passed ? 'ok text-foreground' : 'no text-crimson')} data-echo={passed ? (exam ? 'Испытание пройдено' : 'Шаг пройден') : 'Пока не пройдено'}>{passed ? (exam ? 'Испытание пройдено' : 'Шаг пройден') : 'Пока не пройдено'}</div>
        {ctx.kind === 'test' && <div className="res-stars text-[40px] leading-[44px] drop-shadow-[0_0_14px_rgb(214_166_79/0.45)]"><Stars n={stars} /></div>}
        {res.total ? <div className={cn(t('title'), 'res-num tabular-nums')}>{res.correct} из {res.total} <small className="text-muted-foreground">({pct}%)</small></div> : null}
        <div className={cn(t('body'), 'res-xp text-muted-foreground')}><b className="font-display text-[20px] font-extrabold text-brass-hi">+{xp}</b> опыта · ранг: {P.title()}</div>
        {msg && <p className={cn(t('body'), 'res-msg')}>{msg}</p>}
        <div className="mt-3 flex flex-col gap-2">
          {nextHref && <Button variant="primary" className="h-12 w-full" data-go={nextHref} onClick={() => go(nextHref)}>{nextLabel}</Button>}
          {!passed && <Button variant="primary" className="h-12 w-full" data-retry onClick={retry}>Попробовать снова</Button>}
          <Button variant="secondary" className="h-12 w-full" data-go={ctx.back} onClick={() => go(ctx.back)}>{ctx.back.startsWith('#/st/') ? 'К станции' : 'Назад'}</Button>
          {s.archive.length > 0 && ctx.kind !== 'archive' && <Button variant="ghost" className="h-12 w-full" data-go="#/archive" onClick={() => go('#/archive')}>Архив ошибок ({s.archive.length})</Button>}
        </div>
      </main>
    </>
  )
}

// Обёртка «игра → итог»: результат считается один раз, в момент завершения.
function Runner({ ctx, render }: { ctx: Ctx; render: (done: (r: Res) => void) => React.ReactNode }) {
  const [sum, setSum] = useState<Summary | null>(null)
  const [attempt, setAttempt] = useState(0)
  if (sum) return <Result sum={sum} retry={() => { setSum(null); setAttempt(a => a + 1) }} />
  return <div key={attempt} className="contents">{render(r => { (window as any).__game = null; setSum(finish(ctx, r)) })}</div>
}

function Notice({ title, back, text, action }: { title: string; back: string; text: string; action?: { label: string; href: string } }) {
  useEffect(() => { hook({ kind: 'locked' }) }, [])
  return (
    <Page title={title} back={back}>
      <Surface className="locked flex flex-col items-center gap-3 py-8 text-center">
        <Lock size={28} className="text-muted-foreground" />
        <p className={t('body')}>{text}</p>
        {action && <Button variant="primary" className="h-12" data-go={action.href} onClick={() => go(action.href)}>{action.label}</Button>}
      </Surface>
    </Page>
  )
}

// ---------- Шаг станции ----------
export function Play({ id, stepId }: { id: string; stepId: string }) {
  const st = DB.station(id)
  const steps = st ? Path.steps(id) : []
  const idx = steps.findIndex(x => x.id === stepId), step = steps[idx]
  useEffect(() => { if (!st) go('#/map'); else if (!step) go('#/st/' + id) }, [st, step])
  const questions = useMemo(() => step?.kind === 'test' ? Q.stationTest(id) : [], [id, stepId])
  // Состав игры фиксируется при входе в шаг: сохранение прогресса перерисовывает экран, но не тасует раунды заново.
  const data = useMemo(() => ({ terms: DB.terms(id), evs: DB.events(id), ps: DB.persons(id), chain: st && DB.events(id).length >= 3 ? Q.chainRounds(DB.events(id)) : [] }), [id, stepId])
  if (!st || !step) return null
  const back = '#/st/' + id
  if (!P.stepOpen(id, idx)) {
    const prev = steps.slice(0, idx).find(x => !P.stepDone(id, x.id))!
    return <Notice title={step.title} back={back} text={`Сначала пройди шаг «${prev.title}» — шаги станции идут по порядку.`} action={{ label: `Перейти: ${prev.title}`, href: `#/play/${id}/${prev.id}` }} />
  }
  const title = step.title
  const ctx: Ctx = { kind: step.kind === 'test' ? 'test' : 'step', st: id, step: step.id, title, back }
  const { terms, evs, ps } = data
  return (
    <Runner ctx={ctx} render={done => {
      switch (step.kind) {
        case 'scroll': return <Scroll st={st} done={done} />
        case 'cards': return <Cards title={title} back={back} terms={terms} done={done} />
        case 'pairs': return <Pairs title={title} back={back} terms={terms} done={done} />
        case 'timeline': return <Timeline title={title} back={back} events={evs} done={done} />
        case 'chain': return <Order title={title} back={back} rounds={data.chain} prompt="Нажимай на события по порядку: от самого раннего к самому позднему." done={done} archiveType="year" />
        case 'who': return <Who title={title} back={back} persons={ps} done={done} />
        case 'sort': return <Sort title={title} back={back} cfg={st.sort} done={done} />
        case 'test': return <Quiz title={'Испытание: ' + st.title} back={back} questions={questions} done={done} />
      }
      return null
    }} />
  )
}

function Scroll({ st, done }: { st: any; done: (r: Res) => void }) {
  const terms = DB.terms(st.id), evs = EVENTS.filter(e => e.s === st.id), ps = DB.persons(st.id)
  useEffect(() => { hook({ kind: 'scroll' }) }, [])
  return (
    <Page title="Свиток станции" back={`#/st/${st.id}`}>
      <Title text={st.title} />
      <Muted>Прочитай свиток. Дальше будут карточки, игры и испытание по этим материалам.</Muted>
      {evs.length > 0 && <><H2>Даты</H2><TlList items={evs.slice().sort((a, b) => a.y - b.y).map(e => ({ key: e.id, date: e.date, text: U.cap(e.text) }))} /></>}
      {ps.length > 0 && <><H2>Личности</H2>{ps.map(p => <PersonCard key={p.id} p={p} />)}</>}
      <H2>Термины</H2>
      <TermList terms={terms} />
      <Button variant="primary" className="h-12 w-full" data-done onClick={() => done({ correct: 0, total: 0, xp: 0 })}>Я прочитал(а) свиток</Button>
    </Page>
  )
}

function TermList({ terms }: { terms: any[] }) {
  return (
    <dl className="terms glass flex flex-col divide-y divide-border rounded-2xl px-4">
      {terms.map(tm => (
        <div key={tm.id} className="py-3">
          <dt className={cn(t('subtitle'), 'font-display font-bold text-brass-hi')}><Tx s={tm.t} /></dt>
          <dd className={t('body')}><Tx s={tm.d} /></dd>
        </div>
      ))}
    </dl>
  )
}

// ---------- Итоговый экзамен ----------
export function Final() {
  const questions = useMemo(() => P.allPassed() ? Q.finalExam() : [], [])
  if (!P.allPassed()) {
    const nx = P.nextUnpassed()
    return <Notice title="Итоговый экзамен" back="#/map" text={`Итоговый экзамен откроется, когда у тебя будут печати всех 8 станций. Сейчас печатей: ${P.passedCount()} из 8. Станции можно проходить в любом порядке.`} action={nx ? { label: `К станции «${nx.title}»`, href: '#/st/' + nx.id } : undefined} />
  }
  const ctx: Ctx = { kind: 'final', title: 'Итоговый экзамен', back: '#/map' }
  return <Runner ctx={ctx} render={done => <Quiz title="Итоговый экзамен" back="#/map" questions={questions} done={done} />} />
}

// ---------- Мастерская ----------
export function Workshop() {
  const s = P.s
  return (
    <Page title="Мастерская хрониста" back="#/map">
      <Muted>Памятки учебника — как работать с историческим материалом. Здесь можно потренироваться собирать их шаги по порядку.</Muted>
      <CardGroup orientation="inline" border="outlined" className="glass">
        <Card href="#/play/workshop/terms" data-go="#/play/workshop/terms" className={cn('side', s.algos.terms && 'done')}>
          <CardHeader><CardTitle>{s.algos.terms ? '✓ ' : ''}Понятия памяток</CardTitle><CardDescription>Сообщение, доклад, тезис, легенда карты…</CardDescription></CardHeader>
        </Card>
      </CardGroup>
      <H2>Собери алгоритм</H2>
      <CardGroup orientation="inline" border="outlined" className="steps glass">
        {MEMOS.map(m => (
          <Card key={m.id} href={`#/play/workshop/${m.id}`} data-go={`#/play/workshop/${m.id}`} className={s.algos[m.id] ? 'done' : 'open'}>
            <span className={cn('num coin ml-0.5 size-8', s.algos[m.id] && 'on')}>{s.algos[m.id] ? <Check size={16} strokeWidth={3} /> : '•'}</span>
            <CardHeader><CardTitle>{m.title}</CardTitle><CardDescription>{m.algo.length} шагов</CardDescription></CardHeader>
          </Card>
        ))}
      </CardGroup>
      <Button variant="secondary" className="h-12 w-full" data-go="#/memos" onClick={() => go('#/memos')}>Открыть памятки целиком</Button>
    </Page>
  )
}

const algoCache: Record<string, any> = {}
const algoRounds = (m: any) => (algoCache[m.id] ||= [m.algo.map((x: string, i: number) => ({ key: 's' + i, label: x, after: (i + 1) + '.' }))])

export function PlayWorkshop({ k }: { k: string }) {
  const back = '#/workshop'
  const qs = useMemo(() => k === 'terms' ? U.sample(DB.memoTerms(), 8).map(tm => Q.term(tm)) : [], [k])
  if (k === 'terms') {
    const ctx: Ctx = { kind: 'memoterms', title: 'Понятия памяток', back }
    return <Runner ctx={ctx} render={done => <Quiz title={ctx.title} back={back} questions={qs} done={done} />} />
  }
  const m = DB.memo(k)
  if (!m) { setTimeout(() => go(back)); return null }
  const ctx: Ctx = { kind: 'algo', memo: m.id, title: 'Собери алгоритм', back }
  return <Runner ctx={ctx} render={done => <Order title="Собери алгоритм" back={back} rounds={algoRounds(m)} prompt={`«${m.title}»: нажимай на шаги по порядку.`} done={done} />} />
}

// ---------- Памятки ----------
export function Memos() {
  return (
    <Page title="Памятки" nav="memos">
      <Muted>Памятки из учебника. Открой нужную, когда готовишь план, сообщение, доклад или проект.</Muted>
      <CardGroup orientation="inline" border="outlined" className="steps glass">
        {MEMOS.map((m, i) => (
          <Card key={m.id} href={`#/memo/${m.id}`} data-go={`#/memo/${m.id}`} className="open">
            <span className="num coin ml-0.5 size-8 text-[15px] tabular-nums">{i + 1}</span>
            <CardHeader><CardTitle>{m.title}</CardTitle></CardHeader>
            <CardFooter><ChevronRight size={18} className="text-muted-foreground" /></CardFooter>
          </Card>
        ))}
      </CardGroup>
    </Page>
  )
}

export function Memo({ id }: { id: string }) {
  const m = DB.memo(id)
  useEffect(() => { if (!m) go('#/memos') }, [m])
  if (!m) return null
  const defs = m.defs.filter((d: any) => !(m.notes || []).some((n: string) => n.toLowerCase().includes(U.plain(d.t).toLowerCase() + ' —'))).filter((d: any) => !['Тезис', 'Вывод (в доказательстве)'].includes(d.t))
  return (
    <Page title="Памятка" back="#/memos" nav="memos">
      <Title text={m.title} />
      {defs.map((d: any) => <p key={d.t} className={t('body')}><b className="text-brass-hi"><Tx s={d.t} /></b> — <Tx s={d.d} /></p>)}
      {m.flow && (
        <Surface className="flow flex flex-col items-center gap-1 text-center">
          <div className={cn(t('subtitle'), 'font-display font-bold text-brass-hi')}>{m.flowTitle}</div>
          {m.flow.map((f: string, i: number) => <div key={f} className="flex flex-col items-center gap-1">{i > 0 && <span className="text-brass">↓</span>}<div className={cn(t('caption'), 'rounded-lg px-3 py-2 shadow-[inset_0_0_0_1px_var(--border)]')}>{f}</div></div>)}
        </Surface>
      )}
      <ol className={cn(t('body'), 'memo flex list-decimal flex-col gap-2 pl-6 marker:font-display marker:font-bold marker:text-brass')}>
        {m.steps.map((s: any) => <li key={s.text}>{s.text}{s.sub && <ul className="mt-1 list-disc pl-5">{s.sub.map((x: string) => <li key={x}>{x}</li>)}</ul>}</li>)}
      </ol>
      {m.table && (
        <div className="tbl glass overflow-x-auto rounded-2xl">
          <Table>
            <TableHeader><TableRow>{m.table.map((c: string) => <TableHead key={c}>{c}</TableHead>)}</TableRow></TableHeader>
            <TableBody><TableRow index={0}>{m.table.map((c: string) => <TableCell key={c}>&nbsp;</TableCell>)}</TableRow></TableBody>
          </Table>
        </div>
      )}
      {(m.notes || []).map((n: string) => <Surface key={n} className={cn(t('caption'), 'note !border-l-4 !border-l-brass')}>{n}</Surface>)}
      <Button variant="primary" className="h-12 w-full" data-go={`#/play/workshop/${m.id}`} onClick={() => go(`#/play/workshop/${m.id}`)}>Потренироваться: собери алгоритм</Button>
    </Page>
  )
}

// ---------- Словарь ----------
const DICT_TABS = [['terms', 'Термины'], ['dates', 'Даты'], ['people', 'Личности']]
export function Dict({ tab }: { tab: string }) {
  const idx = Math.max(0, DICT_TABS.findIndex(([k]) => k === tab))
  return (
    <Page title="Словарь" nav="dict">
      <div className="seg flex justify-center">
        <Tabs idPrefix="dict" selectedIndex={idx} onSelect={i => go('#/dict/' + DICT_TABS[i][0])}>
          {DICT_TABS.map(([k, l], i) => <TabsItem key={k} index={i} label={l} data-go={'#/dict/' + k} />)}
        </Tabs>
      </div>
      {tab === 'dates' ? <DictDates /> : tab === 'people' ? <DictPeople /> : <DictTerms />}
    </Page>
  )
}

function DictTerms() {
  const [q, setQ] = useState('')
  const [f, setF] = useState('all')
  const v = U.plain(q.trim().toLowerCase())
  const items = TERMS.filter(tm => (f === 'all' || tm.s === f) && (!v || U.plain(tm.t).toLowerCase().includes(v)))
  const themes = [['all', `Все темы (${TERMS.length})`], ...STATIONS.map(s => [s.id, s.title]), ['general', 'Общие понятия']]
  return (
    <>
      <Input id="q" type="search" placeholder="Найти термин…" aria-label="Поиск по словарю" value={q} onChange={e => setQ(e.target.value)} className="search h-12" />
      <Select value={f} onValueChange={setF}>
        <SelectTrigger placeholder="Тема" aria-label="Тема" id="f" className="h-12 w-full" />
        <SelectContent>
          {themes.map(([k, l], i) => <SelectItem key={k} index={i} value={k}>{l}</SelectItem>)}
        </SelectContent>
      </Select>
      {items.length ? <TermList terms={items} /> : <Muted>Ничего не найдено. Проверь написание.</Muted>}
    </>
  )
}

function DictDates() {
  return (
    <>
      <Muted>Хронология событий конца XV — XVII в. (как в учебнике).</Muted>
      <TlList items={EVENTS.filter(e => !e.src).map(e => ({ key: e.id, date: e.date, text: U.cap(e.text) }))} />
    </>
  )
}

function DictPeople() {
  const MIN = 1480, MAX = 1720, pos = (y: number) => (y - MIN) / (MAX - MIN) * 100
  const lifers = PERSONS.filter(p => p.life).sort((a, b) => a.life[0] - b.life[0])
  return (
    <>
      <H2>Линии жизни</H2>
      <Muted>Тонкая линия — годы жизни, толстая — годы правления. Видно, кто жил в одно время.</Muted>
      <Surface className="lives flex flex-col gap-3">
        <div className={cn(t('micro'), 'lives-axis relative h-4 text-muted-foreground')}>
          {[1500, 1550, 1600, 1650, 1700].map(y => <span key={y} className="absolute -translate-x-1/2 tabular-nums" style={{ left: pos(y) + '%' }}>{y}</span>)}
        </div>
        {lifers.map(p => (
          <div key={p.id} className="life">
            <div className={cn(t('caption'), 'life-name')}><b className="font-display font-bold">{p.name}</b> <small className="hand text-brass-hi/80 tabular-nums">{p.life[0]}—{p.life[1]}</small></div>
            <div className="life-track relative mt-1 h-3">
              <i className="life-l absolute top-[5px] h-0.5 rounded-full bg-sea/50" style={{ left: pos(p.life[0]) + '%', width: pos(p.life[1]) - pos(p.life[0]) + '%' }} />
              <i className="life-r absolute top-0.5 h-2 rounded-full bg-gradient-to-r from-brass-lo to-brass-hi" style={{ left: pos(p.rule[0]) + '%', width: pos(p.rule[1]) - pos(p.rule[0]) + '%' }} />
            </div>
          </div>
        ))}
      </Surface>
      <H2>Все личности</H2>
      <Muted>Портреты — из открытых источников (Викисклад). У каждого указан источник; если портрет написан после смерти человека, это отмечено.</Muted>
      {PERSONS.map(p => <PersonCard key={p.id} p={p} />)}
    </>
  )
}

// ---------- Архив ошибок ----------
export function Archive() {
  const keys: string[] = P.s.archive.slice()
  const qs = useMemo(() => U.shuffle(keys).slice(0, 10).map(Q.fromArchive).filter(Boolean) as any[], [])
  if (!keys.length || !qs.length) {
    return (
      <Page title="Архив ошибок" back="#/map">
        <Muted>Архив пуст. Сюда попадают термины, даты и личности, в которых ты ошибся(-лась), — чтобы повторить их позже.</Muted>
        <Button variant="secondary" className="h-12 w-full" data-go="#/map" onClick={() => go('#/map')}>К пути</Button>
      </Page>
    )
  }
  const ctx: Ctx = { kind: 'archive', title: 'Архив ошибок', back: '#/map' }
  return <Runner ctx={ctx} render={done => <Quiz title={`Архив ошибок (${keys.length})`} back="#/map" questions={qs} archiveMode done={done} />} />
}

// ---------- Мой прогресс ----------
export function Me() {
  const s = P.s, r = P.rank()
  const got = ACHIEVEMENTS.filter(a => s.ach[a.id]).length
  const [rename, setRename] = useState(false)
  const [reset, setReset] = useState(false)
  const [nm, setNm] = useState(s.name)
  const [err, setErr] = useState('')
  return (
    <Page title="Мой прогресс" nav="me">
      <Surface className="hero flex flex-col gap-1">
        <div className={cn(t('display'), 'hello font-display font-black')}>{s.name}</div>
        <div className={cn(t('body'), 'rank')}>Ранг: <b className="font-display text-[20px] font-extrabold text-brass-hi">{P.title()}</b></div>
        <div className="rank-def hand text-muted-foreground">{U.plain(r.term)} — <Tx s={r.def} /></div>
      </Surface>
      <div className="stats grid grid-cols-4 gap-2">
        {[[`${P.passedCount()}/${STATIONS.length}`, 'станций'], [P.stars(), 'звёзд'], [s.xp, 'опыта'], [s.best, 'лучшая серия']].map(([v, l]) => (
          <Surface key={l as string} className="flex flex-col items-center gap-0.5 px-1 py-3 text-center">
            <b className="font-display text-[22px] font-black leading-[26px] tabular-nums text-brass-hi">{v}</b><small className={cn(t('micro'), 'text-muted-foreground')}>{l}</small>
          </Surface>
        ))}
      </div>
      <H2>Достижения: {got}/{ACHIEVEMENTS.length}</H2>
      <Muted>Нажми на полученное достижение, чтобы открыть карточку для скриншота.</Muted>
      <CardGroup columns={3} border="outlined" className="achs glass">
        {ACHIEVEMENTS.map(a => {
          const has = !!s.ach[a.id]
          return (
            <Card key={a.id} data-ach={a.id} className={cn('ach', has ? 'got' : 'opacity-40 grayscale')} label={a.title}
              onClick={() => has ? Achievements.show(a.id) : toast(`Ещё не получено: ${a.text || a.title}`)}>
              <div className="flex flex-col items-center gap-1 px-1 pt-3 text-center">
                <span className={cn('font-serif text-[28px] leading-[34px]', has && 'text-brass drop-shadow-[0_0_10px_rgb(214_166_79/0.45)]')}>{a.sym}</span>
                <small className={cn(t('micro'), 'leading-[14px]')}>{a.title}</small>
              </div>
            </Card>
          )
        })}
      </CardGroup>
      <H2>Настройки</H2>
      <Button variant="secondary" className="h-12 w-full" data-rename onClick={() => { setNm(s.name); setErr(''); setRename(true) }}>Изменить имя</Button>
      <Button variant="ghost" className="h-12 w-full text-destructive" data-reset onClick={() => setReset(true)}>Начать путь заново</Button>

      <Dialog open={rename} onOpenChange={setRename}>
        <DialogContent size="sm">
          <DialogHeader><DialogTitle>Твоё имя</DialogTitle><DialogDescription>Оно будет на карточках достижений.</DialogDescription></DialogHeader>
          <Field data-invalid={!!err}>
            <FieldLabel htmlFor="rename">Имя</FieldLabel>
            <Input id="rename" maxLength={24} value={nm} onChange={e => { setNm(e.target.value); setErr('') }} aria-invalid={!!err} className="h-12" />
            <FieldError>{err}</FieldError>
          </Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRename(false)}>Отмена</Button>
            <Button variant="primary" data-save-name onClick={() => { const v = nm.trim(); if (v.length < 2) return setErr('Имя — хотя бы 2 буквы.'); s.name = v.slice(0, 24); Store.save(); setRename(false) }}>Сохранить</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={reset} onOpenChange={setReset}>
        <DialogContent size="sm" showCloseButton={false}>
          <DialogHeader><DialogTitle>Стереть весь прогресс?</DialogTitle><DialogDescription>Опыт, печати и достижения пропадут. Это нельзя отменить.</DialogDescription></DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReset(false)}>Отмена</Button>
            <Button variant="destructive" data-confirm-reset onClick={() => { setReset(false); Store.reset(); P.queue = []; go('#/welcome') }}>Стереть</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Page>
  )
}
