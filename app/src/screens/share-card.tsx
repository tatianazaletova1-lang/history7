// «Похвастушка»: карточка достижения для скриншота и отправки в чат класса.
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Share } from '@/lib/share'
import { P, U } from '@/lib/chronist'
import { Tx, toast, t } from '@/app/ui'
import { cn } from '@/lib/utils'

export function BragCard({ id }: { id: string }) {
  const a = Share.info(id), st = Share.stats()
  const when = P.s.ach[id] ? new Date(P.s.ach[id]).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : U.today()
  return (
    <div className="brag parchment relative flex flex-col items-center gap-1.5 rounded-md px-5 py-6 text-center" data-brag={id}>
      <div aria-hidden className="pointer-events-none absolute inset-2 rounded-sm border-[3px] border-double border-brass-lo/80" />
      <div className="font-display text-[19px] font-black leading-[24px]">Летопись хрониста</div>
      <div className={cn(t('micro'), 'text-muted-foreground')}>История Нового времени · конец XV — XVII в.</div>
      <div className="my-1 font-serif text-[60px] leading-[68px] text-brass-lo">{a.sym}</div>
      <div className="hand text-brass-lo">достижение</div>
      <div className="font-display text-[26px] font-black leading-[30px]">{a.title}</div>
      {a.text ? <div className={t('caption')}>{a.text}</div> : null}
      {a.def ? <div className="hand"><Tx s={a.def} /></div> : null}
      <div className="mt-2 w-2/3 border-t border-dashed border-brass-lo/60" />
      <div className={cn(t('caption'), 'font-semibold')}>{st.name} · ранг: {st.title}</div>
      <div className={cn(t('micro'), 'text-muted-foreground')}>{st.line}</div>
      <div className="hand text-muted-foreground">{when}</div>
    </div>
  )
}

// Один хост на всё приложение: показывает очередь новых достижений и карточку по запросу.
let api: { show: (id: string, fromQueue?: boolean) => void; queue: () => void } = { show: () => {}, queue: () => {} }
export const Achievements = { show: (id: string) => api.show(id), queue: () => api.queue() }

export function AchievementHost() {
  // cur остаётся на месте во время закрытия, чтобы карточка уходила вместе с окном.
  const [cur, setCur] = useState<{ id: string; fromQueue: boolean } | null>(null)
  const [open, setOpen] = useState(false)
  const openRef = useRef(false)
  useEffect(() => {
    const show = (id: string, fromQueue = false) => { openRef.current = true; setCur({ id, fromQueue }); setOpen(true) }
    api = {
      show,
      queue: () => { if (openRef.current || !P.queue.length) return; show(P.queue.shift()!, true) },
    }
  }, [])
  const close = () => { openRef.current = false; setOpen(false); setTimeout(() => api.queue(), 260) }
  const share = async () => {
    if (!cur) return
    const r = await Share.send(cur.id).catch(() => 'error')
    toast(r === 'shared' ? 'Отправлено!' : r === 'downloaded' ? 'Картинка сохранена — отправь её в чат' : r === 'cancel' ? 'Отменено' : 'Не получилось — сделай скриншот')
  }
  return (
    <Dialog open={open} onOpenChange={o => { if (!o) close() }}>
      <DialogContent size="sm" showCloseButton={false} className="modal" aria-describedby={undefined}>
        {cur && (
          <div className="flex flex-col gap-3">
            <DialogTitle className="modal-new hand text-center text-[26px] text-brass-hi">
              {cur.fromQueue ? 'Новое достижение!' : 'Достижение'}
            </DialogTitle>
            <BragCard id={cur.id} />
            <DialogDescription className={cn(t('caption'), 'hint text-center text-muted-foreground')}>
              Сделай скриншот этой карточки и отправь в чат класса — или нажми «Поделиться».
            </DialogDescription>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" className="h-12" data-close onClick={close}>{P.queue.length ? 'Следующее' : 'Закрыть'}</Button>
              <Button variant="primary" className="h-12" data-share onClick={share}>Поделиться</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
