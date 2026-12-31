/** Lien Strava : retrouver l'activité et ouvrir le téléchargement de son fichier GPX. */

/** Numéro d'une activité dans un lien, ou dans le texte partagé par Strava. */
export const activityId = (text: string) => /strava\.com\/+(?:[\w-]+\/+)?activities\/+(\d{1,20})/i.exec(text)?.[1] ?? null;

/** Lien court du bouton « Partager » de l'application Strava. */
export const shortLink = (text: string) => /\bstrava\.app\.link\/([\w-]+)/i.exec(text)?.[1] ?? null;

/**
 * Adresse du fichier GPX. Les deux barres sont voulues : Strava répond de la même façon,
 * mais l'iPhone n'ouvre plus l'application Strava (qui réserve « /activities/ » et n'exporte pas).
 */
export const gpxUrl = (id: string) => `https://www.strava.com//activities/${id}/export_gpx`;

/** Numéro cité dans la page d'un lien court (adresse en clair, échappée ou encodée). */
export const idInPage = (html: string) => /activities(?:\\?\/|%2F|&#x2F;)+(\d{1,20})/i.exec(html)?.[1] ?? null;

/** Activité désignée par un texte collé ; un lien court est lu chez Strava. */
export async function findActivity(text: string, signal?: AbortSignal): Promise<string | null> {
  const id = activityId(text);
  if (id) return id;
  const short = shortLink(text);
  if (!short) return null;
  try {
    const page = await fetch(`https://strava.app.link/${short}`, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    return activityId(page.url) ?? idInPage(await page.text());
  } catch {
    return null;
  }
}
