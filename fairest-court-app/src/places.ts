import { courts } from './courts';
import { malls } from './malls';
import { restaurants } from './restaurants';
import { settings } from './settings';
import type { Place } from './types';

export const places: Place[] = [...courts, ...malls, ...restaurants];
/** Kinds to offer: switched on in settings, and with at least one place, so no screen is ever empty. */
export const kindsWith = (list: Place[]) => Object.keys(settings.types).filter((k) => settings.types[k].shown && list.some((p) => p.type === k));
export const kinds = kindsWith(places);
