/** Données publiées par le robot (scripts/releve.mjs). */
export interface CompInfo {
  id: string;
  date: string;
  title: string;
  series: string;
  place: string;
  organizer: string;
  revision: number;
  events: number;
  /** Des résultats sont publiés (sinon : programme seulement). */
  results: boolean;
  /** Toutes les épreuves sont officielles. */
  official: boolean;
  /** Des athlètes du club y courent : fichier détaillé c/<id>.bin. */
  club: boolean;
}
export interface Index {
  source: string;
  revision: number;
  updated: string;
  comps: CompInfo[];
  hashes: Record<string, string>;
}
export interface Member {
  bib: string;
  name: string;
  club: string;
}
export interface ResultRow {
  pos: number | null;
  bib: string;
  name: string;
  club: string;
  cat: string;
  time: number | null;
  catPos?: number;
  yob?: number;
  /** DNF, DQ, DNS… */
  status?: string;
  members?: Member[];
}
export interface Ranking {
  code: string;
  title: string;
  /** [rang de la ligne dans rows, place] */
  rows: [number, number | null][];
}
export interface RaceEvent {
  id: string;
  title: string;
  time: string;
  status: string;
  sex: string | null;
  relay: boolean;
  distance: number | null;
  distances: Record<string, number>;
  rows: ResultRow[];
  ranks: Ranking[];
}
export interface Comp {
  revision: number;
  updated: string;
  events: RaceEvent[];
}
export interface ClubRecord {
  sex: 'M' | 'W';
  cat: string;
  group: string;
  event: string;
  perf: string;
  athlete: string;
  year: string;
}
export interface NewsItem {
  title: string;
  url: string;
  date: string;
}
export interface CalendarEvent {
  start: string;
  end?: string;
  name: string;
  place: string;
  kind: 'cross' | 'indoor';
  note?: string;
  source: string;
}
export interface TrainingGroup {
  group: string;
  detail: string;
  cats: string[];
  slots: { day: number; from: string; to: string }[];
  /** École des jeunes : pas d'entraînement pendant les congés scolaires. */
  school: boolean;
}
export interface ClubInfo {
  updated: string;
  source: string;
  trainings: TrainingGroup[];
  trainingNote: string;
  /** Congés scolaires : pas d'entraînement de l'école des jeunes. */
  holidays: { from: string; to: string; name: string }[];
  crossKit: string[];
  crossNote: string;
  office: { when: string; time: string }[];
  officeNote: string;
  calendarSources: { id: string; label: string; url: string }[];
  calendar: CalendarEvent[];
}
