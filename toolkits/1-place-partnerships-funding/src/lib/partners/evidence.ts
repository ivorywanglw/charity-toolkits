/**
 * Documented links between two charities, from the files served with the app. Funders in common cover
 * all three UK registers. The rest covers London charities on the England and Wales register, so other
 * pairs come back empty instead of guessed.
 */
import { commonFunders, communityNeed, sharedBoroughs, sharedTrusteeCount } from '#lib/place/collaborate/inputs.js';
import type { Org } from '../collaborate/match.ts';
import type { BoardOverlap } from '../trustees.ts';

type Charity = { id: string; name: string; number: string };

export type PairEvidence = {
	need: Org['need'];
	/** Counts from the register's own trustee IDs or a name match. Null when not in the extract. */
	trustees: string | null;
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
	const [need, trustees, boroughs, funders] = await Promise.all([
		london ? settled(communityNeed(you, peer)) : null,
		london ? settled(sharedTrusteeCount(you, peer)) : null,
		london ? settled(sharedBoroughs(you, peer)) : null,
		settled(commonFunders(you, peer))
	]);
	return {
		// The first line of evidence explains the method, which the page says once.
		need: need && { ...need, evidence: need.evidence.slice(1) },
		trustees: trustees?.length ? trustees.map((t) => t.evidence).join(' ') : null,
		boroughs: boroughs?.evidence ?? null,
		funders: funders?.funders.length ? funders.evidence : null
	};
}

export type Governance = { overlaps: BoardOverlap[]; unread: string[] };

/** What the trustee comparison found for one charity, in a sentence. Null when it was not checked. */
export function trusteeNote(id: string, found: Governance | null, names: Map<string, string>): string | null {
	if (!found || found.unread.includes(id)) return null;
	const links = found.overlaps
		.filter((o) => o.count > 0 && (o.a === id || o.b === id))
		.map((o) => `${o.count} with ${names.get(o.a === id ? o.b : o.a) ?? 'another charity'}`);
	return links.join('; ') || 'None found';
}

/** Counts of trustees that charities may share, compared on the server so names never arrive here. */
export async function sharedGovernance(ids: string[], signal: AbortSignal): Promise<Governance> {
	const query = new URLSearchParams(ids.map((id) => ['id', id]));
	const reply = await fetch(`/api/governance?${query}`, { signal });
	if (!reply.ok) throw new Error('The registers could not be compared.');
	return (await reply.json()) as Governance;
}
