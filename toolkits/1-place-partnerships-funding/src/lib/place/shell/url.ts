/**
 * Which map layers are on, and their settings, as query parameters. Pure, so it can be tested.
 *
 *   layers=needs,services   layers that are on (absent: the defaults; `none`: nothing)
 *   p.<key>=<value>         a layer's own settings, such as p.indicator=age65
 */
export const LAYERS_KEY = 'layers';
export const PARAM_PREFIX = 'p.';
/** Order matters: the panel lists them this way. `peers` is the shared search, not a mode. */
export const LAYER_IDS = ['needs', 'peers', 'services', 'around', 'expansion'] as const;
export type LayerId = (typeof LAYER_IDS)[number];
export const DEFAULT_LAYERS: LayerId[] = ['needs', 'peers'];

export type PlaceUrlState = { active: LayerId[]; params: Record<string, string> };

const inOrder = (ids: readonly string[]) => LAYER_IDS.filter((id) => ids.includes(id));

export function parsePlaceUrl(search: URLSearchParams | string): PlaceUrlState {
	const query = new URLSearchParams(search);
	const listed = query.get(LAYERS_KEY);
	const params: Record<string, string> = {};
	for (const [key, value] of query)
		if (key.startsWith(PARAM_PREFIX) && key.length > PARAM_PREFIX.length && value)
			params[key.slice(PARAM_PREFIX.length)] = value;
	return { active: listed ? inOrder(listed.split(',')) : [...DEFAULT_LAYERS], params };
}

function entries({ active, params }: PlaceUrlState): [string, string][] {
	const layers = inOrder(active).join(',');
	const out: [string, string][] =
		layers === DEFAULT_LAYERS.join(',') ? [] : [[LAYERS_KEY, layers || 'none']];
	for (const key of Object.keys(params).sort())
		if (params[key]) out.push([PARAM_PREFIX + key, params[key]]);
	return out;
}

/** For comparing two states. */
export function placeKey(state: PlaceUrlState): string {
	return new URLSearchParams(entries(state)).toString();
}

/** Replaces the map's own parameters and keeps every other one, in order. */
export function writePlaceUrl(
	search: URLSearchParams | string,
	state: PlaceUrlState
): URLSearchParams {
	const query = new URLSearchParams(search);
	for (const key of [...new Set(query.keys())])
		if (key === LAYERS_KEY || key.startsWith(PARAM_PREFIX)) query.delete(key);
	for (const [key, value] of entries(state)) query.append(key, value);
	return query;
}
