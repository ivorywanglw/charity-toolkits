/** Which parts of the address belong to one view. Everything else is the search, which all views share. */
import { LAYERS_KEY, PARAM_PREFIX } from '../place/shell/url.ts';

/** The Funding tabs and the search of past awards. */
export const FUNDING_KEYS = ['tab', 'award', 'year', 'page'];

const belongsToView = (key: string) =>
	FUNDING_KEYS.includes(key) || key === LAYERS_KEY || key.startsWith(PARAM_PREFIX);

type Search = Iterable<[string, string]> | string;

function without(search: Search, drop: (key: string) => boolean) {
	const entries = typeof search === 'string' ? new URLSearchParams(search) : search;
	return new URLSearchParams([...entries].filter(([key]) => !drop(key)));
}

/** The search on its own, to carry to another view or to save. */
export const sharedSearch = (search: Search) => without(search, belongsToView);
export const withoutFunding = (search: Search) =>
	without(search, (key) => FUNDING_KEYS.includes(key));
