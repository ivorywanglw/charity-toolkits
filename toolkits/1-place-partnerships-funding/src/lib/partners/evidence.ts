/**
 * Documented links between two charities, from the files served with the app. Funders in common cover
 * all three UK registers. The rest covers London charities on the England and Wales register, so other
 * pairs come back empty instead of guessed.
 */
import {
	commonFunders,
	communityNeed,
	sharedBoroughs,
	sharedTrusteeCount
} from '#lib/place/collaborate/inputs.js';
import { provenance as charitiesProvenance } from '#lib/place/real/charities.js';
import type { Org } from '../collaborate/match.ts';
import { day, plural } from '../format.ts';

type Charity = { id: string; name: string; number: string };

export type PairEvidence = {
	need: Org['need'];
	boroughs: string | null;
	funders: string | null;
};

const settled = async <T>(work: Promise<T>): Promise<T | null> => {
	try {
		return await work;
	} catch {
		return null;
	}
};

export async function pairEvidence(you: Charity, peer: Charity): Promise<PairEvidence> {
	const london = you.id.startsWith('ew/') && peer.id.startsWith('ew/');
	const [need, boroughs, funders] = await Promise.all([
		london ? settled(communityNeed(you, peer)) : null,
		london ? settled(sharedBoroughs(you, peer)) : null,
		settled(commonFunders(you, peer))
	]);
	return {
		// The first line of evidence explains the method, which the page says once.
		need: need && { ...need, evidence: need.evidence.slice(1) },
		boroughs: boroughs?.evidence ?? null,
		funders: funders?.funders.length ? funders.evidence : null
	};
}

/** Trustees two charities had in common on the date of our copy: by the register's own trustee ID, or by name. */
export type TrusteeLink = { a: string; b: string; count: number; sameName: number };

export type TrusteeCheck = {
	/** The date of the register that the counts were made from. */
	asOf: string;
	/** Charities that our counts cover. The rest were not compared, which is not the same as none. */
	compared: string[];
	links: TrusteeLink[];
};

/** Reads counts made in advance from the Charity Commission's data. Nothing here ever holds a name. */
export async function compareTrustees(charities: Charity[]): Promise<TrusteeCheck> {
	const covered = charities.filter((c) => c.id.startsWith('ew/'));
	const pairs = covered.flatMap((a, i) => covered.slice(i + 1).map((b) => [a, b] as const));
	const [provenance, ...facts] = await Promise.all([
		charitiesProvenance(),
		...pairs.map(([a, b]) => sharedTrusteeCount(a, b))
	]);
	const compared = new Set<string>();
	const links: TrusteeLink[] = [];
	for (const [i, [a, b]] of pairs.entries()) {
		const found = facts[i];
		if (!found) continue;
		compared.add(a.id).add(b.id);
		const count = found.find((f) => f.method === 'trustee_id')?.count ?? 0;
		const sameName = found.find((f) => f.method === 'name_match')?.count ?? 0;
		if (count + sameName) links.push({ a: a.id, b: b.id, count, sameName });
	}
	const asOf = provenance.find((p) => p.source_id.startsWith('ccew-shared-trustees'))!.as_of;
	return { asOf, compared: [...compared], links };
}

export function describeLink({ count, sameName }: Pick<TrusteeLink, 'count' | 'sameName'>): string {
	const names = `${plural(sameName, count ? 'more person' : 'person', count ? 'more people' : 'people')} with the same name, who may not be the same person`;
	return [count ? plural(count, 'trustee') : '', sameName ? names : '']
		.filter(Boolean)
		.join(', and ');
}

/** The comparison for one charity, in a sentence for the spreadsheet. */
export function trusteeNote(
	id: string,
	check: TrusteeCheck | null,
	names: Map<string, string>
): string {
	if (!check?.compared.includes(id)) return 'Not compared';
	const links = check.links
		.filter((l) => l.a === id || l.b === id)
		.map(
			(l) => `${describeLink(l)}, with ${names.get(l.a === id ? l.b : l.a) ?? 'another charity'}`
		);
	return `${links.join('; ') || 'None found'} (${day(check.asOf)})`;
}

/** Where the regulator lists a charity's trustees. */
export const trusteePage = (charity: { id: string; href: string }) =>
	charity.id.startsWith('ew/') ? `${charity.href}/trustees` : charity.href;
