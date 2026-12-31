import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearInvite, consumeInviteFromUrl, inviteLink, inviteMessage, pendingInvite, whatsappLink } from './invite'

const store = new Map<string, string>()
let hash = ''
const replaced: string[] = []
beforeEach(() => {
  store.clear(); replaced.length = 0; hash = ''
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  vi.stubGlobal('window', { location: { origin: 'https://utente.github.io', pathname: '/fantavvolo-app/', search: '', get hash() { return hash } } })
  vi.stubGlobal('history', { replaceState: (_: unknown, __: string, url: string) => { replaced.push(url); hash = '' } })
})

describe('link d\'invito', () => {
  it('si ricorda l\'ID del file e si ripulisce l\'indirizzo', () => {
    hash = '#join=1WkGOPnfJ38bOLB5UmZED'
    expect(consumeInviteFromUrl()).toBe(true)
    expect(pendingInvite()).toBe('1WkGOPnfJ38bOLB5UmZED')
    expect(replaced).toEqual(['/fantavvolo-app/'])
    clearInvite()
    expect(pendingInvite()).toBeNull()
  })
  it('ignora gli indirizzi senza invito e gli ID non validi', () => {
    hash = '#altro'
    expect(consumeInviteFromUrl()).toBe(false)
    hash = '#join=x'
    expect(consumeInviteFromUrl()).toBe(true)
    expect(pendingInvite()).toBeNull()
  })
  it('il link contiene l\'ID del file', () => {
    vi.stubGlobal('import.meta', {})
    expect(inviteLink('ABCDEFGHIJK')).toMatch(/^https:\/\/utente\.github\.io\/.*#join=ABCDEFGHIJK$/)
  })
  it('il messaggio per WhatsApp ha lega, link e istruzioni, e arriva intero nell\'indirizzo', () => {
    const text = inviteMessage('Amici & *Co*', 'ABCDEFGHIJK')
    expect(text).toContain('*Amici & Co*'); expect(text).toContain(inviteLink('ABCDEFGHIJK')); expect(text).toMatch(/1\. .*\n2\. .*\n3\. /)
    const url = new URL(whatsappLink(text))
    expect(url.host).toBe('wa.me'); expect(url.searchParams.get('text')).toBe(text); expect(url.hash).toBe('')
  })
})
