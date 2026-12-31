import { useApp } from '../store/AppContext'
import { FORMATION, ROLES, fmt, isAdmin, roleName } from '../lib/game'
import { t } from '../i18n'
import { Segmented, Stepper, Toggle } from './ui'

/** Regole della lega: budget, titolari, capitano, formazione per ruoli. Le cambia solo chi organizza. */
export function GameCard() {
  const { db, me, updateSettings } = useApp()
  const s = db.settings
  const roles = ROLES.map((r) => `${FORMATION[r]} ${roleName(r).toLowerCase()}`).join(', ')
  if (!isAdmin(me)) {
    return (
      <ul className="space-y-2 text-body-medium">
        <li>{t('{n} crediti per titolari e riserva', { n: s.budget })}</li>
        <li>{s.byRole ? t('Formazione per ruoli: {roles}', { roles }) : t('{n} titolari, ruoli liberi', { n: s.size })}</li>
        <li>{t('I punti del capitano valgono ×{n}', { n: fmt(s.captain) })}</li>
        <li className="text-on-surface-variant">{t('Le regole le decide chi organizza la lega.')}</li>
      </ul>
    )
  }
  return (
    <div className="space-y-4">
      <Row label={t('Crediti')} hint={t('Per schierare titolari e riserva')}><Stepper label={t('Crediti')} value={s.budget} step={5} min={5} onChange={(budget) => updateSettings({ budget })} /></Row>
      <Toggle checked={s.byRole} onChange={(byRole) => updateSettings({ byRole })} label={t('Formazione per ruoli')} hint={roles} />
      {!s.byRole && <Row label={t('Titolari')} hint={t('Quanti giocatori si schierano')}><Stepper label={t('Titolari')} value={s.size} min={1} max={12} onChange={(size) => updateSettings({ size })} /></Row>}
      <div>
        <p className="mb-2 text-body-large">{t('I punti del capitano valgono')}</p>
        <Segmented value={String(s.captain)} options={[1, 1.5, 2, 3].map((n) => ({ id: String(n), label: `×${fmt(n)}` }))} onChange={(v) => updateSettings({ captain: Number(v) })} />
      </div>
      <p className="text-body-small text-on-surface-variant">{t('Le giornate già pubblicate non cambiano: tengono le regole con cui sono state giocate.')}</p>
    </div>
  )
}

const Row = ({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-3">
    <span><span className="block text-body-large">{label}</span><span className="block text-body-small text-on-surface-variant">{hint}</span></span>
    {children}
  </div>
)
