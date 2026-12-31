/** Mascotte di pallavolo di Fantavvolo. Per cambiarle basta sostituire i file in public/brand (stesso nome) e, per l'icona, scripts/gen-icons.py. */
export type Mascot = 'boy' | 'girl' | 'face' | 'faceF' | 'bust' | 'bustF' | 'coach' | 'spike' | 'serveF' | 'trophyF' | 'dig' | 'win' | 'sad' | 'sadF' | 'block' | 'whistle' | 'notifF'
const FILE: Record<Mascot, string> = {
  boy: 'volley', girl: 'volley-f', face: 'volley-face', faceF: 'volley-f-face', bust: 'volley-bust', bustF: 'volley-f-bust', coach: 'coach-bust',
  spike: 'volley-spike', serveF: 'volley-f-serve', trophyF: 'volley-f-trophy', dig: 'volley-dig',
  win: 'volley-win', sad: 'volley-sad', sadF: 'volley-f-sad', block: 'volley-block', whistle: 'coach-whistle', notifF: 'volley-f-notif',
}

export function MascotImg({ kind, className = '' }: { kind: Mascot; className?: string }) {
  // immagine decorativa: nessun testo alternativo e non trascinabile
  return <img src={`${import.meta.env.BASE_URL}brand/mascot-${FILE[kind]}.webp`} alt="" draggable={false} decoding="async" className={`pointer-events-none select-none ${className}`} />
}

/** I due volti affiancati: il marchio dell'app in cima a ogni schermata. */
export function MascotPair({ className = '' }: { className?: string }) {
  return <span className="flex shrink-0"><MascotImg kind="face" className={`w-auto ${className}`} /><MascotImg kind="faceF" className={`-ml-1.5 w-auto ${className}`} /></span>
}
