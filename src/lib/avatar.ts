/** L'iniziale maiuscola del nome, «?» se manca. */
export const initialOf = (name?: string): string => (Array.from(name?.trim() ?? '')[0] ?? '?').toUpperCase()

/** Vero se sul colore (#rrggbb) il bianco non arriva a un contrasto di 3:1: lì il testo va scuro. */
export function isLightColor(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) < 3
}

/** Il logo salvato (WebP) in PNG, che tutti i programmi di posta mostrano. undefined se manca o non si legge. */
export async function logoAsPng(logo?: string): Promise<string | undefined> {
  if (!logo) return undefined
  try {
    const img = new Image()
    img.src = logo
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth; canvas.height = img.naturalHeight
    canvas.getContext('2d')!.drawImage(img, 0, 0)
    return canvas.toDataURL('image/png')
  } catch { return undefined }
}

/** Riduce e ritaglia al centro un'immagine caricata dall'utente in un logo quadrato (128×128) adatto al database su Drive. */
export async function compressSquadLogo(file: File, size = 128): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('not-image')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('load-error'))
      el.src = url
    })
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const sx = Math.floor((img.naturalWidth - side) / 2)
    const sy = Math.floor((img.naturalHeight - side) / 2)
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas-error')
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
    const webp = canvas.toDataURL('image/webp', 0.82)
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}
