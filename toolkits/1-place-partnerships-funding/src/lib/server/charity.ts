/** Finds a charity by number, and others like it, on the registers in the app's own database. */
import { parseOrgId, readCharityNumber } from 'identifiers';
import { RADIUS_OPTIONS, incomeBand, type MapPoint } from '#lib/data/peers.js';
import { day } from '#lib/format.js';
import { SCHEMES } from '#lib/funding/identifiers.js';
import {
	inferTags,
	scorePeer,
	searchWords,
	sharedWords,
	sortPeers,
	tellingWords,
	type PeerScore
} from '#lib/matching/peer-score.js';
import { normaliseText } from '#lib/matching/terms.js';
import {
	REGISTERS,
	activeRegister,
	findCharity,
	searchRegister,
	type ActiveRegister,
	type Register,
	type RegisterCharity,
	type RegisterSearch
} from './register.ts';

export type { MapPoint };

/** What the register says about the charity that is searching. */
export type LiveCharity = Pick<
	RegisterCharity,
	| 'id'
	| 'name'
	| 'number'
	| 'status'
	| 'income'
	| 'accountsTo'
	| 'website'
	| 'postcode'
	| 'area'
	| 'lat'
	| 'lng'
	| 'href'
	| 'asOf'
> & { registerName: string; description: string; tags: string[] };

export type PeerMatch = Pick<
	RegisterCharity,
	| 'id'
	| 'name'
	| 'number'
	| 'warning'
	| 'income'
	| 'accountsTo'
	| 'website'
	| 'postcode'
	| 'area'
	| 'lat'
	| 'lng'
	| 'href'
	| 'asOf'
	| 'whoHelps'
	| 'whatDoes'
> & {
	purpose: string;
	tags: string[];
	sharedTags: string[];
	/** The searcher's own words found in this charity's description. */
	sharedWords: string[];
	sizeBand: string;
	distanceKm: number | null;
	distanceMiles: number | null;
	score: PeerScore;
};

export type GeoPoint = {
	lat: number;
	lng: number;
	postcode?: string;
	adminDistrict?: string | null;
	region?: string | null;
	/** England, Wales, Scotland or Northern Ireland. */
	country?: string | null;
};

export type PeerSearchInput = {
	q?: string;
	number?: string;
	postcode?: string;
	radius?: number;
	incomeMin?: number | null;
	incomeMax?: number | null;
	country?: Register;
	hasWebsite?: boolean;
	hasAccounts?: boolean;
	registeredAfter?: number | null;
	sort?: 'match' | 'distance' | 'income';
	excludeSchoolPta?: boolean;
	/** How many scored peers to return (10–28). */
	limit?: number;
};

/**
 * School funds, parent groups and pre-schools are on the register but are rarely useful to a service
 * charity. The name decides. A purpose decides only for a parent group, because many good matches
 * mention a school that they work with.
 */
const SCHOOL_NAME =
	/\b(?:p\.?\s*t\.?\s*a\.?|parent[- ]?teacher|parents['’]? (?:and|&) teachers?|parents? and school association|friends of .{0,60}\bschool\b|school (?:pta|association|fund|friends)|pre[- ]?school|preschool|nursery school|infant school|junior school|primary school|secondary school|high school|grammar school|school governors|governors of .{0,60}\bschool\b|playgroup association|parent association|academy (?:trust|school)|free school)\b/i;
const PARENT_GROUP =
	/\b(?:p\.?\s*t\.?\s*[af]\.?|parent[- ]?teacher|parents['’]? (?:and|&) teachers?)\b/i;

export function isSchoolOrPtaNoise(name: string, about?: string | null) {
	return (
		SCHOOL_NAME.test(name) ||
		PARENT_GROUP.test(about ?? '') ||
		(/^(?:the )?friends of\b/i.test(name) && /\bschool\b/i.test(about ?? ''))
	);
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 8000) {
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), ms);
	try {
		const headers = new Headers(init.headers);
		if (!headers.has('user-agent')) {
			headers.set('user-agent', 'open-data-client/0.1');
		}
		return await fetch(url, { ...init, headers, signal: ctrl.signal });
	} finally {
		clearTimeout(timer);
	}
}

export async function geocode(postcode: string): Promise<GeoPoint | null> {
	const clean = postcode.replace(/\s+/g, '');
	try {
		const res = await fetchWithTimeout(
			`https://api.postcodes.io/postcodes/${encodeURIComponent(clean)}`,
			{},
			4000
		);
		if (!res.ok) return null;
		const data = (await res.json()) as {
			result?: {
				latitude: number;
				longitude: number;
				postcode?: string;
				admin_district?: string | null;
				region?: string | null;
				country?: string | null;
			};
		};
		if (!data.result) return null;
		return {
			lat: data.result.latitude,
			lng: data.result.longitude,
			postcode: data.result.postcode,
			adminDistrict: data.result.admin_district ?? null,
			region: data.result.region ?? null,
			country: data.result.country ?? null
		};
	} catch {
		return null;
	}
}

export type PeerSearch = {
	focus: LiveCharity | null;
	peers: PeerMatch[];
	origin: GeoPoint | null;
	mapPoints: MapPoint[];
	tagsUsed: string[];
	totalCount: number;
	/** Set when the chosen order covers only this many of the closest matches. */
	orderedAmong: number | null;
	/** The register that was searched, and the date of our copy. Null when there is no copy. */
	source: { name: string; regulator: string; asOf: string } | null;
	searchError: string | null;
};

/** A number that cannot belong to the chosen register is looked up in the one whose numbers look like it. */
function readNumber(
	typed: string,
	chosen: Register
): { register: Register; number: string } | null {
	// Scotland comes last, because any six digits could be a Scottish number typed without its SC.
	for (const assumed of [chosen, 'ew', 'ni', 'sc'] as const) {
		// The second reading also takes numbers that Settings doubts, because the search shows what it finds.
		const { id, scheme, part_of } = parseOrgId(
			readCharityNumber(typed, SCHEMES[assumed]).id ?? `${SCHEMES[assumed]}-${typed}`
		);
		const register = (Object.keys(SCHEMES) as Register[]).find((r) => SCHEMES[r] === scheme);
		if (id && register)
			return { register, number: (part_of ?? id).slice(SCHEMES[register].length + 1) };
	}
	return null;
}

const describe = (charity: RegisterCharity) =>
	charity.purpose ?? [...charity.whatDoes, ...charity.whoHelps, ...charity.howWorks].join(' · ');

/** More than anyone is shown, because the closest match for the words is not always the best partner. */
const CANDIDATES = 100;

/** Charities with every word first. When those run short, charities with any of the words follow. */
async function search(
	db: D1Database,
	active: ActiveRegister,
	wanted: Omit<RegisterSearch, 'match' | 'limit'>,
	enough: number
) {
	const ask = (match: 'all' | 'any') =>
		searchRegister(db, active, { ...wanted, match, limit: CANDIDATES });
	const strict = await ask('all');
	if (strict.total >= enough || wanted.words.length < 2) return strict;
	const wide = await ask('any');
	const first = new Set(strict.charities.map((c) => c.id));
	return {
		charities: [...strict.charities, ...wide.charities.filter((c) => !first.has(c.id))],
		total: wide.total
	};
}

function toPeer(
	charity: RegisterCharity,
	you: { text: string; tags: string[]; income: number | null }
): PeerMatch {
	const {
		id,
		name,
		number,
		warning,
		income,
		accountsTo,
		website,
		postcode,
		area,
		lat,
		lng,
		href,
		asOf
	} = charity;
	const purpose = describe(charity);
	const text = [name, purpose, ...charity.whatDoes, ...charity.whoHelps].join(' ');
	const tags = inferTags(text);
	const miles = charity.miles === null ? null : Math.round(charity.miles * 10) / 10;
	return {
		id,
		name,
		number,
		warning,
		income,
		accountsTo,
		website,
		postcode,
		area,
		lat,
		lng,
		href,
		asOf,
		whoHelps: charity.whoHelps,
		whatDoes: charity.whatDoes,
		purpose,
		tags,
		sharedTags: tags.filter((tag) => you.tags.includes(tag)),
		sharedWords: sharedWords(you.text, text),
		sizeBand: income === null ? 'Unknown size' : incomeBand(income),
		distanceMiles: miles,
		distanceKm: miles === null ? null : Math.round(miles * 1.60934 * 10) / 10,
		score: scorePeer({
			focusText: you.text,
			// A name alone does not say what a charity does.
			peerText: purpose ? text : '',
			focusIncome: you.income,
			peerIncome: income,
			distanceMiles: miles
		})
	};
}

export async function findPeers(
	input: PeerSearchInput,
	db: D1Database | undefined
): Promise<PeerSearch> {
	const country = input.country ?? 'ew';
	const radius = RADIUS_OPTIONS.includes(input.radius as (typeof RADIUS_OPTIONS)[number])
		? input.radius!
		: 5;
	const peerLimit = Math.min(28, Math.max(10, Math.round(input.limit ?? 20)));

	const active = await activeRegister(db);
	const held = active?.registers[country];
	const asked = input.number ? readNumber(input.number, country) : null;
	const found =
		active && asked ? await findCharity(db!, active, asked.register, asked.number) : null;
	const text = found ? describe(found) : '';
	const focus: LiveCharity | null = found && {
		...found,
		registerName: REGISTERS[found.register].name,
		description: text,
		tags: inferTags([found.name, text, ...found.whoHelps].join(' '))
	};

	const purposeText = (input.q || focus?.description || focus?.name || '').trim();
	const tags = [...new Set([...(focus?.tags ?? []), ...inferTags(purposeText)])];
	const postcode = (input.postcode || focus?.postcode || '').trim();
	const origin =
		(postcode ? await geocode(postcode) : null) ??
		(focus && !input.postcode && focus.lat !== null && focus.lng !== null
			? {
					lat: focus.lat,
					lng: focus.lng,
					postcode: focus.postcode ?? undefined,
					adminDistrict: focus.area
				}
			: null);

	const typed = input.q?.trim() || (focus?.description ? '' : focus?.name) || '';
	const telling = tellingWords(typed);
	const words = typed
		? telling.length
			? telling
			: normaliseText(typed).split(' ').filter(Boolean)
		: searchWords(focus?.description ?? '');
	// A description shares some word with thousands of charities. The largest of those has little to do
	// with it, so an order other than the closest match covers only the closest ones.
	const loose = !typed && words.length > 0;
	const sort = input.sort ?? 'match';
	const since = new Date();
	since.setFullYear(since.getFullYear() - (input.registeredAfter ?? 0));
	const { charities, total } =
		active && held
			? await search(
					db!,
					active,
					{
						register: country,
						words,
						// Too few charities there publish a postcode for a distance to leave anyone out.
						near: origin && {
							lat: origin.lat,
							lng: origin.lng,
							miles: country === 'ni' ? null : radius
						},
						incomeMin: input.incomeMin,
						incomeMax: input.incomeMax,
						hasWebsite: input.hasWebsite,
						hasAccounts: input.hasAccounts,
						registeredSince: input.registeredAfter ? since.toISOString().slice(0, 10) : null,
						sort: loose ? 'match' : sort
					},
					peerLimit * 2
				)
			: { charities: [], total: 0 };

	const you = { text: purposeText, tags, income: focus?.income ?? null };
	const peers = sortPeers(
		charities
			.filter((c) => c.id !== focus?.id)
			.filter((c) => input.excludeSchoolPta === false || !isSchoolOrPtaNoise(c.name, c.purpose))
			.map((c) => toPeer(c, you)),
		sort
	).slice(0, peerLimit);

	const mapPoints: MapPoint[] = [];
	if (origin) {
		mapPoints.push({
			id: 'origin',
			kind: 'origin',
			name: origin.adminDistrict
				? `Search centre · ${origin.adminDistrict}`
				: `Postcode · ${origin.postcode ?? postcode}`,
			lat: origin.lat,
			lng: origin.lng,
			postcode: origin.postcode ?? postcode
		});
	}
	if (focus?.lat != null && focus.lng != null) {
		mapPoints.push({
			id: focus.id,
			kind: 'focus',
			name: focus.name,
			lat: focus.lat,
			lng: focus.lng,
			postcode: focus.postcode,
			purpose: focus.description,
			tags: focus.tags,
			number: focus.number,
			href: focus.href
		});
	}
	for (const peer of peers) {
		if (peer.lat == null || peer.lng == null) continue;
		mapPoints.push({
			id: peer.id,
			kind: 'peer',
			name: peer.name,
			lat: peer.lat,
			lng: peer.lng,
			score: peer.score.total ?? undefined,
			distanceKm: peer.distanceKm,
			postcode: peer.postcode,
			purpose: peer.purpose,
			area: peer.area ?? undefined,
			tags: peer.tags,
			sizeBand: peer.sizeBand,
			number: peer.number,
			href: peer.href
		});
	}

	const register = REGISTERS[country];
	const elsewhere =
		origin?.country && !register.countries.some((c) => c === origin.country)
			? origin.country
			: null;
	const missing = active && [asked?.register ?? country, country].find((r) => !active.registers[r]);
	const notices = [
		!active &&
			'This copy of the app has no charity register yet, so it cannot look charities up. The README says how to load the registers.',
		missing &&
			`This copy of the app does not hold ${REGISTERS[missing].name}. Its README says how to load it.`,
		active &&
			input.number &&
			!asked &&
			`${input.number} is not a charity number in any part of the UK, so nothing here uses it. Check the number.`,
		active &&
			asked &&
			!found &&
			!missing &&
			`${upper(REGISTERS[asked.register].name)} has no charity with the number ${input.number}, so nothing here uses it. Check the number, or choose another register under More filters.`,
		found?.status === 'removed' &&
			`${found.name} was removed from ${REGISTERS[found.register].name}${found.removedOn ? ` on ${day(found.removedOn)}` : ''}. If it changed its legal form, it may have a new number.`,
		found?.warning &&
			`${upper(REGISTERS[found.register].name)} says that ${found.name} is ${found.warning}.`,
		elsewhere &&
			`${origin?.postcode ?? postcode} is in ${elsewhere}, but this search covers ${register.name}. You can change the register under More filters.`,
		found &&
			found.register !== country &&
			!elsewhere &&
			`The number ${found.number} belongs to ${REGISTERS[found.register].name}, but this search covers ${register.name}. You can change the register under More filters.`,
		held &&
			input.postcode &&
			!origin &&
			`We could not find the postcode ${input.postcode}${words.length ? ', so these charities come from the whole register' : ''}. Check it and search again.`,
		held &&
			country === 'ni' &&
			origin?.country === 'Northern Ireland' &&
			'Few charities in Northern Ireland publish a postcode, so this search covers all of Northern Ireland and gives a distance only where it can.'
	].filter(Boolean);

	return {
		focus,
		peers,
		origin,
		mapPoints,
		tagsUsed: tags,
		totalCount: total,
		orderedAmong: loose && sort !== 'match' && total > CANDIDATES ? CANDIDATES : null,
		source: held ? { name: register.name, regulator: register.regulator, asOf: held.as_of } : null,
		searchError: notices.join(' ') || null
	};
}

const upper = (text: string) => text[0].toUpperCase() + text.slice(1);
