import { beforeEach, describe, expect, it } from 'vitest'
import worker, { type Env } from './index'
import { renderInvite } from './invite'

const FILE = 'FILEID12345', APP = 'https://utente.github.io/fantavvolo-app/'
const PEOPLE: Record<string, string> = { 'tok-ada': 'ada@example.com', 'tok-bea': 'bea@example.com' }
interface Mail { to: string[]; from: string; reply_to: string; subject: string; html: string; text: string; attachments?: Array<{ content: string; content_id: string }> }
let mails: Mail[], kv: Map<string, string>, broken: boolean

const env = (extra: Partial<Env> = { RESEND_API_KEY: 'k', MAIL_FROM: 'Fantavvolo <inviti@example.com>' }) => ({
  SUBS: { get: async (k: string) => kv.get(k) ?? null, put: async (k: string, v: string) => void kv.set(k, v), delete: async () => undefined, list: async () => ({ keys: [] }) },
  VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'y', ALLOWED_ORIGINS: 'https://utente.github.io', ...extra,
}) as Env

beforeEach(() => {
  mails = []; kv = new Map(); broken = false
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input)), ok = (o: unknown) => new Response(JSON.stringify(o))
    if (u.hostname === 'api.resend.com') { if (broken) return new Response('{}', { status: 500 }); mails.push(JSON.parse(String(init?.body))); return ok({ id: '1' }) }
    const who = PEOPLE[new Headers(init?.headers).get('Authorization')?.slice(7) ?? '']
    if (!who) return new Response('{}', { status: 401 })
    if (u.pathname.endsWith('/about')) return ok({ user: { emailAddress: who } })
    if (u.pathname.endsWith('/permissions')) return ok({ permissions: [{ emailAddress: 'ada@example.com', role: 'owner' }, { emailAddress: 'Bea@example.com', role: 'writer' }] })
    return ok({ id: FILE })
  }) as typeof fetch
})

const call = async (body: Record<string, unknown> = {}, token = 'tok-ada', e = env()) => {
  const r = await worker.fetch(new Request('https://w.example/invite/email', { method: 'POST', headers: { Origin: 'https://utente.github.io', Authorization: `Bearer ${token}` }, body: JSON.stringify({ fileId: FILE, to: ['bea@example.com'], league: 'Lega', team: 'Avvolo', from: 'Ada', app: APP, lang: 'it', ...body }) }), e)
  return { status: r.status, json: (await r.json()) as { sent?: string[]; failed?: string[] } }
}

describe('email d’invito', () => {
  it('chi possiede la lega invita chi ha il file condiviso, con link, istruzioni e logo', async () => {
    expect((await call({ logo: 'data:image/png;base64,AAAA' })).json).toEqual({ sent: ['bea@example.com'], failed: [] })
    const [m] = mails
    expect(m).toMatchObject({ to: ['bea@example.com'], reply_to: 'ada@example.com', from: 'Fantavvolo <inviti@example.com>', subject: 'Ada ti invita nella lega «Lega»', attachments: [{ content: 'AAAA', content_id: 'league-logo' }] })
    for (const s of [m.html, m.text]) { expect(s).toContain(`${APP}#join=${FILE}`); expect(s).toContain('bea@example.com') }
    expect(m.html).toContain('cid:league-logo')
  })
  it('senza logo, o con un logo non valido, usa l’icona dell’app', async () => {
    await call({ logo: 'data:image/svg+xml;base64,AAAA' })
    expect(mails[0].attachments).toBeUndefined(); expect(mails[0].html).toContain(`${APP}icons/icon-192.png`)
  })
  it('non scrive a chi non ha il file condiviso, né per conto di chi non possiede la lega', async () => {
    expect((await call({ to: ['eve@example.com'] })).json).toEqual({ sent: [], failed: ['eve@example.com'] })
    expect((await call({}, 'tok-bea')).status).toBe(403)
    expect((await call({}, 'tok-nessuno')).status).toBe(401)
    expect(mails).toEqual([])
  })
  it('il link porta solo a un’origine autorizzata', async () => {
    for (const app of ['https://altro.example/', 'javascript:alert(1)', undefined, 'https://utente.github.io.altro.example/']) expect((await call({ app })).status).toBe(400)
  })
  it('al massimo 3 email al giorno allo stesso indirizzo', async () => {
    for (let i = 0; i < 3; i++) expect((await call()).json.sent).toHaveLength(1)
    expect((await call()).json.failed).toEqual(['bea@example.com']); expect(mails).toHaveLength(3)
  })
  it('se Resend non risponde l’indirizzo risulta non raggiunto e non consuma il limite', async () => {
    broken = true
    expect((await call()).json).toEqual({ sent: [], failed: ['bea@example.com'] }); expect(kv.size).toBe(0)
  })
  it('se non è configurato lo dice, anche in /health', async () => {
    expect((await call({}, 'tok-ada', env({}))).status).toBe(503)
    const mail = async (e: Env) => ((await (await worker.fetch(new Request('https://w.example/health'), e)).json()) as { mail: boolean }).mail
    expect([await mail(env()), await mail(env({}))]).toEqual([true, false])
  })
  it('i testi liberi non possono inserire HTML, righe o indirizzi web', async () => {
    await call({ league: '<b>x</b>\r\nBcc: https://truffa.example', from: '"><img>' })
    expect(mails[0].subject).not.toMatch(/[\r\n]|https?:/); expect(mails[0].html).not.toMatch(/<b>x|"><img>/)
  })
  it('esiste anche in inglese', () => {
    expect(renderInvite({ lang: 'en', league: 'L', team: '', from: 'Ada', to: 'b@example.com', link: 'l', app: APP, logo: false }).html).toContain('Join the league')
  })
})
