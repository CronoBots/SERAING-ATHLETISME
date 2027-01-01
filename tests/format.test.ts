import { describe, expect, it } from 'vitest';
import { dateRange, dayMonth, de, eventWhen, gap, longDate } from '../src/lib/format.ts';
import { startsOf } from '../src/lib/trainings.ts';
import type { CalendarEvent, ClubInfo } from '../src/types.ts';

describe('Dates et écarts', () => {
  it('annonce un rendez-vous de deux jours jusqu’au bout', () => {
    const e = { start: '2027-01-09', end: '2027-01-10' };
    expect(['2027-01-08', '2027-01-09', '2027-01-10'].map((d) => eventWhen(e, d))).toEqual(['Demain', 'Aujourd’hui', 'En cours']);
  });
  it('écrit les deux mois d’une période à cheval', () => {
    expect(dateRange('2027-01-09', '2027-01-10')).toBe('9 – 10 janvier 2027');
    expect(dateRange('2027-01-30', '2027-02-01')).toMatch(/^30 janv.* – 1er février 2027$/);
  });
  it('n’écrit jamais « 60,0 s »', () => {
    expect([gap(59.94), gap(59.97)]).toEqual(['+59,9\u00a0s', '+1:00.0']);
  });
  it('donne le départ de la catégorie le jour du cross', () => {
    const club = { crossTimes: [{ at: '12:15', label: '', cats: ['CAD'] }, { at: '15:40', label: '', cats: ['MIN'] }] } as unknown as ClubInfo;
    const at = (start: string) => startsOf(club, { start, times: true } as unknown as CalendarEvent, { cat: 'MIN', sex: 'W', yob: 2014 }, '2027-10-28').map((x) => x.at);
    expect([at('2027-10-30'), at('2027-11-01')]).toEqual([['15:40'], ['12:15']]);
  });
});

describe('Français', () => {
  it('écrit « 1er » et l’élision', () => {
    expect([longDate('2027-01-01'), dayMonth('2026-11-01'), longDate('2027-01-11')]).toEqual(['vendredi 1er janvier', expect.stringMatching(/^1er nov/), 'lundi 11 janvier']);
    expect(['Léa', 'Alba', 'Élise', 'Hugo', 'Yasmine', 'Yves'].map(de)).toEqual(['de Léa', 'd’Alba', 'd’Élise', 'd’Hugo', 'de Yasmine', 'd’Yves']);
  });
});
