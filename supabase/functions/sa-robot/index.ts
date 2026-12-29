/**
 * Porte du robot des notifications de Seraing Athlétisme. Aucun secret dans GitHub : le robot présente le jeton
 * d'identité que GitHub signe pour ce dépôt et ce workflow (OIDC), vérifié ici. Les clés d'envoi sont créées au
 * premier appel et restent dans la table fermée sa_settings.
 *
 *   GET                        clé publique des notifications
 *   POST acces                 abonnements, clé privée d'envoi, clé de chiffrement entre deux étapes du workflow
 *   POST reserver { keys }     messages encore jamais envoyés, marqués comme envoyés
 *   POST retirer { endpoint }  abonnement expiré
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5';

const REPO = 'cronobots/seraing-athletisme';
const ISSUER = 'https://token.actions.githubusercontent.com';
const jwks = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks`));
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ok = <T>({ data, error }: { data: T; error: { message: string } | null }): T => {
  if (error) throw new Error(error.message);
  return data;
};

/** Clés d'envoi, créées une seule fois. */
async function settings(): Promise<{ publicKey: string; privateKey: string; cipher: string }> {
  const read = async () => ok(await db.from('sa_settings').select('value').eq('name', 'push').maybeSingle())?.value;
  let value = await read();
  if (!value) {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const made = {
      publicKey: b64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
      privateKey: (await crypto.subtle.exportKey('jwk', pair.privateKey)).d,
      cipher: b64url(crypto.getRandomValues(new Uint8Array(32))),
    };
    ok(await db.from('sa_settings').upsert({ name: 'push', value: JSON.stringify(made) }, { onConflict: 'name', ignoreDuplicates: true }));
    value = await read();
  }
  return JSON.parse(value);
}

async function fromRobot(req: Request): Promise<boolean> {
  const token = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: ISSUER, audience: 'seraing-athletisme' });
    return String(payload.repository).toLowerCase() === REPO && String(payload.workflow_ref).toLowerCase().startsWith(`${REPO}/.github/workflows/site.yml@`);
  } catch {
    return false;
  }
}

/** Tous les abonnements, par pages de 1000 (limite de l'API). */
async function subscriptions() {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const page = ok(await db.from('sa_push_subscriptions').select('endpoint,p256dh,auth,athletes,groups,kinds').order('endpoint').range(from, from + 999)) ?? [];
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'GET') return reply({ publicKey: (await settings()).publicKey });
    if (req.method !== 'POST' || !(await fromRobot(req))) return reply({ error: 'interdit' }, 403);
    const body = await req.json();
    if (body.action === 'acces') return reply({ ...(await settings()), subs: await subscriptions() });
    if (body.action === 'reserver') {
      const keys = [...new Set((body.keys as string[]).slice(0, 2000))];
      ok(await db.from('sa_push_sent').delete().lt('sent_at', new Date(Date.now() - 200 * 864e5).toISOString()));
      const fresh = [];
      for (let i = 0; i < keys.length; i += 500)
        fresh.push(...(ok(await db.from('sa_push_sent').upsert(keys.slice(i, i + 500).map((key) => ({ key })), { onConflict: 'key', ignoreDuplicates: true }).select('key')) ?? []));
      return reply({ fresh: fresh.map((r: { key: string }) => r.key) });
    }
    if (body.action === 'retirer') {
      ok(await db.from('sa_push_subscriptions').delete().eq('endpoint', String(body.endpoint)));
      return reply({});
    }
    return reply({ error: 'action inconnue' }, 400);
  } catch (e) {
    console.error(e);
    return reply({ error: 'erreur' }, 500);
  }
});
