// Маршруты по хэшу: #/map, #/st/<id>, #/play/<id>/<шаг>, #/final, #/workshop, #/memos, #/memo/<id>,
// #/dict/<terms|dates|people>, #/archive, #/me. Работает и с file://, и на GitHub Pages.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Store } from '@/lib/chronist'

export function go(h: string) {
  if (location.hash === h) window.dispatchEvent(new HashChangeEvent('hashchange'))
  else location.hash = h
}

export function useRoute() {
  const [hash, setHash] = useState(location.hash)
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    const f = () => { (window as any).__game = null; setHash(location.hash); setNonce(n => n + 1); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const parts = hash.replace(/^#\/?/, '').split('/')
  return { parts, key: hash + ':' + nonce }
}

// Перерисовка при изменении прогресса.
export function useProgress() {
  return useSyncExternalStore(Store.subscribe, Store.version)
}
