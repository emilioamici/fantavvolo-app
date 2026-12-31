export type TabId = 'home' | 'lineup' | 'matches' | 'ranking' | 'roster' | 'settings'

/** Ruoli della pallavolo: palleggiatore, opposto, schiacciatore, centrale, libero. */
export type Role = 'P' | 'O' | 'S' | 'C' | 'L'

export interface NotifyPrefs { match: boolean; scores: boolean; member: boolean }

/** Quando è cambiato ogni gruppo di campi che più persone toccano insieme: si uniscono separatamente (vedi `src/lib/merge.ts`). */
export type Stamps = Record<string, number>

/** Chi gioca al Fantavvolo (fantallenatore). */
export interface Member {
  id: string
  name: string
  /** nome della fantasquadra */
  squad: string
  color: string
  /** logo della fantasquadra (immagine compressa in data URL) */
  logo?: string
  email?: string
  /** admin della lega: gestisce rosa, bonus e malus, partite, punteggi e impostazioni della lega */
  admin?: boolean
  notify?: Partial<NotifyPrefs>
  stamps?: Stamps
  updatedAt: number
}

/** Mascotte del giocatore: ragazzo o ragazza. */
export type PlayerMascot = 'boy' | 'girl'

/** Giocatore vero della squadra di pallavolo. */
export interface Player {
  id: string
  name: string
  number?: number
  role: Role
  /** mascotte del giocatore (ragazzo o ragazza) */
  mascot?: PlayerMascot
  /** punti base: li prende ogni volta che scende in campo, prima di bonus e malus */
  base: number
  /** quanto costa schierarlo, in crediti */
  price: number
  /** fuori rosa: non si può più schierare, ma le statistiche restano */
  inactive?: boolean
  updatedAt: number
}

/** Quando un bonus o malus vale da solo per tutti quelli scesi in campo. */
export type AutoRule = 'win' | 'cleanWin' | 'loss'

/** Bonus (punti positivi) o malus (punti negativi). */
export interface Rule {
  id: string
  name: string
  icon: string
  points: number
  /** assente = si assegna a mano, quante volte serve */
  auto?: AutoRule
  updatedAt: number
}

export interface Match {
  id: string
  opponent: string
  home: boolean
  place?: string
  /** inizio della partita */
  at: number
  /** fino a quando si può schierare la formazione */
  lockAt: number
  /** set vinti e persi */
  us?: number
  them?: number
  /** partita chiusa: i punti vanno alle squadre e contano per la classifica */
  publishedAt?: number | null
  /** regole valide alla chiusura: se poi si cambiano, le partite già chiuse restano com'erano */
  frozen?: { rules: Rule[]; captain: number } | null
  /** chi l'ha modificata per ultimo (non si autonotifica) */
  by?: string
  stamps?: Stamps
  updatedAt: number
}

/** Un bonus o malus segnato con un tocco. Annullato = `off`: resta nel registro, così non torna dagli altri dispositivi. */
export interface ScoreEvent { rule: string; at: number; by?: string; off?: true }

/** Prestazione di un giocatore in una partita. */
export interface Score {
  /** `<partita>_<giocatore>` */
  id: string
  matchId: string
  playerId: string
  played: boolean
  /** punti base di questa partita (di solito quelli del giocatore, ma si possono ritoccare) */
  base: number
  /** quante volte ogni bonus o malus, oltre a quelli del registro `log` */
  events: Record<string, number>
  /** registro dei tocchi (id → tocco): due admin possono segnare lo stesso giocatore nello stesso momento senza sovrascriversi */
  log?: Record<string, ScoreEvent>
  stamps?: Stamps
  updatedAt: number
}

/** Formazione di un fantallenatore per una partita. */
export interface Lineup {
  /** `<partita>_<membro>` */
  id: string
  matchId: string
  memberId: string
  playerIds: string[]
  captainId: string | null
  /** entra se un titolare non scende in campo */
  reserveId: string | null
  updatedAt: number
}

export interface Settings {
  /** nome della squadra di pallavolo vera */
  teamName: string
  /** logo della lega (immagine compressa in data URL): si vede nell'app e nell'email d'invito */
  leagueLogo?: string
  /** crediti per schierare titolari e riserva */
  budget: number
  /** titolari da schierare */
  size: number
  /** moltiplicatore dei punti del capitano */
  captain: number
  /** formazione per ruoli: 1 palleggiatore, 1 opposto, 2 schiacciatori, 2 centrali, 1 libero */
  byRole: boolean
}

export interface AppDatabase {
  schema: 1
  leagueName: string
  members: Member[]
  players: Player[]
  rules: Rule[]
  matches: Match[]
  scores: Score[]
  lineups: Lineup[]
  settings: Settings
  settingsUpdatedAt: number
  /** elementi eliminati: id → quando */
  tombstones: Record<string, number>
  lastUpdated: number
}
