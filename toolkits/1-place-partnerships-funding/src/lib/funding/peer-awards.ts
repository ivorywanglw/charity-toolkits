/**
 * Who has funded similar charities anywhere in the UK, from the 360Giving extract served with the app.
 * This is evidence of past awards. It never shows that a funder is open or that anyone is eligible.
 */
import { awardId, funderFacts, getFunders, type FunderLink } from '../place/real/funders.js';
import { funderCaution } from './funder-facts.ts';
import { grantOrganisationId } from './identifiers.ts';
import type { PeerEvidence } from './matching.ts';

export type FunderHistory = PeerEvidence & {
	funderName: string;
	grants: number;
	amountGbp: number;
	lastYear: number;
	/** The searching charity has had an award from this funder too. */
	fundedYou: boolean;
	/** Why this funder may be a dead end, from the register. Null when the register gives no reason. */
	caution: string | null;
};

export type PeerAwards = {
	funders: FunderHistory[];
	peersWithAwards: number;
	peersChecked: number;
	/** Peers that could not be read. */
	failed: number;
};

type Charity = { id: string; name: string; number: string };

/** Null when the charity has no number on a UK charity register, so no award can be matched to it. */
const awardIdOf = (charity: Charity) => awardId(grantOrganisationId(charity.id));

export async function peerAwards(
	peers: Charity[],
	you: Charity | null,
	fetchFn: typeof fetch = fetch
): Promise<PeerAwards> {
	const checked = peers.filter((p) => awardIdOf(p) && p.id !== you?.id);
	const read = async (charity: Charity): Promise<FunderLink[] | null> => {
		try {
			return (await getFunders(awardIdOf(charity)!, fetchFn)) ?? [];
		} catch {
			return null;
		}
	};
	const [yours, ...links] = await Promise.all([
		you && awardIdOf(you) ? read(you) : Promise.resolve([]),
		...checked.map(read)
	]);
	const yourFunders = new Set((yours ?? []).map((link) => link.funderId));
	// The links are worth showing even if the register's notes about funders do not load.
	const facts = await funderFacts(fetchFn).catch(() => null);
	const funders = new Map<string, FunderHistory>();
	let peersWithAwards = 0;
	for (const [i, list] of links.entries()) {
		if (list?.length) peersWithAwards++;
		for (const link of list ?? []) {
			let funder = funders.get(link.funderId);
			if (!funder) {
				funder = {
					funderId: link.funderId,
					funderName: link.funderName ?? link.funderId,
					peerCount: 0,
					grants: 0,
					amountGbp: 0,
					lastYear: 0,
					fundedYou: yourFunders.has(link.funderId),
					caution: funderCaution(facts?.get(link.funderId)),
					evidence: []
				};
				funders.set(link.funderId, funder);
			}
			funder.peerCount++;
			funder.grants += link.grants;
			funder.amountGbp += link.amountGbp;
			funder.lastYear = Math.max(funder.lastYear, link.lastYear);
			funder.evidence.push({
				recipientId: checked[i].id,
				recipientName: checked[i].name,
				grants: link.grants,
				amountGbp: link.amountGbp,
				lastYear: link.lastYear
			});
		}
	}
	return {
		funders: [...funders.values()].sort(
			(a, b) =>
				b.peerCount - a.peerCount ||
				b.lastYear - a.lastYear ||
				a.funderName.localeCompare(b.funderName, 'en-GB')
		),
		peersWithAwards,
		peersChecked: checked.length,
		failed: links.filter((l) => l === null).length
	};
}
