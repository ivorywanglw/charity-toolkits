import type { Item } from '#lib/charity/types.js';

export const TODAY = '2026-12-25';

export function item(over: Partial<Item> = {}): Item {
	return {
		id: 'a',
		kind: 'policy',
		title: 'Safeguarding policy',
		topicId: 'safeguarding',
		says: 'Tell the lead the same day.',
		ownerRole: 'Safeguarding lead',
		location: 'Shared drive',
		lastReviewedOn: '2026-06-01',
		reviewEveryMonths: 12,
		effort: 1,
		plannedMonth: null,
		onInductionPage: true,
		history: [],
		...over
	};
}
