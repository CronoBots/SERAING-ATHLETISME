/**
 * Choix d'un écran (onglet, catégorie, recherche) retrouvés au retour : en revenant d'une course, la liste est celle
 * qu'on avait quittée. Une visite neuve repart du choix proposé. En mémoire seulement.
 */
import { useState } from 'react';

const kept = new Map<string, unknown>();
let back = false;
/** Appelé par le routeur juste avant d'afficher une page. */
export const arrive = (isBack: boolean) => (back = isBack);
export const clearKept = () => kept.clear();

export function useKept<T>(name: string, initial: T): [T, (v: T) => void] {
  const [key] = useState(() => `${location.hash.split('?')[0]}|${name}`);
  const [value, set] = useState<T>(() => (back && kept.has(key) ? (kept.get(key) as T) : initial));
  return [
    value,
    (v) => {
      kept.set(key, v);
      set(v);
    },
  ];
}
