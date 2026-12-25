import supportData from '#data/support-dates.json';
import data from '#data/tech-library.json';

export type FunctionId =
	| 'email'
	| 'documents'
	| 'files'
	| 'video'
	| 'chat'
	| 'newsletter'
	| 'crm'
	| 'casework'
	| 'accounts'
	| 'forms'
	| 'design'
	| 'tasks'
	| 'events'
	| 'website'
	| 'passwords'
	| 'antivirus'
	| 'ai'
	| 'other';

export interface CharityOffer {
	/** confirmed: the seller's page states it. ask: a scheme exists but details are not published. */
	status: 'confirmed' | 'ask' | 'none-found';
	summary: string;
	url: string;
	/** ISO date of the copy of the seller's page that was read. */
	checked: string;
	/** not-named: the page does not say whether the UK is covered. */
	uk: 'named' | 'not-named' | 'excluded';
	/** Kinds of organisation the page rules out. A kind that is missing has not been cleared. */
	notFor: string[];
	/** The seller's income limit, in US dollars. */
	maxBudgetUsd: number | null;
	provedBy: 'goodstack' | 'techsoup' | 'seller' | null;
}

export interface LibraryTool {
	id: string;
	name: string;
	aliases: string[];
	/** The main job people buy it for. */
	job: FunctionId;
	/** Other jobs it usually covers. Plans differ, so treat this as a prompt to check. */
	alsoIncludes: FunctionId[];
	/** Null means nobody has looked yet. */
	charityOffer: CharityOffer | null;
}

/** What one charity says about a tool it uses. The library has none yet: see docs/tech-library.md. */
export interface PeerReport {
	tool: string;
	incomeBand: 'under-10k' | '10k-100k' | '100k-1m' | '1m-10m' | 'over-10m';
	yearlySpendBand: 'free' | 'under-100' | '100-500' | '500-2000' | 'over-2000';
	discountFrom: string | null;
	dataStoredIn: string | null;
	goodFor: string;
	watchOutFor: string;
	reported: string;
}

export interface TechLibrary {
	format: 'charity-tech-library/0.1';
	updated: string;
	functions: { id: FunctionId; label: string }[];
	tools: LibraryTool[];
	peerReports: PeerReport[];
}

export const library = data as TechLibrary;

const labels = new Map<string, string>(library.functions.map((f) => [f.id, f.label]));

export function isFunctionId(value: unknown): value is FunctionId {
	return typeof value === 'string' && labels.has(value);
}

export function functionLabel(id: FunctionId): string {
	return labels.get(id)!;
}

/** Ignores case, spaces and punctuation, so "Mail Chimp" and "mailchimp" match. */
function normalise(name: string): string {
	return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const byName = new Map(
	library.tools.flatMap((tool) =>
		[tool.name, ...tool.aliases].map((name) => [normalise(name), tool] as const),
	),
);

/** Words that describe a plan, a quantity or a billing period and not a different product. */
const PLAN_WORDS = new Set(
	(
		'annual annually yearly monthly month year subscription subscriptions licence licences license ' +
		'licenses plan user users seat seats account accounts renewal pro plus premium standard basic ' +
		'starter business enterprise essentials advanced professional team teams free nonprofit ' +
		'nonprofits charity charities home and for'
	).split(' '),
);

function isPlanWord(word: string): boolean {
	return (
		PLAN_WORDS.has(word) || /^(19|20)\d\d$/.test(word) || /^(x\d+|\d+x|e[135]|f[13])$/.test(word)
	);
}

/**
 * Finds the tool a charity typed: the exact name first, then the name with plan, quantity, year
 * and billing words taken off the end. It never matches on the first word alone, because "Sage 200"
 * is not "Sage Accounting".
 */
export function findTool(name: string): LibraryTool | undefined {
	const exact = byName.get(normalise(name));
	if (exact) return exact;
	const words = name
		.toLowerCase()
		.split(/[^a-z0-9.']+/)
		.filter(Boolean);
	for (let end = words.length; end > 0; end -= 1) {
		const found = byName.get(normalise(words.slice(0, end).join('')));
		if (found) return found;
		const word = words[end - 1]!;
		// "12 users", but not "Sage 200".
		const isCount = /^\d+$/.test(word) && /^(user|seat|licen[cs]e)s?$/.test(words[end] ?? '');
		if (!isPlanWord(word) && !isCount) return undefined;
	}
	return undefined;
}

/** True when two entries are the same name, give or take case, spaces and punctuation. */
export function sameName(a: string, b: string): boolean {
	return normalise(a) === normalise(b);
}

export interface SupportDate {
	id: string;
	name: string;
	/** Every one of these must be in what the charity typed, and none of `unlessWords`. */
	words: string[];
	unlessWords: string[];
	/** ISO date the maker stops free security updates. */
	supportEnds: string;
	/** ISO date paid security updates stop, where the maker sells them. */
	paidUpdatesUntil: string | null;
	note: string | null;
	url: string;
	checked: string;
}

const supportDates: SupportDate[] = supportData.products;

/** The same rule as `findSupport` in data/scripts/check-data.mjs, which tests the data. */
export function findSupport(name: string): SupportDate | undefined {
	const typed = new Set(name.toLowerCase().split(/[^a-z0-9.]+/));
	return supportDates
		.filter(({ words }) => words.every((word) => typed.has(word)))
		.filter(({ unlessWords }) => !unlessWords.some((word) => typed.has(word)))
		.sort((a, b) => b.words.length - a.words.length)[0];
}
