import { describe, expect, it } from 'vitest'
import worker, { runScheduled, type Env } from './index'

function makeEnv(fetchGoogle?: (url: string) => Response): { env: Env; kv: Map<string, string> } {
  const kv = new Map<string, string>()
  const env = {
    SUBS: {
      get: async (k: string) => kv.get(k) ?? null,
      put: async (k: string, v: string) => void kv.set(k, v),
      delete: async (k: string) => void kv.delete(k),
      list: async ({ prefix }: { prefix: string }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }),
    },
    VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'y', ALLOWED_ORIGINS: 'https://utente.github.io',
  } as unknown as Env
  if (fetchGoogle) globalThis.fetch = (async (u: RequestInfo | URL) => fetchGoogle(String(u))) as typeof fetch
  return { env, kv }
}

describe('promemoria programmati', () => {
  it('il cron invia solo quelli scaduti e conserva i futuri', async () => {
    const { env, kv } = makeEnv()
    kv.set('r:FILEID12345:a@b.it', JSON.stringify([{ at: 1000, title: 't', body: 'b' }, { at: 9e15, title: 'dopo', body: '' }]))
    await runScheduled(env, 5000)
    expect(JSON.parse(kv.get('r:FILEID12345:a@b.it')!)).toEqual([{ at: 9e15, title: 'dopo', body: '' }])
    await runScheduled(env, 9e15 + 1)
    expect(kv.has('r:FILEID12345:a@b.it')).toBe(false)
  })

  it('/schedule richiede un token Google valido con accesso al file e salva al massimo 20 voci future', async () => {
    const { env, kv } = makeEnv((u) => u.includes('/about') ? new Response(JSON.stringify({ user: { emailAddress: 'Anna@Example.com' } })) : new Response('{"id":"x"}'))
    const now = Date.now()
    const items = Array.from({ length: 25 }, (_, i) => ({ at: now + (i + 1) * 3600_000, title: `p${i}`, body: '' }))
    const req = new Request('https://w.example/schedule', { method: 'POST', headers: { Origin: 'https://utente.github.io', Authorization: 'Bearer tok', 'Content-Type': 'application/json' }, body: JSON.stringify({ fileId: 'FILEID12345', items }) })
    const res = await worker.fetch(req, env)
    expect(res.status).toBe(200)
    expect(JSON.parse(kv.get('r:FILEID12345:anna@example.com')!)).toHaveLength(20)
    const none = new Request('https://w.example/schedule', { method: 'POST', headers: { Origin: 'https://utente.github.io', 'Content-Type': 'application/json' }, body: JSON.stringify({ fileId: 'FILEID12345', items }) })
    expect((await worker.fetch(none, env)).status).toBe(401)
  })
})

describe('/notify: esito dell\'invio', () => {
  async function setup(endpoints: Record<string, number>) {
    const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
    const vapidPub = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey))
    const jwk = await crypto.subtle.exportKey('jwk', privateKey)
    const b64u = (b: Uint8Array) => Buffer.from(b).toString('base64url')
    const sub = async (endpoint: string) => {
      const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
      return { endpoint, keys: { p256dh: b64u(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey))), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) }, added: 1 }
    }
    const { env, kv } = makeEnv((u) => {
      if (u.includes('/about')) return new Response(JSON.stringify({ user: { emailAddress: 'a@example.com' } }))
      if (u.startsWith('https://push.test/')) return new Response(null, { status: endpoints[u.replace('https://push.test/', '')] })
      return new Response('{"id":"x"}')
    })
    ;(env as unknown as Record<string, string>).VAPID_PUBLIC_KEY = b64u(vapidPub)
    ;(env as unknown as Record<string, string>).VAPID_PRIVATE_KEY = jwk.d!
    kv.set('s:FILEID12345:b@example.com', JSON.stringify(await Promise.all(Object.keys(endpoints).map((k) => sub('https://push.test/' + k)))))
    const call = async () => (await worker.fetch(new Request('https://w.example/notify', { method: 'POST', headers: { Origin: 'https://utente.github.io', Authorization: 'Bearer tok', 'Content-Type': 'application/json' }, body: JSON.stringify({ fileId: 'FILEID12345', recipients: ['b@example.com'], title: 'Ciao' }) }), env)).json() as Promise<Record<string, unknown>>
    return { call, kv }
  }

  it('sent: 1 quando il servizio di push accetta; nessun campo codes', async () => {
    const { call } = await setup({ ok: 201 })
    expect(await call()).toEqual({ ok: true, sent: 1, failed: 0, removed: 0 })
  })

  it('failed con i codici dei rifiuti (non 2xx e non «gone»); gone conta come removed', async () => {
    const { call, kv } = await setup({ rifiuta: 403, errore: 500, scaduta: 410 })
    expect(await call()).toEqual({ ok: true, sent: 0, failed: 2, removed: 1, codes: [403, 500] })
    expect(JSON.parse(kv.get('s:FILEID12345:b@example.com')!)).toHaveLength(2) // la scaduta è stata tolta
  })

  it('sent: 0 senza dispositivi iscritti', async () => {
    const { call, kv } = await setup({ ok: 201 })
    kv.delete('s:FILEID12345:b@example.com')
    expect(await call()).toEqual({ ok: true, sent: 0, failed: 0, removed: 0 })
  })
})
