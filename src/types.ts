export type TabId = 'home' | 'lineup' | 'matches' | 'ranking' | 'roster' | 'settings'

/** Ruoli della pallavolo: palleggiatore, opposto, schiacciatore, centrale, libero. */
export type Role = 'P' | 'O' | 'S' | 'C' | 'L'

export interface NotifyPrefs { match: boolean; scores: boolean; member: boolean }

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
  /** organizzatore: gestisce rosa, bonus e malus, partite, punteggi e impostazioni della lega */
  admin?: boolean
  notify?: Partial<NotifyPrefs>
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
  /** punteggi ufficiali: contano per la classifica */
  publishedAt?: number | null
  /** regole valide alla pubblicazione: se poi si cambiano, le giornate già chiuse restano com'erano */
  frozen?: { rules: Rule[]; captain: number } | null
  /** chi l'ha modificata per ultimo (non si autonotifica) */
  by?: string
  updatedAt: number
}

/** Prestazione di un giocatore in una partita. */
export interface Score {
  /** `<partita>_<giocatore>` */
  id: string
  matchId: string
  playerId: string
  played: boolean
  /** punti base di questa partita (di solito quelli del giocatore, ma si possono ritoccare) */
  base: number
  /** quante volte ogni bonus o malus */
  events: Record<string, number>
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
