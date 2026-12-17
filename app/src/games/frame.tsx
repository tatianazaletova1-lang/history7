import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { TopBar, Meter, t } from '@/app/ui'
import { go } from '@/app/router'
import { P } from '@/lib/chronist'
import { cn } from '@/lib/utils'

export type Res = { correct: number; total: number; xp: number; [k: string]: any }
export type Done = (r: Res) => void

// Общий счётчик ответа: XP, серия, архив.
export function score(res: Res, ok: boolean, archiveItem: { type: string; ref: string } | null | undefined, xp = 10) {
  res.total++
  P.answer(ok)
  if (ok) { res.correct++; res.xp += xp }
  else if (archiveItem) P.toArchive(archiveItem)
}

export function GameFrame({ title, back, idx, total, counter, children }: { title: string; back: string; idx: number; total: number; counter?: ReactNode; children: ReactNode }) {
  const [ask, setAsk] = useState(false)
  const pct = total ? Math.round(idx / total * 100) : 0
  return (
    <>
      <TopBar title={title} onLeave={() => setAsk(true)} right={counter != null ? counter : total ? `${Math.min(idx + 1, total)}/${total}` : ''} />
      <div className="sticky top-14 z-20 px-4"><Meter value={pct} /></div>
      <main className="game mx-auto flex w-full max-w-[560px] flex-col gap-4 px-4 pb-12 pt-4">{children}</main>
      <Dialog open={ask} onOpenChange={setAsk}>
        <DialogContent size="sm" showCloseButton={false} className="leave-dialog">
          <DialogHeader>
            <DialogTitle>Выйти из шага?</DialogTitle>
            <DialogDescription>Прогресс этого шага не сохранится. Опыт за уже данные ответы останется.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAsk(false)} data-stay>Остаться</Button>
            <Button variant="primary" onClick={() => { setAsk(false); go(back) }} data-confirm-leave>Выйти</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function Prompt({ children }: { children: ReactNode }) {
  return <p className={cn(t('subtitle'), 'prompt font-medium')}>{children}</p>
}

export function NextButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <Button variant="primary" className="h-12 w-full" data-next onClick={onClick} autoFocus>{label}</Button>
}
