import type { CalendarEvent } from '../types';
import { pushDevice } from './push';

/** Ce que l'on cherche sur la carte : l'adresse exacte, ou le lieu s'il n'y en a pas. */
export const whereOf = (e: Pick<CalendarEvent, 'address' | 'place'>) => e.address ?? e.place;
export const googleMaps = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address}, Belgique`)}`;
/** Ouvre directement l'application Plans, sans passer par une page web. */
export const appleMaps = (address: string) => `maps://?q=${encodeURIComponent(`${address}, Belgique`)}`;
/** Sur iPhone et iPad, on choisit entre Plans et Google Maps ; ailleurs, Google Maps. */
export const hasApplePlans = () => pushDevice() === 'ios';
