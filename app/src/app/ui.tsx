// Общие детали интерфейса «Хрониста», собранные из компонентов Fluid Functionalism.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, X, Map as MapIcon, BookOpen, ScrollText, User, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsItem } from '@/components/ui/tabs'
import { Banner, BannerTitle, BannerDescription } from '@/components/ui/banner'
import { useFluidHover, useRegisterFluidHoverItem } from '@/hooks/use-fluid-hover'
import { FluidHoverHighlight } from '@/components/fluid-hover-highlight'
import { typeClass } from '@/lib/type-scale'
import { spring } from '@/lib/springs'
import { cn } from '@/lib/utils'
import { go } from '@/app/router'
import { U } from '@/lib/chronist'

export const t = typeClass

// ---------- Каркас экрана ----------
export function TopBar({ title, back, onLeave, right }: { title: string; back?: string; onLeave?: () => void; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1 bg-surface-1/90 px-2 backdrop-blur supports-[backdrop-filter]:bg-surface-1/75">
      <div className="w-16 shrink-0">
        {onLeave ? (
          <Button variant="ghost" size="icon" aria-label="Выйти" data-act="leave" onClick={onLeave} className="size-11"><X size={20} /></Button>
        ) : back ? (
          <Button variant="ghost" size="icon" aria-label="Назад" data-go={back} onClick={() => go(back)} className="size-11"><ArrowLeft size={20} /></Button>
        ) : null}
      </div>
      <div className={cn(t('subtitle'), 'min-w-0 flex-1 truncate text-center font-semibold')}>{title}</div>
      <div className={cn(t('caption'), 'w-16 shrink-0 whitespace-nowrap text-right tabular-nums text-muted-foreground pr-2')}>{right}</div>
    </header>
  )
}

const NAV = [
  { k: 'map', label: 'Путь', href: '#/map', icon: MapIcon },
  { k: 'dict', label: 'Словарь', href: '#/dict/terms', icon: BookOpen },
  { k: 'memos', label: 'Памятки', href: '#/memos', icon: ScrollText },
  { k: 'me', label: 'Я', href: '#/me', icon: User },
]
export function BottomNav({ active }: { active: string }) {
  const idx = Math.max(0, NAV.findIndex(n => n.k === active))
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-center bg-surface-1/90 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur" aria-label="Разделы">
      <Tabs idPrefix="nav" selectedIndex={idx} onSelect={i => go(NAV[i].href)} activeLabel className="tabs-nav">
        {NAV.map((n, i) => <TabsItem key={n.k} index={i} label={n.label} icon={n.icon} data-go={n.href} />)}
      </Tabs>
    </nav>
  )
}

export function Page({ title, back, nav, children, className }: { title: string; back?: string; nav?: string; children: ReactNode; className?: string }) {
  return (
    <>
      <TopBar title={title} back={back} />
      <main className={cn('page reveal-product mx-auto flex w-full max-w-[560px] flex-col gap-4 px-4 pt-2', nav ? 'pb-28' : 'pb-10', className)}>{children}</main>
      {nav && <BottomNav active={nav} />}
    </>
  )
}

// Полоса прогресса: ширина едет на пружине moderate.
export function Meter({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn('meter h-1.5 w-full overflow-hidden rounded-full bg-active', className)} aria-hidden>
      <motion.i className="block h-full rounded-full bg-foreground" initial={false} animate={{ width: `${Math.max(0, Math.min(100, value))}%` }} transition={spring.moderate} />
    </div>
  )
}

export function Stars({ n, max = 3 }: { n: number; max?: number }) {
  return <span className="stars tracking-[0.15em]" aria-label={`${n} из ${max} звёзд`}>{'★'.repeat(n)}{'☆'.repeat(max - n)}</span>
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className={cn(t('micro'), 'h2 mt-3 font-semibold uppercase tracking-[0.08em] text-muted-foreground')}>{children}</h2>
}

export function Muted({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn(t('caption'), 'muted text-muted-foreground', className)}>{children}</p>
}

// Белая поверхность уровня 3 (лестница поверхностей FF).
export function Surface({ children, className, ...rest }: { children: ReactNode; className?: string } & Record<string, any>) {
  return <div className={cn('rounded-2xl bg-surface-3 p-4 shadow-surface-2', className)} {...rest}>{children}</div>
}

// Текст с ударениями: «а\u0301» → гласная в .stress, знак рисует CSS (шрифт сам ставит его криво).
const STRESS = /([^\s])\u0301/g
export function Tx({ s }: { s: any }) {
  const str = String(s ?? '')
  if (!str.includes('\u0301')) return <>{str}</>
  const out: ReactNode[] = []; let last = 0; let m: RegExpExecArray | null; STRESS.lastIndex = 0
  while ((m = STRESS.exec(str))) {
    if (m.index > last) out.push(str.slice(last, m.index))
    out.push(<span key={m.index} className={cn('stress', m[1] !== m[1].toLowerCase() && 'up')}>{m[1]}</span>)
    last = m.index + m[0].length
  }
  if (last < str.length) out.push(str.slice(last))
  return <>{out}</>
}
export const stressHtml = (html: string) => html.replace(STRESS, (_m, ch) => `<span class="stress${ch !== ch.toLowerCase() ? ' up' : ''}">${ch}</span>`)

export function Html({ html, className }: { html: string; className?: string }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: stressHtml(html) }} />
}

// ---------- Портрет ----------
export function Portrait({ p, size = 72 }: { p: any; size?: number }) {
  const style = { width: size, height: Math.round(size * 1.25) }
  if (p.portrait) {
    return (
      <figure className="portrait shrink-0" style={{ width: size }}>
        <img src={p.portrait.src} alt={`Портрет: ${p.name}`} loading="lazy" className="block rounded-xl object-cover object-top shadow-surface-2" style={style} />
      </figure>
    )
  }
  const ini = p.name.replace(/[^A-ZА-ЯЁ]/g, '').slice(0, 2)
  return (
    <div className={cn(t('subtitle'), 'portrait empty flex shrink-0 items-center justify-center rounded-xl bg-active font-semibold text-muted-foreground')} style={style}>{ini}</div>
  )
}

const dot = (x: string) => /[.!?]$/.test(x) ? x : x + '.'
export function PortraitCredit({ p }: { p: any }) {
  if (!p.portrait) return null
  const c = p.portrait
  return (
    <p className={cn(t('micro'), 'credit text-muted-foreground')}>
      {c.note ? <>{dot(c.note)} </> : null}{dot(c.caption)} Источник: <a className="underline underline-offset-2" href={c.page} target="_blank" rel="noopener noreferrer">Викисклад</a>, {c.license}.
    </p>
  )
}

export function PersonCard({ p }: { p: any }) {
  return (
    <Surface className="person flex gap-3">
      <Portrait p={p} />
      <div className="min-w-0 flex-1">
        <div className={cn(t('subtitle'), 'font-semibold')}>{p.name}</div>
        {p.clues.map((c: string) => <div key={c} className={t('caption')}>{c}</div>)}
        <div className="mt-1.5"><PortraitCredit p={p} /></div>
      </div>
    </Surface>
  )
}

// ---------- Варианты ответа: один fluid hover на весь список ----------
export type OptState = 'idle' | 'right' | 'wrong' | 'dim'
function OptRow({ index, registerItem, label, state, disabled, onPick, k }: any) {
  const ref = useRef<HTMLButtonElement>(null)
  useRegisterFluidHoverItem(registerItem, index, ref)
  return (
    <button
      ref={ref}
      type="button"
      data-k={k}
      disabled={disabled}
      onClick={onPick}
      className={cn(
        t('body'),
        'opt relative z-10 flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition-[background-color,box-shadow,color] duration-80',
        'shadow-[inset_0_0_0_1px_var(--border)] active:bg-active disabled:cursor-default',
        state === 'right' && 'right bg-[color-mix(in_oklab,var(--success)_16%,transparent)] shadow-[inset_0_0_0_1.5px_var(--success)] font-semibold',
        state === 'wrong' && 'wrong bg-[color-mix(in_oklab,var(--destructive)_12%,transparent)] shadow-[inset_0_0_0_1.5px_var(--destructive)]',
        state === 'dim' && 'text-muted-foreground',
      )}
    >
      <span className="flex-1">{label}</span>
      {state === 'right' && <Check size={18} aria-hidden />}
      {state === 'wrong' && <X size={18} aria-hidden />}
    </button>
  )
}

export function OptionList({ options, states, disabled, onPick }: { options: string[]; states?: OptState[]; disabled?: boolean; onPick: (k: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const hover = useFluidHover(ref)
  return (
    <div ref={ref} className="opts relative flex flex-col gap-2" {...hover.handlers}>
      <FluidHoverHighlight hover={hover} hidden={disabled} className="rounded-xl bg-hover" />
      {options.map((o, k) => (
        <OptRow key={k + o} k={k} index={k} registerItem={hover.registerItem} label={o} state={states?.[k] || 'idle'} disabled={disabled} onPick={() => onPick(k)} />
      ))}
    </div>
  )
}

// ---------- Обратная связь ----------
export function Feedback({ ok, near, title, children }: { ok: boolean | null; near?: boolean; title: ReactNode; children?: ReactNode }) {
  const status = ok === null ? 'default' : ok ? 'success' : near ? 'warning' : 'error'
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={spring.moderate} className={cn('fb', ok === null ? '' : ok ? 'ok' : 'no')} role="status">
      <Banner status={status as any} contrast="high">
        <BannerTitle>{title}</BannerTitle>
        {children ? <BannerDescription>{children}</BannerDescription> : null}
      </Banner>
    </motion.div>
  )
}

// ---------- Всплывающее сообщение ----------
let pushToast: (m: string) => void = () => {}
export function toast(msg: string) { pushToast(msg) }
export function Toaster() {
  const [msg, setMsg] = useState<{ text: string; id: number } | null>(null)
  useEffect(() => {
    let timer: any
    pushToast = text => { setMsg({ text, id: Date.now() }); clearTimeout(timer); timer = setTimeout(() => setMsg(null), 3200) }
    const clear = () => setMsg(null)
    window.addEventListener('hashchange', clear)
    return () => { window.removeEventListener('hashchange', clear); clearTimeout(timer) }
  }, [])
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4">
      <AnimatePresence>
        {msg && (
          <motion.div key={msg.id} id="toast" role="status" className={cn(t('caption'), 'pointer-events-auto max-w-[480px] rounded-xl bg-foreground px-4 py-3 text-background shadow-surface-5')}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: spring.moderate.exit }} transition={spring.moderate}>
            {msg.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function plural(n: number, a: string, b: string, c: string) { return `${n} ${U.plural(n, a, b, c)}` }
