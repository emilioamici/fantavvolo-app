import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { BottomNav, NavDrawer, NavRail, NotificationCenter, Snackbars } from './components/Chrome'
import { ConfirmHost } from './components/Confirm'
import { ACCELERATE, DECELERATE } from './lib/motion'
import { useLang } from './i18n'
import { HomeView } from './components/HomeView'
import { LineupView } from './components/LineupView'
import { MatchesView } from './components/MatchesView'
import { RankingView } from './components/RankingView'
import { RosterView } from './components/RosterView'
import { SettingsView } from './components/SettingsView'
import { Sheets } from './components/Sheets'
import { UpdatePrompt } from './components/UpdatePrompt'
import { WhatsNew } from './components/WhatsNew'
import { Walkthrough } from './components/Walkthrough'
import { Handbook } from './components/Handbook'
import { Gate } from './components/Gate'
import { useApp } from './store/AppContext'
import { useUi } from './store/UiContext'
import { hasSession } from './services/broker'

export default function App() {
  useLang()
  const { tab } = useUi()
  const { mode, status, demoSkipped, offlineSkipped } = useApp()
  // prima pagina: accesso con Google (o demo se scelta); sessione scaduta -> riaccesso
  const gate: 'login' | 'reconnect' | null = mode === 'demo' ? (demoSkipped ? null : 'login') : status === 'auth' && !offlineSkipped ? 'reconnect' : null
  const scroller = useRef<HTMLDivElement>(null)
  // telefono: scorrendo in giù la barra in basso e il «+» si nascondono, risalendo (o cambiando scheda) tornano
  const [navHidden, setNavHidden] = useState(false)
  const lastY = useRef(0)
  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    const y = Math.max(0, Math.min(el.scrollTop, el.scrollHeight - el.clientHeight)) // senza il rimbalzo di iOS
    if (Math.abs(y - lastY.current) <= 6 && y >= 80) return
    setNavHidden(y >= 80 && y > lastY.current)
    lastY.current = y
  }
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }); lastY.current = 0; setNavHidden(false) }, [tab])

  return (
    <MotionConfig reducedMotion="user">
      {gate ? (
        <div ref={scroller} className="h-full overflow-y-auto overscroll-contain bg-surface pt-safe pb-safe">
          <div className="mx-auto min-h-full max-w-md px-4">
            <Gate key={gate} reconnect={gate === 'reconnect'} />
          </div>
          <Snackbars aboveNav={false} />
        </div>
      ) : (
        <div className="flex h-full w-full items-stretch">
          {/* una sola forma di navigazione per volta: barra in basso (telefono), rail (tablet), drawer (desktop) */}
          <NavRail />
          <NavDrawer />

          <main data-nav-hidden={navHidden || undefined} className="relative h-full min-w-0 flex-1 overflow-hidden bg-surface">
            <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto overscroll-contain px-4 pb-40 md:px-6 md:pb-28">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={tab}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: DECELERATE } }}
                  exit={{ opacity: 0, transition: { duration: 0.1, ease: ACCELERATE } }}
                  className="mx-auto max-w-3xl"
                >
                  {tab === 'home' && <HomeView />}
                  {tab === 'lineup' && <LineupView />}
                  {tab === 'matches' && <MatchesView />}
                  {tab === 'ranking' && <RankingView />}
                  {tab === 'roster' && <RosterView />}
                  {tab === 'settings' && <SettingsView />}
                </motion.div>
              </AnimatePresence>
            </div>

            <div id="shell-overlay" className="pointer-events-none absolute inset-0 z-30" />
            <BottomNav />
            <Sheets />
            <WhatsNew />
            <NotificationCenter />
            <Snackbars />
          </main>
        </div>
      )}
      {/* prima apertura: la guida viene prima dell'accesso (non al ritorno dal login di Google) */}
      <Walkthrough first={gate === 'login' && !hasSession()} />
      <Handbook />
      <ConfirmHost />
      <UpdatePrompt />
    </MotionConfig>
  )
}
