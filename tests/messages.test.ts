import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lock, patient, unlock } from '../scripts/prevenir.mjs';
import { type Subscription, athleteKey, messagesFor, newsMessages, reminderMoment, reminders, resultMessages } from '../src/lib/messages.ts';
import { personId } from '../src/lib/model.ts';
import { startsOf, trainingsOn } from '../src/lib/trainings.ts';
import type { ClubInfo, Comp, CompInfo, ResultRow } from '../src/types.ts';

const info: CompInfo = { id: 'c1', date: '2027-01-03', title: 'Cross d’Essai', series: '', place: 'Bois', organizer: '', revision: 1, events: 1, results: true, official: true, club: true };
const row = (pos: number | null, name: string, club = 'SER', extra: Partial<ResultRow> = {}): ResultRow => ({ pos, bib: name, name, club, cat: 'MIN W', time: 300 + (pos ?? 0), ...extra });
const comp = (rows: ResultRow[], { relay = false, status = 'official' } = {}): Comp => ({
  revision: 1,
  updated: '',
  events: [{ id: 'e1', title: 'Cross minimes filles', time: '', status, sex: 'W', relay, distance: 1500, distances: {}, rows, ranks: [] }],
});
const sub = async (names: string[], p: Partial<Subscription> = {}): Promise<Subscription> => ({ endpoint: '', p256dh: '', auth: '', athletes: await Promise.all(names.map((n) => athleteKey(personId(n)))), groups: ['MIN'], kinds: ['results'], ...p });
const club = {
  trainings: [
    { group: 'Minimes', detail: '', cats: ['PUP', 'MIN'], slots: [{ day: 3, from: '17:30', to: '19:00' }], school: true },
    { group: 'Grands', detail: '', cats: ['CAD'], slots: [{ day: 3, from: '09:00', to: '10:30' }], school: false },
  ],
  holidays: [{ from: '2026-12-21', to: '2027-01-03', name: 'hiver' }],
  calendar: [{ start: '2027-01-03', name: 'Cross d’Essai', place: 'Bois', kind: 'cross', source: '' }],
} as unknown as ClubInfo;

describe('Notifications', () => {
  it('prépare les rappels à tout passage du matin ou du soir, heure belge, été comme hiver', () => {
    const at = (iso: string) => reminderMoment(new Date(iso));
    expect(['2027-01-02T18:11:00Z', '2027-01-02T18:37:00Z', '2027-01-02T20:59:00Z', '2027-07-02T17:11:00Z'].map(at)).toEqual(Array(4).fill('veille'));
    expect(['2027-01-02T06:23:00Z', '2027-01-02T09:59:00Z', '2027-07-02T06:23:00Z'].map(at)).toEqual(Array(3).fill('jour'));
    expect(['2027-01-02T12:11:00Z', '2027-01-02T17:59:00Z', '2027-01-02T21:00:00Z', '2027-01-02T23:10:00Z'].map(at)).toEqual(Array(4).fill(null));
  });

  it('annonce chaque résultat aux seuls téléphones concernés', async () => {
    const all = await resultMessages(info, comp([row(1, 'Alba Test', 'XYZ'), row(2, 'Léa Fictive'), row(3, 'Zoé Exemple'), row(null, 'Eva Tombée', 'SER', { status: 'DNF', time: null })]));
    expect(all).toHaveLength(2);
    const [m] = messagesFor(await sub(['Fictive Lea']), all);
    expect(m).toMatchObject({ title: '🥈 Léa\u00a0: 2e sur 3', body: 'Cross minimes filles · 5:02.0 · Cross d’Essai', url: './#/course/c1/e1' });
    expect(messagesFor(await sub(['Autre Personne']), all)).toEqual([]);
    expect(messagesFor(await sub(['Léa Fictive'], { kinds: ['club'] }), all)).toEqual([]);
  });

  it('« podiums seulement » écarte les autres places, et le provisoire se dit', async () => {
    const all = await resultMessages(info, comp([row(3, 'Léa Fictive'), row(4, 'Zoé Exemple')], { status: 'live' }));
    expect(messagesFor(await sub(['Léa Fictive', 'Zoé Exemple'], { kinds: ['podium'] }), all).map((m) => m.title)).toEqual(['🥉 Léa\u00a0: 3e (provisoire)']);
  });

  it('envoie un seul message par équipe de relais, et regroupe à partir de quatre résultats', async () => {
    const m = (name: string) => ({ bib: '', club: 'SER', name });
    const relay = await resultMessages(info, comp([row(1, 'Trio', 'SER', { members: [m('Fictive Léa'), m('Exemple Zoé')] })], { relay: true }));
    expect(messagesFor(await sub(['Léa Fictive', 'Zoé Exemple']), relay)).toHaveLength(1);
    const names = ['Léa Un', 'Zoé Deux', 'Eva Trois', 'Ana Quatre'];
    const many = messagesFor(await sub(names), await resultMessages(info, comp(names.map((n, i) => row(i + 1, n)))));
    expect(many.map((x) => [x.title, x.body])).toEqual([['4 résultats · Cross d’Essai', 'Léa 1re, Zoé 2e, Eva 3e, Ana 4e']]);
  });

  it('rappelle les cross et les entraînements, sauf l’école des jeunes en congé', async () => {
    expect(reminders(club, '2027-01-03', 'veille').map((m) => m.title)).toEqual(['Demain\u00a0: Cross d’Essai']);
    expect(reminders(club, '2027-01-03', 'jour')).toEqual([]);
    // Mercredi 30 décembre : congé ; mercredi 6 janvier : école
    expect(reminders(club, '2026-12-30', 'jour').map((m) => m.body)).toEqual(['Grands']);
    const day = reminders(club, '2027-01-06', 'veille');
    expect(messagesFor(await sub([], { kinds: ['training-eve'] }), day).map((m) => m.title)).toEqual(['Entraînement demain · 17\u00a0h\u00a030\u00a0–\u00a019\u00a0h']);
    expect(messagesFor(await sub([], { kinds: ['training-day'] }), day)).toEqual([]);
  });

  it('n’annonce que les articles récents', () => {
    const n = (date: string) => ({ title: 'Titre', url: `https://x/${date}`, date });
    expect(newsMessages([n('2027-01-03'), n('2026-12-20')], '2027-01-05')).toHaveLength(1);
  });

  it('garde les messages chiffrés entre deux étapes', () => {
    const cipher = Buffer.alloc(32, 7).toString('base64url');
    const file = lock(cipher, [{ title: 'Léa Fictive' }]);
    expect(file.toString('latin1')).not.toContain('Fictive');
    expect(unlock(cipher, file)).toEqual([{ title: 'Léa Fictive' }]);
  });

  it('n’annonce plus une séance déjà commencée', () => {
    expect(reminders(club, '2027-01-06', 'jour', '06:59')).toHaveLength(reminders(club, '2027-01-06', 'jour').length);
    expect(reminders(club, '2027-01-06', 'jour', '23:00')).toEqual([]);
  });

  it('réessaie un envoi après une panne passagère, pas après un refus', async () => {
    let n = 0;
    const fails = (statusCode: number | undefined, times: number) => async () => {
      if (n++ < times) throw Object.assign(new Error('x'), { statusCode });
      return 'ok';
    };
    expect(await patient(fails(503, 2), 0)).toBe('ok');
    n = 0;
    expect(await patient(fails(undefined, 1), 0)).toBe('ok');
    n = 0;
    await expect(patient(fails(410, 1), 0)).rejects.toThrow();
    n = 0;
    await expect(patient(fails(500, 9), 0)).rejects.toThrow();
    expect(n).toBe(3);
  });

  it('se lance avec Node seul, comme dans le workflow (Vitest accepte des imports que Node refuse)', () => {
    // Dans un dossier vide et sans jeton : jamais le vrai envoi que la relève vient de préparer
    const { ACTIONS_ID_TOKEN_REQUEST_URL: _url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: _token, ...env } = process.env;
    const cwd = mkdtempSync(join(tmpdir(), 'sa-'));
    expect(execFileSync('node', ['--no-warnings', resolve('scripts/prevenir.mjs'), 'envoyer'], { encoding: 'utf8', cwd, env })).toContain('rien à envoyer');
  });

  it('n’annonce plus d’entraînement quand les horaires sont périmés', () => {
    expect(trainingsOn({ ...club, trainingsUntil: '2027-08-31' }, '2027-06-02')).toHaveLength(2);
    expect(reminders({ ...club, trainingsUntil: '2027-08-31' }, '2027-09-15', 'veille')).toEqual([]);
  });

  it('donne l’heure de départ de chaque athlète dans club.json', async () => {
    const real = (await import('../public/data/club.json')).default as unknown as ClubInfo;
    const event = real.calendar.find((e) => e.times)!;
    const at = (cat: string, sex: 'M' | 'W', yob: number) => startsOf(real, event, { cat, sex, yob }).map((x) => x.at);
    expect([at('MIN', 'W', 2015), at('BEN', 'M', 2018), at('SCO', 'W', 2010), at('MAS', 'M', 1980), at('CAD', 'W', 2013)]).toEqual([['15:40'], ['15:01'], ['13:55'], ['13:15'], ['12:15']]);
    // Une adresse avec code postal pour chaque rendez-vous (carte), et des sources connues
    for (const e of real.calendar) {
      expect(real.calendarSources.map((s) => s.id)).toContain(e.source);
      expect(e.address, e.name).toMatch(/\d{4} /);
    }
  });
});
