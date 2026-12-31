import { useState } from 'react'
import type { NotifyPrefs } from '../types'
import { pushConfigured, pushSupported } from '../services/push'
import { LEAD_HOURS, notifyPrefs } from '../lib/notifications'
import { canScore } from '../lib/game'
import { t } from '../i18n'
import { useApp } from '../store/AppContext'
import { MascotImg } from './Mascots'
import { Segmented, Toggle } from './ui'

/**
 * Notifiche di questo dispositivo: un solo interruttore «Attiva notifiche» (avvisi del telefono e, se il server è
 * configurato, push anche con l'app chiusa). Cosa notificare si sceglie per membro; il promemoria per dispositivo.
 * La campanella dentro l'app c'è sempre.
 */
export function NotificationsCard() {
  const { prefs, setPrefs, me, upsertMember, mode, persistent, enableNotifications, disableNotifications, sendTestPush } = useApp()
  const supported = typeof Notification !== 'undefined'
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  const on = (prefs.systemNotif || prefs.pushEnabled) && supported && Notification.permission === 'granted'
  const server = pushConfigured() && pushSupported() && mode === 'drive'
  const err = (e: unknown) => (e instanceof Error ? e.message : String(e))
  const mine = notifyPrefs(me)

  const turnOn = async () => {
    setMsg(null); setBusy(true)
    try {
      const e = await enableNotifications()
      setMsg(e ? { text: t('Notifiche attivate, ma il server delle notifiche non risponde ({e}). Le riceverai finché l\'app è aperta o in background; puoi riprovare dal pulsante qui sotto.', { e }), bad: true } : { text: t('Notifiche attivate su questo dispositivo.') })
    } catch (e) { setMsg({ text: err(e), bad: true }) } finally { setBusy(false) }
  }
  const turnOff = async () => { setMsg(null); setBusy(true); try { await disableNotifications() } finally { setBusy(false) } }
  const retry = async () => {
    setMsg(null); setBusy(true)
    try { const e = await enableNotifications(); setMsg(e ? { text: e, bad: true } : { text: t('Notifiche attive anche con l\'app chiusa.') }) } catch (e) { setMsg({ text: err(e), bad: true }) } finally { setBusy(false) }
  }
  const test = async () => { setMsg(null); setBusy(true); try { await sendTestPush() } catch (e) { setMsg({ text: err(e), bad: true }) } finally { setBusy(false) } }
  const setKind = (k: keyof NotifyPrefs, v: boolean) => { if (me) upsertMember({ ...me, notify: { ...mine, [k]: v } }) }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <MascotImg kind="notifF" className="h-20 w-auto shrink-0" />
        <p className="text-body-small text-on-surface-variant">{t('Nell\'app trovi sempre la campanella. Attivando le notifiche le ricevi anche come avviso del telefono.')}</p>
      </div>
      {!supported ? (
        <p className="notice">{t('Questo browser non supporta le notifiche di sistema. Su iPhone servono iOS 16.4+ e l\'app aggiunta alla schermata Home.')}</p>
      ) : (
        <>
          <Toggle checked={on} onChange={(v) => void (v ? turnOn() : turnOff())} label={t('Attiva notifiche')} hint={server ? t('Anche con l\'app chiusa') : t('Quando l\'app è aperta o in background')} />
          {on && <button className="btn btn-tonal w-full" disabled={busy} onClick={() => void test()}>{t('Invia una notifica di prova')}</button>}
          {on && server && !prefs.pushEnabled && <button className="btn btn-tonal w-full" disabled={busy} onClick={() => void retry()}>{t('Riprova ad attivarle anche con l\'app chiusa')}</button>}
          {msg && <p className={`text-body-medium ${msg.bad ? 'text-error' : 'text-on-surface-variant'}`}>{msg.text}</p>}
        </>
      )}

      {me && (
        <div className="card-outlined p-3">
          <p className="mb-1 text-label-medium text-on-surface-variant">{t('Avvisami quando')}</p>
          <Toggle checked={mine.match} onChange={(v) => setKind('match', v)} label={t('c’è una nuova partita o cambia l’orario')} />
          <Toggle checked={mine.scores} onChange={(v) => setKind('scores', v)} label={t('escono i punteggi')} />
          <Toggle checked={mine.member} onChange={(v) => setKind('member', v)} label={t('entra qualcuno nella lega')} />
        </div>
      )}

      <div className="card-outlined p-3">
        <Toggle checked={prefs.reminders} onChange={(v) => setPrefs({ reminders: v })} label={t('Promemoria della formazione')} hint={canScore(me) ? t('Solo se non l’hai ancora schierata. Dopo la partita ti ricorda anche i punteggi.') : t('Solo se non l’hai ancora schierata')} />
        {prefs.reminders && (
          <div className="mt-2">
            <p className="mb-2 text-label-medium text-on-surface-variant">{t('Quanto prima della chiusura')}</p>
            <Segmented value={String(prefs.leadHours)} options={LEAD_HOURS.map((h) => ({ id: String(h), label: t('{n} h', { n: h }) }))} onChange={(v) => setPrefs({ leadHours: Number(v) })} />
          </div>
        )}
        {prefs.reminders && !server && <p className="mt-2 text-body-small text-on-surface-variant">{t('Senza il server delle notifiche il promemoria arriva solo se l\'app è aperta o in background.')}</p>}
      </div>

      <p className="text-body-small text-on-surface-variant">
        {server ? t('Con l\'app chiusa le notifiche arrivano dal server delle notifiche.') : t('Senza il server delle notifiche il sito non può svegliare il telefono: le notifiche arrivano mentre l\'app è aperta o in background e quelle perse le trovi alla riapertura.')}
        {' '}{persistent ? t('L\'accesso persistente tiene attiva la sessione Google anche in background.') : t('La sessione Google dura 1 ora: con l\'accesso persistente (scheda Sincronizzazione) non serve rinnovarla.')}
      </p>
    </div>
  )
}
