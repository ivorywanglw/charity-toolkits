/**
 * Who has funded which charity in the last five years, for the whole UK, read from the static files
 * in `static/funding/`. That folder's README.md gives the sources, licences and gaps.
 *
 * An award shows what a funder has done. It never shows that a funder is open. No award here does
 * not mean that a charity has no funders, because not every funder publishes.
 *
 * Every function takes an optional `fetchFn` (pass SvelteKit's `fetch` in a load function). Nothing
 * is fetched at import time. Each file is kept in memory; a failed request is not.
 */
import { parseOrgId } from 'identifiers';
import type { Provenance } from '../types.js';

const BASE = '/funding';
const REGISTERS = ['GB-CHC', 'GB-SC', 'GB-NIC'];

/** One funder's awards to one charity in the last five years. */
export type FunderLink = {
	funderId: string;
	/** Null only when the funder is not in funders.json. */
	funderName: string | null;
	grants: number;
	amountGbp: number;
	lastYear: number;
};

/** What the award data and the register say about a funder. Null means not known. */
export type FunderFacts = {
	id: string;
	name: string;
	/** The middle half of its awards to charities, in pounds. Null when there are fewer than five. */
	typical_award: { low: number; middle: number; high: number } | null;
	/** Null when the funder is not a charity in England and Wales. */
	register: {
		status: 'registered' | 'removed';
		removed_on: string | null;
		/** The identifier of a charity of the same name that is registered now. */
		same_name_now_registered: string | null;
		insolvent: boolean;
		in_administration: boolean;
		/** The funder's own words, when they say that it takes no unsolicited requests. */
		says_no_unsolicited_requests: string | null;
	} | null;
};

export type FunderSide = { grants: number; amountGbp: number };

/** A funder with awards to both charities. */
export type SharedFunder = {
	funderId: string;
	funderName: string | null;
	a: FunderSide;
	b: FunderSide;
	/** a + b, for ranking. */
	grants: number;
	amountGbp: number;
};

/** The first and last award date covered. */
export type AwardWindow = { start: string; end: string };

type Table<Row> = { columns: string[]; rows: Row[] };
type Shard = { columns: string[]; recipients: Record<string, (string | number)[][]> };

const cache = new Map<string, Promise<unknown>>();

/** Forget the files already read (tests, or after a data refresh). */
export function clearFundersCache(): void {
	cache.clear();
}

function load<T>(path: string, fetchFn: typeof fetch): Promise<T> {
	let pending = cache.get(path) as Promise<T> | undefined;
	if (!pending) {
		pending = fetchFn(`${BASE}/${path}`).then(async (response) => {
			if (!response.ok) throw new Error(`Award data ${path}: HTTP ${response.status}`);
			return (await response.json()) as T;
		});
		cache.set(path, pending);
		pending.catch(() => {
			if (cache.get(path) === pending) cache.delete(path);
		});
	}
	return pending;
}

/** The registered charity number in `GB-CHC-<n>` or a bare `<n>`, or null when it is not one. */
export function charityNumber(charityId: string): number | null {
	const match = /^(?:GB-CHC-)?0*([1-9][0-9]{0,7})$/i.exec(charityId.trim());
	return match ? Number(match[1]) : null;
}

/**
 * The identifier that award records use, from an organisation ID or a charity's own number. A bare
 * number must come from a charity register: SC and six digits is Scottish, six digits from 100000
 * is Northern Irish, and anything else is from England and Wales. Null when it is not a charity.
 */
export function awardId(charity: string): string | null {
	const text = charity.trim().toUpperCase();
	const register = /^SC\d{6}$/.test(text)
		? 'GB-SC-'
		: /^(NIC)?1\d{5}$/.test(text)
			? 'GB-NIC-'
			: 'GB-CHC-';
	const parsed = parseOrgId(/^(SC|NIC)?\d+$/.test(text) ? register + text : text);
	const id = parsed.part_of ?? parsed.id;
	return id && REGISTERS.includes(parsed.scheme ?? '') ? id : null;
}

/** The file a charity's links are in: the last two digits of its identifier. */
export const shardKey = (id: string): string => id.replace(/\D/g, '').slice(-2);

export async function awardWindow(fetchFn: typeof fetch = fetch): Promise<AwardWindow> {
	return (await load<{ window: AwardWindow }>('index.json', fetchFn)).window;
}

/** Facts about every funder with a recent award to a charity, by identifier. */
export async function funderFacts(
	fetchFn: typeof fetch = fetch
): Promise<Map<string, FunderFacts>> {
	return new Map((await load<FunderFacts[]>('funders.json', fetchFn)).map((f) => [f.id, f]));
}

/** Null when this is not a charity's identifier, and [] when there is no award to it. */
export async function getFunders(
	charity: string,
	fetchFn: typeof fetch = fetch
): Promise<FunderLink[] | null> {
	const id = awardId(charity);
	if (!id) return null;
	const [shard, facts] = await Promise.all([
		load<Shard>(`links/${shardKey(id)}.json`, fetchFn),
		funderFacts(fetchFn)
	]);
	const at = (column: string) => {
		const i = shard.columns.indexOf(column);
		if (i < 0) throw new Error(`Award links have no ${column} column`);
		return i;
	};
	const [funder, grants, amount, year] = ['funder_id', 'awards_5y', 'gbp_5y', 'last_year'].map(at);
	return (Object.hasOwn(shard.recipients, id) ? shard.recipients[id] : []).map((row) => ({
		funderId: String(row[funder]),
		funderName: facts.get(String(row[funder]))?.name ?? null,
		grants: Number(row[grants]),
		amountGbp: Number(row[amount]),
		lastYear: Number(row[year])
	}));
}

/**
 * Funders with awards to both charities. Ranked by combined grants, then amount, then funder.
 * Returns null when either is not a charity's identifier.
 */
export async function commonFunders(
	a: string,
	b: string,
	fetchFn: typeof fetch = fetch
): Promise<SharedFunder[] | null> {
	const [left, right] = await Promise.all([getFunders(a, fetchFn), getFunders(b, fetchFn)]);
	if (left === null || right === null) return null;
	const byId = new Map(right.map((link) => [link.funderId, link]));
	const side = ({ grants, amountGbp }: FunderLink): FunderSide => ({ grants, amountGbp });
	return left
		.flatMap((link) => {
			const other = byId.get(link.funderId);
			if (!other) return [];
			return {
				funderId: link.funderId,
				funderName: link.funderName,
				a: side(link),
				b: side(other),
				grants: link.grants + other.grants,
				amountGbp: link.amountGbp + other.amountGbp
			};
		})
		.sort(
			(x, y) =>
				y.grants - x.grants ||
				y.amountGbp - x.amountGbp ||
				(x.funderId < y.funderId ? -1 : x.funderId > y.funderId ? 1 : 0)
		);
}

/** How many publishers' own licences apply to the awards. */
export async function publisherCount(fetchFn: typeof fetch = fetch): Promise<number> {
	const { columns, rows } = await load<Table<unknown[]>>('licences.json', fetchFn);
	return new Set(rows.map((row) => row[columns.indexOf('publisher')])).size;
}

/** Sources and licences for everything this module returns. */
export function provenance(fetchFn: typeof fetch = fetch): Promise<Provenance[]> {
	return load<Provenance[]>('provenance.json', fetchFn);
}
