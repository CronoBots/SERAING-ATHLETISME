import { describe, expect, it } from 'vitest';
import { relayPlan } from '../scripts/relais.mjs';

const calendar = [
  { start: '2027-01-03', kind: 'cross' },
  { start: '2027-01-09', end: '2027-01-10', kind: 'indoor' },
];
const at = (iso: string) => relayPlan(calendar, new Date(iso));

describe('Relais des jours de cross', () => {
  it('attend toute la veille et lance le rappel le soir, heure belge', () => {
    expect(at('2027-01-01T22:59:00Z').active).toBe(false);
    expect(at('2027-01-01T23:01:00Z')).toEqual({ active: true, reminder: false, results: false });
    expect(at('2027-01-02T17:59:00Z').reminder).toBe(false);
    expect(at('2027-01-02T18:00:00Z').reminder).toBe(true);
    expect(at('2027-01-02T21:00:00Z')).toEqual({ active: true, reminder: false, results: false });
  });
  it('relève le jour du cross, puis s’arrête le soir', () => {
    expect(at('2027-01-03T03:00:00Z')).toEqual({ active: true, reminder: false, results: false });
    expect(at('2027-01-03T08:00:00Z')).toEqual({ active: true, reminder: false, results: true });
    expect(at('2027-01-03T21:00:00Z').active).toBe(false);
  });
  it('reste arrêté les autres jours', () => {
    expect(at('2027-01-06T12:00:00Z').active).toBe(false);
    expect(at('2027-01-09T12:00:00Z').active).toBe(false);
  });
});
