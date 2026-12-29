import type { CalendarEvent, ClubInfo, CrossTime, TrainingGroup } from '../types.ts';
import type { Athlete } from './model.ts';
import { fromISO } from './format.ts';

/** Horaires de la saison passée : à confirmer auprès du club. */
export const outdated = (club: ClubInfo, iso: string) => !!club.trainingsUntil && iso > club.trainingsUntil;

/** Séances habituelles d'un jour ; l'école des jeunes s'arrête pendant les congés scolaires. */
export function trainingsOn(club: ClubInfo, iso: string): { g: TrainingGroup; x: TrainingGroup['slots'][number] }[] {
  if (outdated(club, iso)) return [];
  const day = fromISO(iso).getDay();
  const off = (club.holidays ?? []).some((h) => iso >= h.from && iso <= h.to);
  return club.trainings.filter((g) => !(g.school && off)).flatMap((g) => g.slots.filter((x) => x.day === day).map((x) => ({ g, x })));
}
export const hour = (t: string) => t.replace(':', '\u00a0h\u00a0').replace(/\u00a000$/, '').replace(/^0/, '');

/** Départs d'un athlète à un cross du challenge : par catégorie, sexe et, chez les plus jeunes, année de naissance. */
export function startsOf(club: ClubInfo, event: CalendarEvent, a: Pick<Athlete, 'cat' | 'sex' | 'yob'>): CrossTime[] {
  if (!event.times) return [];
  return (club.crossTimes ?? []).filter((x) => x.cats.includes(a.cat) && (!x.sex || !a.sex || x.sex === a.sex) && (!x.yob || !a.yob || x.yob === a.yob));
}
