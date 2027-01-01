import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCoffre, newClubKey, publicKeyOf, seal } from '../src/lib/coffre.ts';
import { demoData } from '../src/lib/demo.ts';

/** Petit navigateur : mémoire, copies du service worker et réseau, chacun réglable. */
async function phone() {
  const key = newClubKey();
  const coffre = await createCoffre(key);
  const pub = await publicKeyOf(coffre);
  const d = demoData(new Date('2027-01-01T12:00:00'));
  const files = new Map<string, () => Response>();
  const put = (name: string, body: BodyInit) => files.set(`https://x/data/${name}`, () => new Response(body));
  put('coffre.json', JSON.stringify(coffre));
  put('index.json', JSON.stringify(d.index));
  put('club.json', '{"calendar":[]}');
  put('news.json', '[]');
  put('records.bin', (await seal(pub, d.records)) as never);
  for (const [id, c] of d.comps) put(`c/${id}.bin`, (await seal(pub, c)) as never);
  const mem = new Map<string, string>();
  const net = { up: true, missing: '' };
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
  vi.stubGlobal('location', { hash: '', origin: 'https://x', pathname: '/' });
  vi.stubGlobal('document', { baseURI: 'https://x/' });
  const find = (u: string) => files.get(String(u))?.();
  vi.stubGlobal('caches', { match: async (u: string) => find(u) });
  const fetched = vi.fn(async (u: string) => {
    if (!net.up || (net.missing && String(u).includes(net.missing))) throw new Error('réseau');
    return find(u)!;
  });
  vi.stubGlobal('fetch', fetched);
  vi.resetModules();
  return { key, mem, net, d, fetched, open: async () => (vi.resetModules(), import('../src/store.ts')) };
}
afterEach(() => vi.unstubAllGlobals());

describe('Ouverture de l’application', () => {
  it('affiche les copies du téléphone sans toucher au réseau, puis garde les mêmes athlètes si rien n’a changé', async () => {
    const p = await phone();
    p.mem.set('sa-cle', p.key);
    const store = await p.open();
    expect(await store.openCopies()).toBe(true);
    expect(p.fetched).not.toHaveBeenCalled();
    const { athletes } = store.getState();
    expect(athletes.length).toBeGreaterThan(5);
    await store.refresh();
    expect(store.getState().athletes).toBe(athletes);
    expect(store.getState().partial).toBe(false);
  });
  it('attend le réseau quand aucune copie n’existe', async () => {
    const p = await phone();
    p.mem.set('sa-cle', p.key);
    vi.stubGlobal('caches', { match: async () => undefined });
    const store = await p.open();
    expect(await store.openCopies()).toBe(false);
    await store.refresh();
    expect(store.getState().status).toBe('ready');
  });
  it('garde la bonne clé après un lien impossible à vérifier', async () => {
    const p = await phone();
    p.mem.set('sa-cle', p.key);
    const store = await p.open();
    p.net.up = false;
    expect(await store.openWith(newClubKey())).toBe(false);
    expect(p.mem.get('sa-cle')).toBe(p.key);
    p.net.up = true;
    await store.refresh();
    expect(store.getState().status).toBe('ready');
  });
  it('n’annonce pas deux fois un résultat après une lecture incomplète', async () => {
    const p = await phone();
    p.mem.set('sa-cle', p.key);
    let store = await p.open();
    await store.refresh();
    store.toggleFollow(store.getState().athletes.find((a) => a.races.some((r) => r.place != null))!.id);
    p.net.missing = '/c/';
    store = await p.open();
    expect(await store.refresh()).toEqual([]);
    p.net.missing = '';
    expect(await store.refresh()).toEqual([]);
  });
});
