/** An invented charity, so that people can see the tool filled in before they type anything. */
import { addMonths, addMonthsToMonth, monthOf } from '../reviews/dates.js';
import { EMPTY_LOG } from './exchange-log.js';
import type { SavedCharity } from './parse.js';
import type { Item } from './types.js';

export const EXAMPLE_NAME = 'Riverbank Community Kitchen (example)';

type Seed = Pick<Item, 'title' | 'kind' | 'topicId' | 'says' | 'ownerRole' | 'effort'> & {
	/** Months before today, or null when nobody knows. */
	reviewedMonthsAgo: number | null;
	every: number;
};

const SEEDS: Seed[] = [
	{
		title: 'Constitution',
		kind: 'governing-document',
		topicId: 'governing-document',
		says: 'Between 5 and 9 trustees. Four make a quorum. Terms last three years, twice at most.',
		ownerRole: 'Secretary',
		effort: 3,
		reviewedMonthsAgo: 20,
		every: 36
	},
	{
		title: 'Conflicts of interest policy',
		kind: 'policy',
		topicId: 'conflicts',
		says: 'Declare at the start of every meeting. A conflicted trustee leaves the room for that item.',
		ownerRole: 'Chair',
		effort: 1,
		reviewedMonthsAgo: 11,
		every: 12
	},
	{
		title: 'Trustee expenses policy',
		kind: 'policy',
		topicId: 'trustee-payments',
		says: 'Travel and childcare are covered with a receipt. The treasurer approves claims.',
		ownerRole: 'Treasurer',
		effort: 1,
		reviewedMonthsAgo: 30,
		every: 24
	},
	{
		title: 'Financial controls policy',
		kind: 'policy',
		topicId: 'money',
		says: 'Two people approve every payment. The board approves anything over £1,000.',
		ownerRole: 'Treasurer',
		effort: 2,
		reviewedMonthsAgo: 7,
		every: 12
	},
	{
		title: 'Hold three months’ running costs in reserve',
		kind: 'decision',
		topicId: 'money',
		says: 'Agreed after a grant ended early. Look again when the lease is renewed.',
		ownerRole: 'Treasurer',
		effort: 1,
		reviewedMonthsAgo: 7,
		every: 12
	},
	{
		title: 'Safeguarding policy',
		kind: 'policy',
		topicId: 'safeguarding',
		says: 'Tell the safeguarding lead the same day. Never look into a concern yourself.',
		ownerRole: 'Safeguarding lead',
		effort: 3,
		reviewedMonthsAgo: 14,
		every: 12
	},
	{
		title: 'Data protection policy',
		kind: 'policy',
		topicId: 'data-and-cyber',
		says: 'Guest lists are deleted after six months. Report a lost device to the secretary at once.',
		ownerRole: 'Secretary',
		effort: 2,
		reviewedMonthsAgo: 7,
		every: 12
	},
	{
		title: 'Risk register',
		kind: 'policy',
		topicId: 'risk',
		says: 'The board reads the five biggest risks at every other meeting.',
		ownerRole: 'Chair',
		effort: 2,
		reviewedMonthsAgo: 7,
		every: 12
	},
	{
		title: 'Volunteer handbook',
		kind: 'resource',
		topicId: 'people',
		says: 'What volunteers need to know before their first shift.',
		ownerRole: 'Volunteer coordinator',
		effort: 2,
		reviewedMonthsAgo: null,
		every: 12
	}
];

export function exampleCharity(today: string): SavedCharity {
	return {
		profile: {
			name: EXAMPLE_NAME,
			number: '',
			purposes:
				'To relieve hunger and loneliness among people living in Riverbank by cooking and sharing meals.',
			structure: 'cio',
			registered: true,
			incomeBand: 'over-25k'
		},
		monthlyCapacity: 3,
		items: SEEDS.map(({ reviewedMonthsAgo, every, ...seed }, index) => ({
			...seed,
			id: `example-${index + 1}`,
			location: 'Shared drive, Policies folder',
			lastReviewedOn: reviewedMonthsAgo === null ? null : addMonths(today, -reviewedMonthsAgo),
			reviewEveryMonths: every,
			// One review already has a month, to show what a chosen plan looks like.
			plannedMonth:
				seed.title === 'Safeguarding policy' ? addMonthsToMonth(monthOf(today), 1) : null,
			onInductionPage: seed.kind !== 'resource',
			history: []
		})),
		exportLog: structuredClone(EMPTY_LOG)
	};
}
