import type { ClubInfo, TrainingGroup } from '../types.ts';
import { fromISO } from './format.ts';

/** Séances habituelles d'un jour ; l'école des jeunes s'arrête pendant les congés scolaires. */
export function trainingsOn(club: ClubInfo, iso: string): { g: TrainingGroup; x: TrainingGroup['slots'][number] }[] {
  const day = fromISO(iso).getDay();
  const off = (club.holidays ?? []).some((h) => iso >= h.from && iso <= h.to);
  return club.trainings.filter((g) => !(g.school && off)).flatMap((g) => g.slots.filter((x) => x.day === day).map((x) => ({ g, x })));
}
export const hour = (t: string) => t.replace(':', '\u00a0h\u00a0').replace(/\u00a000$/, '').replace(/^0/, '');
