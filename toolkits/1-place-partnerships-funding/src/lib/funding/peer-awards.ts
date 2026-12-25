/**
 * Who has funded similar charities, from the London 360Giving extract served with the app.
 * This is evidence of past awards. It never shows that a funder is open or that anyone is eligible.
 */
import { charityNumber, getFunders, type FunderLink } from '../place/real/funders.js';
import type { PeerEvidence } from './matching.ts';

export type FunderHistory = PeerEvidence & {
	funderName: string;
	grants: number;
	amountGbp: number;
	lastYear: number;
	/** The searching charity has had an award from this funder too, in any year. */
	fundedYou: boolean;
};

export type PeerAwards = {
	funders: FunderHistory[];
	peersWithAwards: number;
	peersChecked: number;
	/** Peers that could not be read. */
	failed: number;
};

type Charity = { id: string; name: string; number: string };

/** Only the England and Wales register is in the extract. */
const inExtract = (peer: Charity) => peer.id.startsWith('ew/') && charityNumber(peer.number) !== null;

export async function peerAwards(
	peers: Charity[],
	you: Charity | null,
	fetchFn: typeof fetch = fetch
): Promise<PeerAwards> {
	const checked = peers.filter((p) => inExtract(p) && p.id !== you?.id);
	const read = async (charity: Charity): Promise<FunderLink[] | null> => {
		try {
			return (await getFunders(charity.number, fetchFn)) ?? [];
		} catch {
			return null;
		}
	};
	const [yours, ...links] = await Promise.all([
		you && inExtract(you) ? read(you) : Promise.resolve([]),
		...checked.map(read)
	]);
	const yourFunders = new Set((yours ?? []).map((link) => link.funderId));
	const funders = new Map<string, FunderHistory>();
	let peersWithAwards = 0;
	for (const [i, list] of links.entries()) {
		const recent = (list ?? []).filter((link) => link.grants5y > 0);
		if (recent.length) peersWithAwards++;
		for (const link of recent) {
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
					evidence: []
				};
				funders.set(link.funderId, funder);
			}
			funder.peerCount++;
			funder.grants += link.grants5y;
			funder.amountGbp += link.amount5yGbp;
			funder.lastYear = Math.max(funder.lastYear, link.lastYear);
			funder.evidence.push({
				recipientId: checked[i].id,
				recipientName: checked[i].name,
				grants: link.grants5y,
				amountGbp: link.amount5yGbp,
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
