import { useSyncExternalStore } from 'react'

/** Installazione come app (PWA): da dove si sta guardando il sito e, dove il browser lo permette, la sua finestra di installazione. */
export type Platform = 'iphone' | 'android' | 'computer'

/** iPad compreso in 'iphone': si presenta come un Mac, ma ha lo schermo touch. */
export function platformOf(userAgent: string, touchPoints = 0): Platform {
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) return 'iphone'
  return /Android/.test(userAgent) ? 'android' : 'computer'
}
export const currentPlatform = (): Platform => platformOf(navigator.userAgent, navigator.maxTouchPoints)

/** Vero se l'app è già aperta dalla sua icona e non da una scheda del browser. */
export const isInstalled = (): boolean => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** Evento di Chrome, Edge e simili (Safari e Firefox non lo mandano): si può usare una volta sola. */
interface InstallEvent extends Event { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let event: InstallEvent | null = null
const listeners = new Set<() => void>()
const set = (e: InstallEvent | null) => { event = e; listeners.forEach((f) => f()) }

/** Da chiamare all'avvio: il browser può mandare l'evento prima che la guida sia sullo schermo. */
export function watchInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set(e as InstallEvent) })
  window.addEventListener('appinstalled', () => set(null))
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }

/** Vero quando il browser permette di installare con un tocco (`install`). */
export const useCanInstall = (): boolean => useSyncExternalStore(subscribe, () => !!event)

/** Apre la finestra di installazione del browser; vero se la persona ha accettato. */
export async function install(): Promise<boolean> {
  const e = event
  if (!e) return false
  set(null)
  await e.prompt()
  return (await e.userChoice).outcome === 'accepted'
}
