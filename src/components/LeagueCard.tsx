import { Check, Crown, ExternalLink, FolderOpen, Mail, Pencil, Plus, Share2, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import * as drive from '../services/googleDriveService'
import { t } from '../i18n'
import { tb } from '../i18n/rich'
import { useApp } from '../store/AppContext'
import { useUi } from '../store/UiContext'
import { inviteLink, inviteMessage, whatsappLink } from '../services/invite'
import { isAdmin } from '../lib/game'
import { bridgeAvailable } from '../services/bridge'
import { askConfirm } from './Confirm'
import { MascotPair } from './Mascots'
import { WhatsappFilled } from './BrandIcons'
import { Avatar, Chip, TextField } from './ui'

const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())

export function CommitInput({ value, onCommit, ...rest }: { value: string; onCommit: (v: string) => void; label: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(value)
  useEffect(() => setV(value), [value])
  return <TextField {...rest} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onCommit(v)} />
}

const Box = ({ children }: { children: React.ReactNode }) => <div className="form-group p-3">{children}</div>

/** Lega e partecipanti in un'unica scheda (come in Money Duo): nomi, partecipanti, invito via email e link, posizione del database. */
export function LeagueCard() {
  const app = useApp()
  const { db, mode, fileId, user, me, status } = app
  const { openSheet } = useUi()
  const admin = isAdmin(me)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  /** invitati che non trovano ancora la lega: l'invito è partito, il server no */
  const [waiting, setWaiting] = useState<string[]>([])
  const [bridge, setBridge] = useState(false)
  useEffect(() => { void bridgeAvailable().then(setBridge) }, [])
  const [perms, setPerms] = useState<drive.DrivePermission[]>([])
  const inDrive = mode === 'drive' && !!fileId
  /** aperta dal ponte del Worker: non c'è accesso diretto al file, quindi niente inviti da qui */
  const viaBridge = inDrive && !!fileId && drive.isBridged(fileId)

  useEffect(() => {
    if (!inDrive || !fileId || viaBridge || status !== 'idle') return
    drive.listPermissions(fileId).then(setPerms).catch(() => setPerms([]))
  }, [inDrive, fileId, status, app.lastSyncAt])

  const owner = perms.find((p) => p.role === 'owner')?.emailAddress?.toLowerCase() ?? ''
  // se il proprietario non è noto (permessi non leggibili) non si blocca nulla
  const canInvite = !inDrive || (!viaBridge && (!owner || user?.email.toLowerCase() === owner))

  /** una o più email, separate da virgola, spazio o a capo */
  const emails = [...new Set(email.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))]
  const open = async (sent: string[]) => {
    if (await app.openToInvited()) { setWaiting([]); setInfo(t('Invito inviato a {email}. Accede all’app con quell’account Google e trova già la lega.', { email: sent.join(', ') })) }
    else setWaiting(sent)
  }
  const retry = async () => { setBusy(true); try { await open(waiting) } finally { setBusy(false) } }
  const invite = async () => {
    setBusy(true); setErr(''); setInfo('')
    const sent: string[] = []
    try {
      for (const mail of emails) { await app.shareWith(mail, emails.length === 1 ? name : undefined); sent.push(mail) }
      setEmail(''); setName('')
      if (fileId) setPerms(await drive.listPermissions(fileId))
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('Operazione non riuscita'))
      setEmail(emails.filter((x) => !sent.includes(x)).join(', ')) // restano solo quelle da rimandare
    } finally {
      if (sent.length) await open([...new Set([...waiting, ...sent])])
      setBusy(false)
    }
  }
  const nominate = async (id: string, who: string) => {
    if (await askConfirm({ title: t('Nominare admin {name}?', { name: who }), text: t('Potrà inserire risultati, bonus e malus, usare la Partita live, chiudere le partite e gestire rosa e regole. Puoi toglierlo quando vuoi dalla matita.'), confirm: t('Nomina admin') })) app.upsertMember({ id, admin: true })
  }
  const shareLink = async () => {
    if (!fileId) return
    const text = t('Gioca con noi al Fantavvolo «{name}»: apri il link e accedi con l’account Google a cui è arrivato l’invito.', { name: db.leagueName })
    try {
      if (navigator.share) await navigator.share({ title: 'Fantavvolo', text, url: inviteLink(fileId) })
      else { await navigator.clipboard.writeText(`${text} ${inviteLink(fileId)}`); app.notify(t('Link copiato')) }
    } catch { /* condivisione annullata */ }
  }

  return (
    <div className="space-y-3">
      {admin ? (
        <div className="space-y-3">
          <CommitInput label={t('Nome della lega')} value={db.leagueName} onCommit={(v) => app.updateSettings({ leagueName: v.trim() || db.leagueName })} />
          <CommitInput label={t('Squadra di pallavolo')} value={db.settings.teamName} onCommit={(v) => app.updateSettings({ teamName: v.trim() || db.settings.teamName })} />
        </div>
      ) : <p className="text-title-medium">{db.leagueName} · {db.settings.teamName}</p>}

      <div>
        <p className="section-label !mt-0">{t('Partecipanti')}</p>
        {db.members.length <= 1 && (
          <div className="mb-3 flex items-center gap-3 rounded-md bg-secondary-container p-3 text-on-secondary-container">
            <MascotPair className="h-12" />
            <p className="min-w-0 flex-1 text-body-small">
              {db.members.length === 0
                ? t('La lega è ancora vuota: aggiungi i primi partecipanti.')
                : t('Sei ancora l’unico nella lega: invita gli altri per iniziare la sfida!')}
            </p>
          </div>
        )}
        <ul className="divide-y divide-outline-variant">
          {db.members.map((m) => {
            const mine = me?.id === m.id
            return (
              <li key={m.id} className="flex items-center gap-3 py-2.5">
                <Avatar member={m} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{m.name}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-body-small text-on-surface-variant">
                    <span className="truncate">{m.squad}</span>
                    {m.admin && <span className="flex items-center gap-0.5 font-medium text-tertiary"><Crown size={12} />{t('Admin')}</span>}
                    {mine && <span className="font-medium text-primary">{t('Tu')}</span>}
                  </p>
                  {admin && !mine && !m.admin && <Chip className="mt-1" icon={<Crown size={18} />} onClick={() => void nominate(m.id, m.name)}>{t('Nomina admin')}</Chip>}
                </div>
                {!mine && !m.email && (!inDrive || !me) && <Chip onClick={() => app.setMeId(m.id)}>{t('Sono io')}</Chip>}
                {(admin || mine) && <button className="icon-btn" onClick={() => openSheet({ kind: 'memberEdit', id: m.id })} aria-label={t('Modifica {name}', { name: m.name })}><Pencil size={18} /></button>}
              </li>
            )
          })}
        </ul>
        {!me && <p className="mt-1 text-body-small text-on-surface-variant">{t('Scegli «Sono io» per giocare con la tua fantasquadra.')}</p>}
        {inDrive && user && !db.members.some((m) => m.email?.toLowerCase() === user.email.toLowerCase()) && (
          <button className="btn btn-filled mt-2 w-full" onClick={() => { const id = app.upsertMember({ name: user.name.split(' ')[0] || t('Io'), email: user.email }); app.setMeId(id) }}>
            <UserPlus size={16} /> {t('Aggiungi me')}
          </button>
        )}
      </div>

      {!inDrive ? (
        <Box>
          <button className="btn btn-tonal w-full" onClick={() => openSheet({ kind: 'memberEdit' })}><Plus size={16} /> {t('Aggiungi partecipante')}</button>
          <p className="mt-2 text-body-small text-on-surface-variant">{t('Per invitare qualcuno via email collega prima la lega a Google Drive (Sincronizzazione e account).')}</p>
        </Box>
      ) : viaBridge ? (
        <p className="notice text-body-small">{t('Sei entrato dall’invito: gli altri li invita chi ha creato la lega.')}</p>
      ) : canInvite ? (
        <Box>
          <p className="mb-2 flex items-center gap-2 text-title-small"><Mail size={16} className="text-primary" />{t('Invita a giocare')}</p>
          <div className="space-y-2">
            <TextField inputMode="email" autoCorrect="off" autoCapitalize="none" label={t('Email Google (anche più di una)')} value={email} onChange={(e) => setEmail(e.target.value)} />
            {emails.length < 2 && <TextField label={t('Nome (facoltativo)')} value={name} onChange={(e) => setName(e.target.value)} />}
            <button className="btn btn-filled w-full" disabled={busy || emails.length === 0 || !emails.every(validEmail)} onClick={() => void invite()}>{t('Invia invito')}</button>
            {waiting.length > 0 && (
              <div className="notice space-y-2">
                <p>{t('Invito inviato a {email}, ma la lega non è ancora pronta per chi accede: il server non risponde.', { email: waiting.join(', ') })}</p>
                <button className="btn btn-tonal w-full" disabled={busy} onClick={() => void retry()}>{t('Riprova')}</button>
              </div>
            )}
            {fileId && <a className="btn btn-tonal w-full" href={whatsappLink(inviteMessage(db.leagueName, fileId))} target="_blank" rel="noreferrer"><WhatsappFilled size={18} />{t('Invita tramite WhatsApp')}</a>}
            <button className="btn btn-text w-full" onClick={() => void shareLink()}><Share2 size={18} />{t('Condividi il link d’invito')}</button>
          </div>
          {bridge && !app.persistent && <p className="mt-2 notice text-body-small">{t('Per far entrare gli invitati senza il selettore di Google attiva l’accesso persistente (Sincronizzazione e account).')}</p>}
          <p className="mt-2 text-body-small text-on-surface-variant">{tb('Chi inviti accede con quell’account Google e trova già la lega. Prima invia l’invito alla sua email, poi mandagli link e istruzioni su WhatsApp, anche nel gruppo della squadra: entra solo chi hai invitato qui. Se l’app Google è in modalità <b>Testing</b>, aggiungi le email anche tra gli <b>utenti di prova</b> in Google Cloud Console.')}</p>
        </Box>
      ) : (
        <p className="notice text-body-small">{t('Solo chi ha creato la lega ({owner}) può invitare.', { owner })}</p>
      )}
      {err && <p className="notice-error">{err}</p>}
      {info && <p className="notice-success flex items-center gap-2"><Check size={16} className="shrink-0" />{info}</p>}

      {inDrive && fileId && !viaBridge && (
        <div className="flex items-center gap-3 border-t border-outline-variant pt-3 text-body-medium">
          <FolderOpen size={18} className="shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t('Posizione del database')}</p>
            <p className="truncate text-body-small text-on-surface-variant">{drive.DB_FILE_NAME}</p>
          </div>
          <a className="inline-flex items-center gap-1 text-label-medium text-primary" href={`https://drive.google.com/file/d/${fileId}/view`} target="_blank" rel="noreferrer"><ExternalLink size={12} /> {t('Apri su Drive')}</a>
        </div>
      )}
    </div>
  )
}
