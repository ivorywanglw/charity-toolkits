/** The charities someone is considering working with, and the searches they saved. */
import type { PeerMatch } from '#lib/server/charity.js';

/** Enough for any real shortlist, and few enough to compare the trustees of every pair. */
export const MAX_SHORTLIST = 30;

/** Facts about the charity itself. Fit is worked out again for whichever charity is searching. */
export type ShortlistPeer = Pick<
	PeerMatch,
	| 'id'
	| 'name'
	| 'number'
	| 'purpose'
	| 'income'
	| 'sizeBand'
	| 'postcode'
	| 'lat'
	| 'lng'
	| 'area'
	| 'href'
	| 'website'
	| 'whoHelps'
	| 'whatDoes'
	| 'accountsTo'
	| 'warning'
> & {
	/** Null on a shortlist saved before the app kept the date of the register. */
	asOf: string | null;
};

export type SavedWorkspace = {
	id: string;
	name: string;
	savedAt: string;
	/** Search string, without the leading question mark. */
	query: string;
	shortlist: ShortlistPeer[];
};

export function toShortlistPeer(peer: ShortlistPeer): ShortlistPeer {
	return {
		id: peer.id,
		name: peer.name,
		number: peer.number,
		purpose: peer.purpose,
		income: peer.income,
		sizeBand: peer.sizeBand,
		postcode: peer.postcode,
		lat: peer.lat,
		lng: peer.lng,
		area: peer.area,
		href: peer.href,
		website: peer.website,
		whoHelps: [...peer.whoHelps],
		whatDoes: [...peer.whatDoes],
		accountsTo: peer.accountsTo,
		warning: peer.warning,
		asOf: peer.asOf
	};
}

const string = (value: unknown) => (typeof value === 'string' ? value : '');
const number = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) ? value : null;
const strings = (value: unknown) =>
	Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const isoDay = (value: unknown) =>
	/^\d{4}-\d{2}-\d{2}$/.test(string(value)) ? string(value) : null;
const webUrl = (value: unknown) => (/^https?:\/\//i.test(string(value)) ? string(value) : null);

export function parseShortlist(raw: unknown): ShortlistPeer[] {
	if (!Array.isArray(raw)) return [];
	const peers = new Map<string, ShortlistPeer>();
	for (const entry of raw) {
		if (!entry || typeof entry !== 'object') continue;
		const p = entry as Record<string, unknown>;
		const href = webUrl(p.href);
		if (!string(p.id) || !string(p.name) || !href) continue;
		peers.set(string(p.id), {
			id: string(p.id),
			name: string(p.name),
			number: string(p.number),
			purpose: string(p.purpose),
			income: number(p.income),
			sizeBand: string(p.sizeBand),
			postcode: string(p.postcode) || null,
			lat: number(p.lat),
			lng: number(p.lng),
			area: string(p.area) || null,
			href,
			website: webUrl(p.website),
			whoHelps: strings(p.whoHelps),
			whatDoes: strings(p.whatDoes),
			accountsTo: isoDay(p.accountsTo),
			warning: string(p.warning) || null,
			asOf: isoDay(p.asOf)
		});
	}
	return [...peers.values()].slice(0, MAX_SHORTLIST);
}

export function parseSavedWorkspaces(raw: unknown): SavedWorkspace[] {
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((entry) => {
		if (!entry || typeof entry !== 'object') return [];
		const w = entry as Record<string, unknown>;
		if (!string(w.id) || !string(w.name) || !Number.isFinite(Date.parse(string(w.savedAt))))
			return [];
		return [
			{
				id: string(w.id),
				name: string(w.name),
				savedAt: string(w.savedAt),
				query: string(w.query),
				shortlist: parseShortlist(w.shortlist)
			}
		];
	});
}
