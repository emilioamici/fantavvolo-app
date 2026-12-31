import { Check, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { AutoRule, Member, Player, PlayerMascot, Role, Rule } from '../types'
import { ROLES, fmt, isAdmin, matchTitle, playerStats, publishedMatches, roleName, roleOf, rolePatch, signed, squadResult, type LeagueRole } from '../lib/game'
import { MEMBER_COLORS } from '../lib/demo'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { t } from '../i18n'
import { askConfirm } from './Confirm'
import { MascotImg } from './Mascots'
import { Jersey, SquadLogoPicker, breakdown } from './parts'
import type { SheetProps } from './MatchSheets'
import { autoLabel } from './RosterView'
import { Segmented, SelectField, Sheet, SheetSave, SquadLogo, Stepper, TextField } from './ui'

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex min-h-12 items-center justify-between gap-3"><span className="text-body-large">{label}</span>{children}</div>
const Remove = ({ label, onClick }: { label: string; onClick: () => void }) => <button type="button" className="btn btn-outlined btn-danger w-full" onClick={onClick}><Trash2 size={18} />{label}</button>

/* ------------------------------------------------------------------ giocatore */

export function PlayerSheet({ open, id, onClose }: SheetProps) {
  const { db, me } = useApp()
  const { openSheet } = useUi()
  const s = playerStats(db).find((x) => x.player.id === id)
  return (
    <Sheet open={open && !!s} onClose={onClose} title={s?.player.name ?? ''}>
      {s && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            {s.player.mascot
              ? <MascotImg kind={s.player.mascot === 'girl' ? 'bustF' : 'bust'} className="h-24 w-auto shrink-0" />
              : <Jersey player={s.player} size={56} />}
            <div className="min-w-0 flex-1">
              <p className="text-title-medium">{roleName(s.player.role)}{s.player.number !== undefined ? ` · #${s.player.number}` : ''}</p>
              <p className="text-body-medium text-on-surface-variant">{`${t('base {n}', { n: fmt(s.player.base) })} · ${t('{n} crediti', { n: fmt(s.player.price) })}`}</p>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[[t('Media'), s.games ? fmt(s.avg) : '–'], [t('Totale'), fmt(s.total)], [t('Partite'), String(s.games)]].map(([k, v]) => <div key={k} className="card flex flex-col-reverse p-3"><dt className="text-body-small text-on-surface-variant">{k}</dt><dd className="text-headline-small tabular-nums">{v}</dd></div>)}
          </dl>
          {isAdmin(me) && <button type="button" className="btn btn-tonal w-full" onClick={() => openSheet({ kind: 'playerEdit', id })}><Pencil size={18} />{t('Modifica')}</button>}
          <ul className="divide-y divide-outline-variant">
            {[...s.history].reverse().map(({ match, points }) => (
              <li key={match.id} className="flex items-center gap-3 py-3"><span className="min-w-0 flex-1"><span className="block text-title-small">{matchTitle(db, match)}</span><span className="block text-body-small text-on-surface-variant">{breakdown(points)}</span></span><span className="text-title-large tabular-nums">{fmt(points.total)}</span></li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  )
}

export function PlayerEditSheet({ open, id, onClose }: SheetProps) {
  const { db } = useApp()
  const p = db.players.find((x) => x.id === id)
  return <Sheet form open={open} onClose={onClose} title={p ? t('Modifica giocatore') : t('Nuovo giocatore')}>{open && <PlayerForm p={p} onClose={onClose} />}</Sheet>
}

function PlayerForm({ p, onClose }: { p?: Player; onClose: () => void }) {
  const { savePlayer, removePlayer, db } = useApp()
  const [name, setName] = useState(p?.name ?? '')
  const [number, setNumber] = useState(p?.number?.toString() ?? '')
  const [role, setRole] = useState<Role>(p?.role ?? 'S')
  const [mascot, setMascot] = useState<PlayerMascot | ''>(p?.mascot ?? '')
  const [base, setBase] = useState(p?.base ?? 6)
  const [price, setPrice] = useState(p?.price ?? 10)
  const n = parseInt(number, 10)
  const save = (extra: Partial<Player> = {}) => { savePlayer({ id: p?.id, name: name.trim(), number: Number.isNaN(n) ? undefined : n, role, ...(mascot ? { mascot } : {}), base, price, ...(p?.inactive ? { inactive: true } : {}), ...extra }); onClose() }
  const hasPlayed = db.scores.some((s) => s.playerId === p?.id && s.played)
  const mascotOpts: Array<{ id: PlayerMascot | ''; label: string }> = [
    { id: 'boy', label: t('Ragazzo') },
    { id: 'girl', label: t('Ragazza') },
    { id: '', label: t('Solo maglia') },
  ]
  return (
    <div className="space-y-4">
      <SheetSave label={t('Salva il giocatore')} disabled={!name.trim()} onClick={() => save()} />
      <TextField label={t('Nome')} value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid grid-cols-2 gap-3">
        <TextField label={t('Maglia')} inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, '').slice(0, 2))} />
        <SelectField label={t('Ruolo')} value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}</SelectField>
      </div>
      <div>
        <p className="mb-2 text-label-large text-on-surface-variant">{t('Mascotte')}</p>
        <div role="radiogroup" aria-label={t('Mascotte')} className="grid grid-cols-3 gap-2">
          {mascotOpts.map((o) => {
            const on = mascot === o.id
            return (
              <button key={o.id || 'none'} type="button" role="radio" aria-checked={on} onClick={() => setMascot(o.id)}
                className={`option flex-col !gap-1.5 !p-2.5 text-center ${on ? 'option-selected' : ''}`}>
                {o.id ? (
                  <MascotImg kind={o.id === 'girl' ? 'faceF' : 'face'} className="h-11 w-11 object-contain" />
                ) : (
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-md bg-primary-container text-title-medium font-bold text-on-primary-container">{Number.isNaN(n) ? role : n}</span>
                )}
                <span className="text-label-medium">{o.label}</span>
              </button>
            )
          })}
        </div>
      </div>
      <Row label={t('Punti base')}><Stepper label={t('Punti base')} value={base} text={fmt(base)} step={0.5} max={20} onChange={setBase} /></Row>
      <Row label={t('Costo in crediti')}><Stepper label={t('Costo in crediti')} value={price} onChange={setPrice} /></Row>
      <p className="text-body-small text-on-surface-variant">{t('I punti base li prende ogni volta che gioca. In ogni partita si possono ritoccare.')}</p>
      {p && (p.inactive
        ? <button type="button" className="btn btn-tonal w-full" onClick={() => save({ inactive: undefined })}>{t('Rimetti in rosa')}</button>
        : <Remove label={hasPlayed ? t('Metti fuori rosa') : t('Elimina')} onClick={() => void askConfirm({ title: hasPlayed ? t('Mettere fuori rosa {name}?', { name: p.name }) : t('Eliminare {name}?', { name: p.name }), text: hasPlayed ? t('Non si potrà più schierare, ma i suoi punti restano.') : undefined, confirm: hasPlayed ? t('Fuori rosa') : t('Elimina'), danger: true }).then((yes) => { if (yes) { removePlayer(p.id); onClose() } })} />)}
    </div>
  )
}

/* ------------------------------------------------------------------ bonus e malus */

export function RuleEditSheet({ open, id, onClose }: SheetProps) {
  const { db } = useApp()
  const r = db.rules.find((x) => x.id === id)
  return <Sheet form open={open} onClose={onClose} title={r ? t('Modifica regola') : t('Nuovo bonus o malus')}>{open && <RuleForm r={r} onClose={onClose} />}</Sheet>
}

function RuleForm({ r, onClose }: { r?: Rule; onClose: () => void }) {
  const { saveRule, deleteRule } = useApp()
  const [name, setName] = useState(r?.name ?? '')
  const [icon, setIcon] = useState(r?.icon ?? '')
  const [malus, setMalus] = useState((r?.points ?? 1) < 0)
  const [points, setPoints] = useState(Math.abs(r?.points ?? 1))
  const [auto, setAuto] = useState<AutoRule | ''>(r?.auto ?? '')
  const value = malus ? -points : points
  return (
    <div className="space-y-4">
      <SheetSave label={t('Salva la regola')} disabled={!name.trim() || points === 0} onClick={() => { saveRule({ id: r?.id, name: name.trim(), icon: icon.trim() || (malus ? '👎' : '👍'), points: value, ...(auto ? { auto } : {}) }); onClose() }} />
      <Segmented value={malus ? 'malus' : 'bonus'} options={[{ id: 'bonus', label: t('Bonus') }, { id: 'malus', label: t('Malus') }]} onChange={(v) => setMalus(v === 'malus')} />
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <TextField label={t('Nome')} value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label={t('Emoji')} value={icon} onChange={(e) => setIcon(e.target.value)} />
      </div>
      <Row label={t('Punti')}><Stepper label={t('Punti')} value={points} text={signed(value)} step={0.5} max={50} onChange={setPoints} /></Row>
      <SelectField label={t('Quando si assegna')} value={auto} onChange={(e) => setAuto(e.target.value as AutoRule | '')}>
        {(['', 'win', 'cleanWin', 'loss'] as const).map((a) => <option key={a} value={a}>{autoLabel(a || undefined)}</option>)}
      </SelectField>
      <p className="text-body-small text-on-surface-variant">{t('Le partite già chiuse non cambiano: tengono le regole con cui sono state giocate.')}</p>
      {r && <Remove label={t('Elimina')} onClick={() => void askConfirm({ title: t('Eliminare «{name}»?', { name: r.name }), confirm: t('Elimina'), danger: true }).then((yes) => { if (yes) { deleteRule(r.id); onClose() } })} />}
    </div>
  )
}

/* ------------------------------------------------------------------ partecipante */

export function MemberSheet({ open, id, onClose }: SheetProps) {
  const { db } = useApp()
  const { openSheet } = useUi()
  const m = db.members.find((x) => x.id === id)
  const rounds = m ? publishedMatches(db).flatMap((match) => { const r = squadResult(db, m.id, match); return r ? [{ match, r }] : [] }) : []
  const top = Math.max(1, ...rounds.map((x) => x.r.total))
  return (
    <Sheet open={open && !!m} onClose={onClose} title={m?.squad ?? ''}>
      {m && (
        <div className="space-y-4">
          <div className="flex items-center gap-3"><SquadLogo member={m} size={52} /><div><p className="text-title-medium">{m.name}</p><p className="text-body-medium text-on-surface-variant">{t('Punti giornata per giornata')}</p></div></div>
          <ul className="space-y-1">
            {[...rounds].reverse().map(({ match, r }) => (
              <li key={match.id}>
                <button type="button" onClick={() => openSheet({ kind: 'match', id: match.id })} className="w-full rounded-md px-2 py-3 text-left">
                  <span className="flex items-center justify-between gap-3"><span className="min-w-0 truncate text-body-large">{matchTitle(db, match)}</span><span className="text-title-medium tabular-nums">{fmt(r.total)}</span></span>
                  <span aria-hidden className="mt-1 block h-2 overflow-hidden rounded-full bg-surface-container-highest"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(0, (r.total / top) * 100)}%` }} /></span>
                </button>
              </li>
            ))}
          </ul>
          {!rounds.length && (
            <div className="flex items-center gap-3 rounded-md bg-surface-container p-3">
              <MascotImg kind="dig" className="h-16 w-auto shrink-0" />
              <p className="text-body-medium text-on-surface-variant">{t('Non ha ancora giocato nessuna giornata.')}</p>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}

export function MemberEditSheet({ open, id, onClose }: SheetProps) {
  const { db } = useApp()
  const m = db.members.find((x) => x.id === id)
  return <Sheet form open={open} onClose={onClose} title={m ? t('Modifica partecipante') : t('Nuovo partecipante')}>{open && <MemberForm m={m} onClose={onClose} />}</Sheet>
}

function MemberForm({ m, onClose }: { m?: Member; onClose: () => void }) {
  const { db, me, upsertMember, deleteMember } = useApp()
  const [name, setName] = useState(m?.name ?? '')
  const [squad, setSquad] = useState(m?.squad ?? '')
  const [color, setColor] = useState(m?.color ?? MEMBER_COLORS[db.members.length % MEMBER_COLORS.length])
  const [logo, setLogo] = useState<string | undefined>(m?.logo)
  const [role, setRole] = useState<LeagueRole>(roleOf(m))
  const boss = isAdmin(me)
  const lastAdmin = !!m?.admin && db.members.filter((x) => x.admin).length === 1
  const squadFallback = squad.trim() || (name.trim() ? t('Squadra di {name}', { name: name.trim() }) : '?')
  return (
    <div className="space-y-4">
      <SheetSave label={t('Salva il partecipante')} disabled={!name.trim()} onClick={() => { upsertMember({ ...(m ? { id: m.id } : {}), name: name.trim(), squad: squad.trim() || t('Squadra di {name}', { name: name.trim() }), color, logo, ...rolePatch(role) }); onClose() }} />
      <SquadLogoPicker logo={logo} squad={squadFallback} color={color} onChange={setLogo} />
      <TextField label={t('Nome')} value={name} onChange={(e) => setName(e.target.value)} />
      <TextField label={t('Nome della fantasquadra')} value={squad} onChange={(e) => setSquad(e.target.value)} />
      <div role="radiogroup" aria-label={t('Colore')} className="flex flex-wrap gap-2">
        {MEMBER_COLORS.map((c, i) => <button key={c} type="button" role="radio" aria-checked={color === c} aria-label={t('Colore {n}', { n: i + 1 })} onClick={() => setColor(c)} className={`h-10 w-10 rounded-full ${color === c ? 'outline outline-[3px] outline-offset-2 outline-primary' : ''}`} style={{ background: c }} />)}
      </div>
      {m?.email && <p className="text-body-medium text-on-surface-variant">{m.email}</p>}
      {boss && !lastAdmin && (
        <div>
          <p id="league-role" className="mb-2 text-label-large text-on-surface-variant">{t('Ruolo nella lega')}</p>
          <div role="radiogroup" aria-labelledby="league-role" className="space-y-2">
            {([['player', t('Partecipante'), t('Gioca con la sua fantasquadra')], ['manager', t('Gestore lega'), t('Inserisce solo risultati, bonus e malus, anche in Partita live')], ['admin', t('Admin'), t('Fa tutto: chiude le partite, gestisce rosa, regole, calendario e ruoli')]] as const).map(([id, label, hint]) => (
              <button key={id} type="button" role="radio" aria-checked={role === id} onClick={() => setRole(id)} className={`option ${role === id ? 'option-selected' : ''}`}>
                <span className="min-w-0 flex-1"><span className="block text-title-small">{label}</span><span className="block text-body-small">{hint}</span></span>
                {role === id && <Check size={20} aria-hidden className="shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      )}
      {m && boss && m.id !== me?.id && !lastAdmin && <Remove label={t('Togli dalla lega')} onClick={() => void askConfirm({ title: t('Togliere {name} dalla lega?', { name: m.name }), text: t('Esce dalla classifica e perde l’accesso ai dati.'), confirm: t('Togli'), danger: true }).then((yes) => { if (yes) { deleteMember(m.id); onClose() } })} />}
    </div>
  )
}
