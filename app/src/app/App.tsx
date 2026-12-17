import { useEffect } from 'react'
import { FluidProvider } from '@/lib/fluid-provider'
import { MEMOS, P, Path, STATIONS } from '@/lib/chronist'
import { go, useProgress, useRoute } from '@/app/router'
import { Toaster } from '@/app/ui'
import { AchievementHost } from '@/screens/share-card'
import { Archive, Dict, Final, MapScreen, Me, Memo, Memos, Play, PlayWorkshop, Station, Welcome, Workshop } from '@/screens/screens'

function Screen() {
  const { parts, key } = useRoute()
  useProgress()
  const [a, b, c] = parts
  const needName = !P.s.name && a !== 'welcome'
  useEffect(() => { if (needName) go('#/welcome') }, [needName])
  if (needName) return null
  const el = (() => {
    switch (a) {
      case 'welcome': return <Welcome />
      case 'st': return <Station id={b} />
      case 'play': return b === 'workshop' ? <PlayWorkshop k={c} /> : <Play id={b} stepId={c} />
      case 'final': return <Final />
      case 'workshop': return <Workshop />
      case 'memos': return <Memos />
      case 'memo': return <Memo id={b} />
      case 'dict': return <Dict tab={b || 'terms'} />
      case 'archive': return <Archive />
      case 'me': return <Me />
      default: return <MapScreen />
    }
  })()
  return <div key={key} id="app" className="min-h-dvh">{el}</div>
}

// Для автотестов: структура пути (только чтение).
;(window as any).__chronist = { STATIONS, Path, MEMOS }

export default function App() {
  return (
    <FluidProvider shape="rounded" size="default">
      <Screen />
      <AchievementHost />
      <Toaster />
    </FluidProvider>
  )
}
