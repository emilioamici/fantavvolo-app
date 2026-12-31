/** Mascotte di Trainer Team. Per cambiarle basta sostituire i file in public/brand (stesso nome) e, per l'icona, scripts/gen-icons.py. */
export type Mascot = 'runner' | 'runnerF' | 'face' | 'faceF' | 'bust' | 'bustF' | 'coach'
const FILE: Record<Mascot, string> = {
  runner: 'corsa', runnerF: 'corsa-f', face: 'corsa-face', faceF: 'corsa-f-face', bust: 'corsa-bust', bustF: 'corsa-f-bust', coach: 'coach-bust',
}

export function MascotImg({ kind, className = '' }: { kind: Mascot; className?: string }) {
  // immagine decorativa: nessun testo alternativo e non trascinabile
  return <img src={`${import.meta.env.BASE_URL}brand/mascot-${FILE[kind]}.webp`} alt="" draggable={false} decoding="async" className={`pointer-events-none select-none ${className}`} />
}

/** I due volti affiancati: il marchio dell'app in cima a ogni schermata. */
export function MascotPair({ className = '' }: { className?: string }) {
  return <span className="flex shrink-0"><MascotImg kind="face" className={`w-auto ${className}`} /><MascotImg kind="faceF" className={`-ml-1.5 w-auto ${className}`} /></span>
}
