import { describe, expect, it } from 'vitest';
import { createCoffre, newClubKey, normalizeKey, openCoffre, publicKeyOf, seal, unseal } from '../src/lib/coffre.ts';

describe('Coffre', () => {
  it('chiffre sans la clé du club, ne s’ouvre qu’avec elle', async () => {
    const key = newClubKey();
    expect(key).toMatch(/^SER(-[A-Z0-9]{4}){4}$/);
    const coffre = await createCoffre(key);
    expect(JSON.stringify(coffre)).not.toContain(normalizeKey(key).slice(3));
    const file = await seal(await publicKeyOf(coffre), { name: 'Léa Fictive' });
    expect(new TextDecoder().decode(file)).not.toContain('Fictive');
    // Clé recopiée à la main : minuscules et espaces acceptés
    const priv = await openCoffre(coffre, key.toLowerCase().replaceAll('-', ' '));
    expect(await unseal(priv, file as never)).toEqual({ name: 'Léa Fictive' });
    await expect(openCoffre(coffre, newClubKey())).rejects.toThrow();
  });
});
