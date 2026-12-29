/** Photo d'un athlète suivi : réduite et gardée sur ce téléphone seulement, jamais envoyée. */
import { useSyncExternalStore } from 'react';

const KEY = 'sa-photo-';
const listeners = new Set<() => void>();
const cache = new Map<string, string | null>();
const emit = () => listeners.forEach((l) => l());

function read(id: string): string | null {
  if (!cache.has(id))
    try {
      cache.set(id, localStorage.getItem(KEY + id));
    } catch {
      cache.set(id, null);
    }
  return cache.get(id) ?? null;
}
export const usePhoto = (id?: string) =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => (id ? read(id) : null),
  );

export async function setPhoto(id: string, file: File) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(img.width, img.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  // Carré, un peu plus haut que le centre : le visage est rarement en bas
  canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) * 0.3, side, side, 0, 0, 256, 256);
  img.close();
  const url = canvas.toDataURL('image/jpeg', 0.84);
  localStorage.setItem(KEY + id, url);
  cache.set(id, url);
  emit();
}
export function removePhoto(id: string) {
  localStorage.removeItem(KEY + id);
  cache.set(id, null);
  emit();
}
export const hasPhotos = () => {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith(KEY));
  } catch {
    return false;
  }
};
export function clearPhotos() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k);
  } catch {
    /* stockage refusé */
  }
  cache.clear();
  emit();
}
