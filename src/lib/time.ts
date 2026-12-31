import { t } from '../i18n'

const MIN = 60_000
const units = (ms: number): { d: number; h: number; m: number } => ({ d: Math.floor(ms / (1440 * MIN)), h: Math.floor((ms % (1440 * MIN)) / (60 * MIN)), m: Math.floor((ms % (60 * MIN)) / MIN) })

/** «2 g 4 h», «3 h 20 min», «5 min». */
export function countdown(ms: number): string {
  const { d, h, m } = units(Math.max(0, ms))
  if (d > 0) return t('{d} g {h} h', { d, h })
  if (h > 0) return t('{h} h {m} min', { h, m })
  return t('{m} min', { m: Math.max(1, m) })
}

export function timeAgo(at: number, now = Date.now()): string {
  const { d, h, m } = units(Math.max(0, now - at))
  if (d > 0) return d === 1 ? t('ieri') : t('{n} giorni fa', { n: d })
  if (h > 0) return t('{n} h fa', { n: h })
  return m > 0 ? t('{n} min fa', { n: m }) : t('adesso')
}

/** Valore per `<input type="datetime-local">`, nell'ora del dispositivo. */
export function toLocalInput(at: number): string {
  const d = new Date(at)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
export const fromLocalInput = (v: string): number | null => { const n = new Date(v).getTime(); return Number.isNaN(n) ? null : n }
