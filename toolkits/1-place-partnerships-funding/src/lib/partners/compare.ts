/**
 * The partnership fact table: what public records say about each shortlisted charity next to the
 * one searching. Everything here is worked out by fixed rules. Unknown stays unknown.
 */
import { assess, score, type Criterion, type Org } from '../collaborate/match.ts';
import { haversineKm } from '../data/peers.ts';
import { PEER_MAX, purposeScore } from '../matching/peer-score.ts';
import type { ShortlistPeer } from '../workspace/shortlist.ts';

/** The charity searching, or only an issue and a place when no charity number was given. */
export type You = {
	id: string | null;
	name: string;
	number: string;
	text: string;
	income: number | null;
	lat: number | null;
	lng: number | null;
};

export type Comparison = {
	peer: ShortlistPeer;
	miles: number | null;
	/** Their income as a multiple of yours. */
	incomeRatio: number | null;
	criteria: Criterion[];
	/** 0 to 100, or null when too little could be assessed. */
	score: number | null;
	unknown: string[];
};

const MILES_PER_KM = 0.621371;

export function milesApart(
	a: { lat: number | null; lng: number | null },
	b: { lat: number | null; lng: number | null }
): number | null {
	if (a.lat === null || a.lng === null || b.lat === null || b.lng === null) return null;
	const km = haversineKm({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng });
	return Math.round(km * MILES_PER_KM * 10) / 10;
}

export function describePeer(peer: Pick<ShortlistPeer, 'purpose' | 'whoHelps' | 'whatDoes'>) {
	return [peer.purpose, ...peer.whoHelps, ...peer.whatDoes].join('. ').trim();
}

export function compare(you: You, peer: ShortlistPeer, need?: Org['need']): Comparison {
	const text = describePeer(peer);
	const purpose = purposeScore(you.text, text);
	const miles = milesApart(you, peer);
	const criteria = assess(
		{ text: you.text },
		{
			text,
			distanceMiles: miles,
			purposeFitPct: purpose === null ? null : Math.round((purpose / PEER_MAX.purpose) * 100),
			need
		}
	);
	const unknown = [
		peer.income === null ? 'income' : '',
		peer.purpose ? '' : 'what they do',
		miles === null ? 'distance' : '',
		peer.whoHelps.length ? '' : 'who they help',
		...criteria.filter((c) => c.value === null && c.key === 'need').map(() => 'local need')
	].filter(Boolean);
	// Being close, or in a needy area, is no reason to partner unless the work itself connects.
	const connected = criteria.some(
		(c) =>
			(c.key === 'mission' || c.key === 'beneficiaries' || c.key === 'complementarity') && c.value
	);
	const total = score(criteria);
	return {
		peer,
		miles,
		incomeRatio: you.income && peer.income !== null ? peer.income / you.income : null,
		criteria,
		score: total !== null && !connected ? 0 : total,
		unknown
	};
}

export function describeRatio(ratio: number | null): string | null {
	if (ratio === null) return null;
	if (ratio === 0) return 'No income reported this year';
	if (ratio >= 0.8 && ratio <= 1.25) return 'About the same as yours';
	const times = ratio > 1 ? ratio : 1 / ratio;
	const text =
		times >= 10
			? Math.round(times).toLocaleString('en-GB')
			: (Math.round(times * 10) / 10).toString();
	return ratio > 1 ? `${text} times yours` : `${text} times smaller than yours`;
}

const cell = (value: string | number | null) => {
	const text = value === null ? '' : String(value);
	// A leading =, +, - or @ would run as a formula when the file is opened in a spreadsheet.
	const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
	return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

export function comparisonCsv(rows: Comparison[], trustees: Record<string, string>): string {
	const header = [
		'Charity',
		'Register number',
		'Register link',
		'Date of register',
		'Website',
		'What they do',
		'Yearly income (GBP)',
		'Income for the year to',
		'Registered postcode',
		'Miles between registered addresses',
		'Fit score (0-100)',
		...(rows[0]?.criteria.map((c) => c.label) ?? []),
		'Trustees in common',
		'Not known'
	];
	const lines = rows.map((row) => [
		row.peer.name,
		row.peer.number,
		row.peer.href,
		row.peer.asOf,
		row.peer.website,
		row.peer.purpose,
		row.peer.income,
		row.peer.income === null ? null : row.peer.accountsTo,
		row.peer.postcode,
		row.miles,
		row.score,
		...row.criteria.map((c) => (c.value === null ? 'Not assessed' : c.value)),
		trustees[row.peer.id] ?? 'Not compared',
		row.unknown.join('; ')
	]);
	return [header, ...lines].map((line) => line.map(cell).join(',')).join('\r\n') + '\r\n';
}
