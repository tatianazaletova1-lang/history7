// Ядро «Хрониста»: утилиты, доступ к данным, прогресс ученика, генераторы вопросов.
// Перенесено из прототипа без изменения логики, кроме одного: все станции открыты сразу.
import { TERMS } from '@/data/terms'
import { EVENTS, PERSONS } from '@/data/events'
import { MEMOS } from '@/data/memos'
import { STATIONS, RANKS, ACHIEVEMENTS } from '@/data/path'
import { PORTRAITS } from '@/data/portraits'

export { TERMS, EVENTS, PERSONS, MEMOS, STATIONS, RANKS, ACHIEVEMENTS }

export const U = {
  shuffle<T>(a: T[]): T[] { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a },
  sample<T>(a: T[], n: number): T[] { return U.shuffle(a).slice(0, n) },
  plain(s: any): string { return String(s).replace(/\u0301/g, '') },
  esc(s: any): string { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]) },
  slug(s: any): string { return U.plain(s).toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '-').replace(/^-|-$/g, '') },
  uniq<T>(a: T[]): T[] { return [...new Set(a)] },
  plural(n: number, one: string, few: string, many: string) { const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return one; if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few; return many },
  today() { return new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) },
  cap(s: string) { return s.charAt(0).toUpperCase() + s.slice(1) },
}

// ---------- Данные ----------
export const DB = (() => {
  TERMS.forEach(t => { t.id = U.slug(t.t) })
  MEMOS.forEach(m => m.defs.forEach((d: any) => { d.id = 'm-' + U.slug(d.t); d.s = 'memo'; d.memo = m.id }))
  const byId: Record<string, any> = {}
  TERMS.forEach(t => byId[t.id] = t)
  MEMOS.forEach(m => m.defs.forEach((d: any) => byId[d.id] = d))
  const evById: Record<string, any> = {}; EVENTS.forEach(e => evById[e.id] = e)
  const pById: Record<string, any> = {}; PERSONS.forEach(p => { pById[p.id] = p; if (PORTRAITS[p.id]) p.portrait = { ...PORTRAITS[p.id], src: (window as any).__PORTRAIT_SRC?.[p.id] || `img/portraits/${p.id}.jpg` } })
  const stById: Record<string, any> = {}; STATIONS.forEach((s, i) => { s.n = i + 1; stById[s.id] = s })
  return {
    term: (id: string) => byId[id],
    termByName: (name: string) => TERMS.find(t => U.plain(t.t) === U.plain(name)),
    terms: (st: string) => TERMS.filter(t => t.s === st),
    memoTerms: () => MEMOS.flatMap(m => m.defs),
    event: (id: string) => evById[id],
    events: (st?: string) => EVENTS.filter(e => e.kind !== 'life' && (!st || e.s === st)),
    person: (id: string) => pById[id],
    persons: (st?: string) => PERSONS.filter(p => !st || p.s === st),
    station: (id: string) => stById[id],
    memo: (id: string) => MEMOS.find(m => m.id === id),
  }
})()

// ---------- Хранилище ----------
type State = {
  v: number; name: string; xp: number; steps: Record<string, boolean>; stations: Record<string, any>;
  archive: string[]; ach: Record<string, number>; streak: number; best: number; fixed: number; ok: number; bad: number;
  algos: Record<string, boolean>; final: null | { passed: boolean; best: number }
}
const listeners = new Set<() => void>()
let version = 0
export const Store = (() => {
  const KEY = 'chronist.v1'
  let mem: State | null = null
  const blank = (): State => ({ v: 1, name: '', xp: 0, steps: {}, stations: {}, archive: [], ach: {}, streak: 0, best: 0, fixed: 0, ok: 0, bad: 0, algos: {}, final: null })
  return {
    get(): State {
      if (mem) return mem
      try { const s = localStorage.getItem(KEY); mem = s ? Object.assign(blank(), JSON.parse(s)) : blank() } catch { mem = blank() }
      return mem!
    },
    save() {
      try { localStorage.setItem(KEY, JSON.stringify(mem)) } catch { /* без хранилища прогресс живёт до закрытия вкладки */ }
      version++; listeners.forEach(f => f())
    },
    reset() { mem = blank(); this.save() },
    subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f) } },
    version: () => version,
  }
})()

// ---------- Прогресс, ранги, достижения ----------
export const P: any = {
  get s() { return Store.get() },
  queue: [] as string[],
  rankIndex(xp = P.s.xp) { let r = 0; RANKS.forEach((k, i) => { if (xp >= k.xp) r = i }); return r },
  rank(i = P.rankIndex()) { const k = RANKS[i]; const t = DB.termByName(k.term); return { i, name: k.name || U.plain(k.term), term: k.term, def: t ? t.d : '', xp: k.xp } },
  title() { return P.s.final && P.s.final.passed ? 'Хронист' : P.rank().name },
  addXP(n: number) {
    if (!n) return
    const before = P.rankIndex()
    P.s.xp += n
    const after = P.rankIndex()
    for (let i = before + 1; i <= after; i++) P.grant('rank_' + i)
    Store.save()
  },
  grant(id: string) {
    if (P.s.ach[id]) return false
    P.s.ach[id] = Date.now()
    P.queue.push(id)
    Store.save()
    return true
  },
  answer(ok: boolean) {
    if (ok) { P.s.ok++; P.s.streak++; P.s.best = Math.max(P.s.best, P.s.streak); if (P.s.streak >= 10) P.grant('streak10') }
    else { P.s.bad++; P.s.streak = 0 }
    Store.save()
  },
  toArchive(item: { type: string; ref: string } | null | undefined) { if (!item) return; const key = item.type + ':' + item.ref; if (!P.s.archive.includes(key)) { P.s.archive.push(key); Store.save() } },
  fromArchive(item: { type: string; ref: string }) { const key = item.type + ':' + item.ref; const i = P.s.archive.indexOf(key); if (i >= 0) { P.s.archive.splice(i, 1); P.s.fixed++; if (P.s.fixed >= 10) P.grant('archivist'); Store.save() } },
  stationIndex(id: string) { return STATIONS.findIndex(s => s.id === id) },
  stationState(id: string) { return P.s.stations[id] || { passed: false, stars: 0, best: 0 } },
  // Все станции открыты сразу: ученик заходит на любую в любом порядке.
  stationOpen(_id: string) { return true },
  allPassed() { return STATIONS.every(s => P.stationState(s.id).passed) },
  stepDone(st: string, step: string) { return !!P.s.steps[st + ':' + step] },
  // Внутри станции шаги идут по порядку: свиток → тренировки → испытание.
  stepOpen(st: string, idx: number) { const steps = Path.steps(st); return idx === 0 || steps.slice(0, idx).every(x => P.stepDone(st, x.id)) },
  markStep(st: string, step: string) { const k = st + ':' + step; const first = !P.s.steps[k]; P.s.steps[k] = true; if (first) P.grant('first_step'); Store.save(); return first },
  stars() { return STATIONS.reduce((a, s) => a + P.stationState(s.id).stars, 0) },
  passedCount() { return STATIONS.filter(s => P.stationState(s.id).passed).length },
  // Ближайшая непройденная станция после данной (по кругу) — подсказка «куда дальше».
  nextUnpassed(fromId?: string) {
    const start = fromId ? P.stationIndex(fromId) + 1 : 0
    for (let k = 0; k < STATIONS.length; k++) { const st = STATIONS[(start + k) % STATIONS.length]; if (!P.stationState(st.id).passed) return st }
    return null
  },
}

// ---------- Шаги станции ----------
export type Step = { id: string; kind: string; title: string; hint: string }
export const Path = {
  steps(stId: string): Step[] {
    const st = DB.station(stId)
    const ev = DB.events(stId), ps = DB.persons(stId)
    const s: Step[] = [
      { id: 'scroll', kind: 'scroll', title: 'Свиток станции', hint: 'прочитай термины, даты и личности' },
      { id: 'cards', kind: 'cards', title: 'Карточки', hint: 'термин → определение' },
      { id: 'pairs', kind: 'pairs', title: 'Пары', hint: 'соедини термин и определение' },
    ]
    if (ev.length >= 2) s.push({ id: 'timeline', kind: 'timeline', title: 'Лента времени', hint: 'поставь событие на год' })
    if (ev.length >= 3) s.push({ id: 'chain', kind: 'chain', title: 'Цепочка событий', hint: 'расставь по порядку' })
    if (ps.length) s.push({ id: 'who', kind: 'who', title: 'Кто я?', hint: 'узнай личность по подсказкам' })
    if (st.sort) s.push({ id: 'sort', kind: 'sort', title: 'Сортировка', hint: 'разложи по группам' })
    s.push({ id: 'test', kind: 'test', title: 'Испытание станции', hint: 'от 60% — печать станции' })
    return s
  },
}

// ---------- Вопросы ----------
// body и explain — готовый HTML из экранированного текста учебника.
export type Question = { type: string; ref: string; prompt: string; body: string; options: string[]; answer: string; explain: string; person?: any }
export const Q = {
  // Скрываем в определении сам термин и однокоренные слова, чтобы не было подсказки.
  mask(term: string, text: string) {
    const words = U.plain(term).replace(/\(.*?\)/g, ' ').split(/[\s-]+/).filter(w => w.length >= 3)
    let out = text
    words.forEach(w => {
      const stem = w.length >= 6 ? w.slice(0, 5) : w.length >= 4 ? w.slice(0, w.length - 1) : w
      const re = new RegExp('(^|[^а-яёa-z])(' + stem + '[а-яёa-z]*)', 'gi')
      out = out.replace(re, (_m, pre) => pre + '…')
    })
    return out
  },
  termOptions(t: any, n = 4) {
    const pool = t.s === 'memo' ? DB.memoTerms() : TERMS
    const same = U.shuffle(pool.filter(x => x.id !== t.id && x.s === t.s))
    const other = U.shuffle(pool.filter(x => x.id !== t.id && x.s !== t.s))
    return U.shuffle([t, ...same.concat(other).slice(0, n - 1)])
  },
  term(t: any): Question {
    const opts = Q.termOptions(t)
    return {
      type: 'term', ref: t.id, prompt: 'Какой термин подходит к определению?',
      body: U.esc(Q.mask(t.t, t.d)), options: opts.map(o => U.plain(o.t)), answer: U.plain(t.t),
      explain: `<b>${U.esc(t.t)}</b> — ${U.esc(t.d)}`,
    }
  },
  year(e: any): Question {
    if (e.approx) {
      const labels = U.shuffle(['10-е гг. XVII в.', '50-е гг. XVI в.', '80-е гг. XVI в.', '60-е гг. XVII в.']).slice(0, 3)
      return { type: 'year', ref: e.id, prompt: 'Когда это было?', body: U.esc(U.cap(e.text)), options: U.shuffle([e.date, ...labels]), answer: e.date, explain: `<b>${U.esc(e.date)}</b> — ${U.esc(e.text)}` }
    }
    const others = U.uniq(EVENTS.map(x => x.y)).filter(y => y !== e.y && Math.abs(y - e.y) <= 60)
    const ds = U.sample(others, 3)
    while (ds.length < 3) { const y = e.y + (Math.random() < .5 ? -1 : 1) * (5 + Math.floor(Math.random() * 40)); if (y !== e.y && !ds.includes(y)) ds.push(y) }
    const range = !!e.y2
    return {
      type: 'year', ref: e.id, prompt: range ? 'В каком году это началось?' : 'В каком году это было?',
      body: U.esc(U.cap(e.text)), options: U.shuffle([e.y, ...ds]).map(String), answer: String(e.y),
      explain: `<b>${U.esc(e.date)}</b> — ${U.esc(e.text)}`,
    }
  },
  order(a: any, b: any): Question {
    const first = a.y < b.y ? a : b
    return {
      type: 'year', ref: first.id, prompt: 'Что было раньше?', body: '',
      options: U.shuffle([a, b]).map(e => U.cap(e.text)), answer: U.cap(first.text),
      explain: [a, b].sort((x, y) => x.y - y.y).map(e => `<b>${U.esc(e.date)}</b> — ${U.esc(e.text)}`).join('<br>'),
    }
  },
  person(p: any): Question {
    const same = PERSONS.filter(x => x.id !== p.id && x.s === p.s)
    const other = PERSONS.filter(x => x.id !== p.id && x.s !== p.s)
    const opts = U.shuffle([p, ...U.shuffle(same).concat(U.shuffle(other)).slice(0, 3)])
    return {
      type: 'person', ref: p.id, prompt: 'Кто я?', body: p.clues.map((c: string) => '• ' + U.esc(c)).join('<br>'),
      options: opts.map(o => o.name), answer: p.name, explain: `<b>${U.esc(p.name)}</b>: ` + p.clues.map(U.esc).join('; '), person: p,
    }
  },
  orderPairs(evs: any[], n: number) {
    const out: Question[] = []; const list = U.shuffle(evs)
    for (let i = 0; i < list.length && out.length < n; i++) for (let j = i + 1; j < list.length && out.length < n; j++) {
      if (list[i].y !== list[j].y && !list[i].approx && !list[j].approx) { out.push(Q.order(list[i], list[j])); i = j; break }
    }
    return out
  },
  stationTest(stId: string) {
    const terms = DB.terms(stId), evs = DB.events(stId), ps = DB.persons(stId)
    const qs: Question[] = []
    const nP = ps.length ? Math.min(2, ps.length) : 0
    const nY = evs.length >= 2 ? 2 : evs.length
    const nO = evs.length >= 2 ? 1 : 0
    U.sample(ps, nP).forEach(p => qs.push(Q.person(p)))
    U.sample(evs, nY).forEach(e => qs.push(Q.year(e)))
    qs.push(...Q.orderPairs(evs, nO))
    U.sample(terms, 8 - qs.length).forEach(t => qs.push(Q.term(t)))
    return U.shuffle(qs)
  },
  finalExam() {
    const qs: Question[] = []
    U.sample(TERMS.filter(t => t.s !== 'general'), 6).forEach(t => qs.push(Q.term(t)))
    U.sample(DB.events(), 4).forEach(e => qs.push(Q.year(e)))
    qs.push(...Q.orderPairs(DB.events(), 3))
    U.sample(PERSONS, 3).forEach(p => qs.push(Q.person(p)))
    return U.shuffle(qs)
  },
  fromArchive(key: string): Question | null {
    const [type, ref] = key.split(':')
    if (type === 'term') { const t = DB.term(ref); return t ? Q.term(t) : null }
    if (type === 'year') { const e = DB.event(ref); return e ? Q.year(e) : null }
    if (type === 'person') { const p = DB.person(ref); return p ? Q.person(p) : null }
    return null
  },
  chainRounds(events: any[]) {
    const pool = U.shuffle(events); const rounds: any[][] = []
    const take = () => { const used = new Set(); const out: any[] = []; for (const e of pool.slice()) { if (out.length === 4) break; if (!used.has(e.y)) { used.add(e.y); out.push(e); pool.splice(pool.indexOf(e), 1) } } return out }
    const n = events.length >= 7 ? 2 : 1
    for (let k = 0; k < n; k++) { const r = take(); if (r.length >= 3) rounds.push(r.sort((a, b) => a.y - b.y)) }
    return rounds.map(r => r.map(e => ({ key: e.id, label: U.cap(e.text), after: e.date })))
  },
}

// Хук для тестов: текущая игра и её правильный ответ.
export function hook(obj: any) { (window as any).__game = obj }
