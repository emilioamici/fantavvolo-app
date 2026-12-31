import { createContext, useContext, useState, type ReactNode } from 'react'
import type { TabId } from '../types'

/** Il foglio aperto (uno alla volta); senza `id` è un elemento nuovo. */
export type SheetState =
  | { kind: 'match' | 'matchEdit' | 'scores' | 'live' | 'playerEdit' | 'player' | 'ruleEdit' | 'member' | 'memberEdit'; id?: string }
  | null

interface UiCtx {
  tab: TabId
  setTab: (t: TabId) => void
  sheet: SheetState
  openSheet: (s: SheetState) => void
  /** partita scelta nella scheda Formazione */
  lineupMatch: string | null
  goLineup: (matchId: string) => void
}

const Ctx = createContext<UiCtx | null>(null)
export function useUi(): UiCtx {
  const c = useContext(Ctx)
  if (!c) throw new Error('useUi fuori da UiProvider')
  return c
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<TabId>('home')
  const [sheet, openSheet] = useState<SheetState>(null)
  const [lineupMatch, setLineupMatch] = useState<string | null>(null)
  const setTab = (t: TabId) => { setTabState(t); openSheet(null) }
  const goLineup = (matchId: string) => { setLineupMatch(matchId); setTab('lineup') }
  return <Ctx.Provider value={{ tab, setTab, sheet, openSheet, lineupMatch, goLineup }}>{children}</Ctx.Provider>
}
