import { useEffect } from 'react'
import { useApp } from '../store/AppContext'

/** Finché `on` è vero i dati si aggiornano ogni pochi secondi: si vedono subito i bonus e malus segnati dagli altri. */
export function useLiveSync(on: boolean): void {
  const { watchLive } = useApp()
  useEffect(() => (on ? watchLive() : undefined), [on, watchLive])
}
