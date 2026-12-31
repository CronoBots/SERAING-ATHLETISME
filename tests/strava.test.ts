import { afterEach, describe, expect, it, vi } from 'vitest';
import { activityId, findActivity, gpxUrl, shortLink } from '../src/lib/strava.ts';

afterEach(() => vi.unstubAllGlobals());

describe('Lien Strava', () => {
  it('retrouve l’activité dans un lien ou un texte partagé', () => {
    for (const t of ['https://www.strava.com/activities/123456', 'strava.com/activities/123456?share_sig=AB12', 'Regardez : https://www.strava.com/activities/123456/overview !', 'https://m.strava.com/activities/123456#kudos', gpxUrl('123456')]) expect(activityId(t)).toBe('123456');
  });
  it('refuse ce qui n’est pas une activité', () => {
    for (const t of ['', 'bonjour', '123456', 'https://www.strava.com/athletes/123456', 'https://exemple.be/activities/123456']) expect(activityId(t)).toBeNull();
  });
  it('n’utilise pas l’adresse que l’application Strava intercepte', () => {
    expect(new URL(gpxUrl('123456')).pathname.startsWith('/activities/')).toBe(false);
  });
  it('lit un lien court, sans bloquer quand il ne dit rien', async () => {
    const page = (html: string) => vi.stubGlobal('fetch', async () => ({ url: 'https://strava.app.link/aBc', text: async () => html }));
    expect(shortLink('Ma course https://strava.app.link/aBc')).toBe('aBc');
    for (const html of ['<meta content="strava://activities/77">', '"https:\\/\\/www.strava.com\\/activities\\/77"', 'x=https%3A%2F%2Fwww.strava.com%2Factivities%2F77']) {
      page(html);
      expect(await findActivity('https://strava.app.link/aBc')).toBe('77');
    }
    page('<html></html>');
    expect(await findActivity('https://strava.app.link/aBc')).toBeNull();
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('hors connexion')));
    expect(await findActivity('https://strava.app.link/aBc')).toBeNull();
  });
});
