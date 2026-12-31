import { HttpError, authenticate, validEmail, validFileId, type Env } from './index'
import { permissionsOf, readBigJson } from './bridge'

/**
 * Email d'invito con la grafica dell'app, spedita con Resend (facoltativa: senza RESEND_API_KEY e MAIL_FROM l'app usa l'avviso di Google Drive).
 * Può chiederla solo chi possiede il file della lega, e solo per gli indirizzi con cui il file è già condiviso. Nulla del contenuto viene salvato:
 * resta soltanto, per due giorni, quante email ha ricevuto ogni indirizzo (contro gli abusi).
 */
export type MailLang = 'it' | 'en'
export interface InviteMail { lang: MailLang; league: string; team: string; from: string; to: string; link: string; app: string; logo: boolean }

const MAX_TO = 20
const MAX_PER_DAY = 50
const MAX_SAME_PER_DAY = 3
const MAX_LOGO = 300_000

export const mailEnabled = (env: Env): boolean => !!(env.RESEND_API_KEY && env.MAIL_FROM)

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/** Testo libero scritto da chi invita: una riga, corto e senza indirizzi web (l'email parte dal dominio dell'app). */
const line = (v: unknown, max: number): string =>
  typeof v === 'string' ? Array.from(v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/https?:\/\/|www\./gi, '').trim()).slice(0, max).join('') : ''

const TEXT = {
  it: {
    subject: (m: InviteMail) => `${m.from} ti invita nella lega «${m.league}»`,
    hello: (m: InviteMail) => `${m.from} ti invita a giocare`,
    intro: (m: InviteMail) => (m.team ? `Schiera i giocatori di ${m.team}, fai punti con le loro partite e scala la classifica.` : 'Schiera i giocatori della squadra, fai punti con le loro partite e scala la classifica.'),
    button: 'Entra nella lega',
    how: 'Come si entra',
    steps: (m: InviteMail) => [
      ['Apri Fantavvolo', 'Tocca «Entra nella lega» qui sopra, dal telefono o dal computer.'],
      ['Accedi con Google', `Usa questo account: ${m.to}. Con un altro la lega non si trova.`],
      ['Schiera la formazione', 'Scegli giocatori, capitano e riserva prima della partita.'],
    ],
    tip: 'Per averla come un’app, aggiungi Fantavvolo alla schermata Home: la guida iniziale ti mostra come.',
    link: 'Se il pulsante non funziona copia questo indirizzo nel browser:',
    foot: (m: InviteMail) => `Ricevi questa email perché ${m.from} ha invitato ${m.to}. Se non te l’aspettavi puoi ignorarla.`,
  },
  en: {
    subject: (m: InviteMail) => `${m.from} invites you to the league “${m.league}”`,
    hello: (m: InviteMail) => `${m.from} invites you to play`,
    intro: (m: InviteMail) => (m.team ? `Pick players from ${m.team}, score with their matches and climb the table.` : 'Pick the team’s players, score with their matches and climb the table.'),
    button: 'Join the league',
    how: 'How to join',
    steps: (m: InviteMail) => [
      ['Open Fantavvolo', 'Tap “Join the league” above, on your phone or computer.'],
      ['Sign in with Google', `Use this account: ${m.to}. The league won’t show up with another one.`],
      ['Pick your lineup', 'Choose players, captain and reserve before the match.'],
    ],
    tip: 'To use it like an app, add Fantavvolo to your Home Screen: the getting started guide shows you how.',
    link: 'If the button doesn’t work, copy this address into your browser:',
    foot: (m: InviteMail) => `You’re getting this email because ${m.from} invited ${m.to}. If you weren’t expecting it, you can ignore it.`,
  },
}

/**
 * Le email non leggono le variabili CSS: i colori sono quelli del tema chiaro in src/theme/colors.css, scritti qui.
 * Tabelle e stili in linea perché è ciò che tutti i programmi di posta capiscono.
 */
const C = { page: '#ededf4', card: '#ffffff', primary: '#004d99', hero: '#1565c0', onHero: '#ffffff', heroSoft: '#dae5ff', text: '#191c20', soft: '#44474e', line: '#c4c6cf', badge: '#ffdf9d', onBadge: '#5b4300' }
const FONT = "font-family:'Google Sans',Roboto,'Segoe UI',Helvetica,Arial,sans-serif"

export function renderInvite(m: InviteMail): { subject: string; html: string; text: string } {
  const T = TEXT[m.lang]
  const steps = T.steps(m)
  const logo = m.logo ? 'cid:league-logo' : `${m.app}icons/icon-192.png`
  const html = `<!doctype html>
<html lang="${m.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(T.subject(m))}</title></head>
<body style="margin:0;padding:0;background:${C.page}">
<div style="display:none;max-height:0;overflow:hidden">${esc(T.intro(m))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.card}" style="max-width:520px;border-radius:28px;overflow:hidden;${FONT};color:${C.text}">
<tr><td bgcolor="${C.hero}" style="padding:28px 28px 0;border-radius:28px 28px 0 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td valign="top" style="padding-bottom:28px">
<img src="${logo}" width="72" height="72" alt="" style="display:block;width:72px;height:72px;border-radius:${m.logo ? '39px' : '18px'};border:3px solid ${C.onHero};background:${C.onHero}">
<p style="margin:18px 0 4px;font-size:15px;line-height:22px;color:${C.heroSoft}">${esc(T.hello(m))}</p>
<h1 style="margin:0;font-size:28px;line-height:34px;font-weight:700;color:${C.onHero};word-break:break-word">${esc(m.league)}</h1>
</td>
<td width="120" valign="bottom" align="right"><img src="${m.app}email/mascot.png" width="112" alt="" style="display:block;width:112px;height:auto"></td>
</tr></table>
</td></tr>
<tr><td style="padding:24px 28px 0">
<p style="margin:0 0 20px;font-size:16px;line-height:24px">${esc(T.intro(m))}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="${C.primary}" style="border-radius:28px">
<a href="${esc(m.link)}" style="display:block;padding:16px 24px;font-size:16px;line-height:24px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:28px">${esc(T.button)}</a>
</td></tr></table>
<h2 style="margin:28px 0 12px;font-size:18px;line-height:24px;font-weight:600">${esc(T.how)}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${steps.map(([a, b], i) => `<tr><td width="48" valign="top" style="padding-bottom:16px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="32" height="32" align="center" bgcolor="${C.badge}" style="border-radius:16px;font-size:15px;font-weight:700;color:${C.onBadge}">${i + 1}</td></tr></table></td>
<td valign="top" style="padding-bottom:16px"><p style="margin:0;font-size:16px;line-height:24px;font-weight:600">${esc(a)}</p><p style="margin:0;font-size:14px;line-height:20px;color:${C.soft};word-break:break-word">${esc(b)}</p></td></tr>`).join('\n')}
</table>
<p style="margin:4px 0 24px;font-size:14px;line-height:20px;color:${C.soft}">${esc(T.tip)}</p>
</td></tr>
<tr><td style="padding:16px 28px 24px;border-top:1px solid ${C.line}">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;color:${C.soft}">${esc(T.link)}<br><a href="${esc(m.link)}" style="color:${C.primary};word-break:break-all">${esc(m.link)}</a></p>
<p style="margin:0;font-size:12px;line-height:18px;color:${C.soft}">${esc(T.foot(m))}</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`
  const text = [`${T.hello(m)}: ${m.league}`, T.intro(m), `${T.button}: ${m.link}`, `${T.how}\n${steps.map(([a, b], i) => `${i + 1}. ${a}. ${b}`).join('\n')}`, T.tip, T.foot(m)].join('\n\n')
  return { subject: T.subject(m), html, text }
}

/** L'indirizzo dell'app indicato dal client: vale solo se è su un'origine autorizzata. */
function appBase(env: Env, v: unknown): string {
  try {
    const u = new URL(String(v))
    if (env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).includes(u.origin) && u.pathname.endsWith('/')) return u.origin + u.pathname
  } catch { /* non è un indirizzo */ }
  throw new HttpError(400, 'Indirizzo dell’app non valido')
}

/** POST /invite/email {fileId, to[], league, team, from, app, lang, logo?} → {sent[], failed[]} */
export async function inviteEmail(env: Env, req: Request): Promise<unknown> {
  if (!mailEnabled(env)) throw new HttpError(503, 'L’invio delle email non è configurato sul server')
  const body = await readBigJson(req)
  if (!validFileId(body.fileId)) throw new HttpError(400, 'File non valido')
  const to = Array.isArray(body.to) ? [...new Set(body.to.filter(validEmail).map((e) => e.toLowerCase()))] : []
  if (!to.length || to.length > MAX_TO) throw new HttpError(400, 'Destinatari non validi')
  const app = appBase(env, body.app)
  const png = typeof body.logo === 'string' && body.logo.length <= MAX_LOGO ? /^data:image\/png;base64,([A-Za-z0-9+/]+=*)$/.exec(body.logo)?.[1] : undefined

  const sender = await authenticate(env, req, body.fileId, true)
  const token = req.headers.get('Authorization')!.slice('Bearer '.length)
  const perms = await permissionsOf(env, token, body.fileId)
  const has = (email: string, role?: string) => perms.some((p) => p.emailAddress?.toLowerCase() === email && (!role || p.role === role))
  if (!has(sender, 'owner')) throw new HttpError(403, 'Solo chi ha creato la lega può invitare')

  const quotaKey = `mail:${sender}:${new Date().toISOString().slice(0, 10)}`
  let used: Record<string, number> = {}
  try { used = JSON.parse((await env.SUBS.get(quotaKey)) ?? '{}') as Record<string, number> } catch { /* si riparte da zero */ }
  let total = Object.values(used).reduce((a, b) => a + b, 0)

  const league = line(body.league, 60) || 'Fantavvolo'
  const common = { lang: (body.lang === 'en' ? 'en' : 'it') as MailLang, league, team: line(body.team, 60), from: line(body.from, 40) || league, app, link: `${app}#join=${body.fileId}`, logo: !!png }
  const sent: string[] = [], failed: string[] = []
  for (const email of to) {
    if (!has(email) || total >= MAX_PER_DAY || (used[email] ?? 0) >= MAX_SAME_PER_DAY) { failed.push(email); continue }
    const mail = renderInvite({ ...common, to: email })
    const r = await fetch(env.RESEND_API || 'https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'User-Agent': 'fantavvolo' }, // Resend rifiuta le richieste senza User-Agent
      body: JSON.stringify({
        from: env.MAIL_FROM, to: [email], reply_to: sender, ...mail,
        ...(png ? { attachments: [{ filename: 'logo.png', content: png, content_type: 'image/png', content_id: 'league-logo' }] } : {}),
      }),
    }).catch(() => null)
    if (r?.ok) { sent.push(email); used[email] = (used[email] ?? 0) + 1; total++ } else failed.push(email)
  }
  // il conteggio non deve far sembrare fallite email già partite
  if (sent.length) await env.SUBS.put(quotaKey, JSON.stringify(used), { expirationTtl: 2 * 24 * 3600 }).catch(() => undefined)
  return { sent, failed }
}
