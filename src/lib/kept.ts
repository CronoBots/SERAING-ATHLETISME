/**
 * Choix d'un écran (onglet, catégorie, recherche) retrouvés au retour : en revenant d'une course, la liste est celle
 * qu'on avait quittée. Une visite neuve repart du choix proposé. En mémoire seulement.
 */
import { useState } from 'react';

const kept = new Map<string, unknown>();
let back = false;
/** Page affichée : l'adresse du navigateur change parfois juste après (fermeture d'une fenêtre). */
let page: string | null = null;
/** Appelé par le routeur juste avant d'afficher une page. */
export const arrive = (isBack: boolean, raw: string) => {
  back = isBack;
  page = raw.split('?')[0];
};
export const clearKept = () => kept.clear();

export function useKept<T>(name: string, initial: T): [T, (v: T) => void] {
  const [key] = useState(() => `${page ?? (location.hash.replace(/^#/, '').split('?')[0] || '/')}|${name}`);
  const [value, set] = useState<T>(() => {
    if (back && kept.has(key)) return kept.get(key) as T;
    // Visite neuve : le choix d'une visite plus ancienne ne doit pas revenir au prochain retour
    kept.delete(key);
    return initial;
  });
  return [
    value,
    (v) => {
      kept.set(key, v);
      set(v);
    },
  ];
}
