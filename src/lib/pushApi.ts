/** Base des abonnements (Supabase) : adresses et clés publiques, qui n'ouvrent que des fonctions limitées. */
const BASE = 'https://pnizdddritizjbsksoir.supabase.co';
export const PUSH_API = { url: `${BASE}/rest/v1/rpc`, key: 'sb_publishable_FzetjMxWmdjSaTHWl1uZSg_HhMyErQI' };
/** Porte du robot (supabase/functions/sa-robot). */
export const ROBOT_URL = `${BASE}/functions/v1/sa-robot`;
/** Clé publique des notifications ; la clé privée reste dans la base. */
export const VAPID_PUBLIC_KEY = 'BEf4LP5dycERzceL1IGuX83kVjFcXKyneksm6ZgUhUxFWhQKKMtOqpbBCb8ncR3NQvJ5rt8onAgIYEgdEfl1dJ0';
