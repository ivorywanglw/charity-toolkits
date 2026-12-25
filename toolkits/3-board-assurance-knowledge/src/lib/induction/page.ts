import type { CharityData, Item } from '../charity/types.js';
import { reviewStatus } from '../reviews/status.js';
import { TOPICS } from '../rules/topics.js';

/** More than this will not fit on one side of A4. */
export const MAX_ITEMS = 8;
export const MAX_CONTACTS = 6;

export interface InductionItem {
	item: Item;
	/** The trustees must follow it by law. */
	binding: boolean;
	overdue: boolean;
}

export interface InductionPage {
	items: InductionItem[];
	/** Titles that were chosen for the page but do not fit. */
	leftOut: string[];
	/** Roles to ask, most used first. Names are written in by hand. */
	contacts: string[];
	/** So much text that it needs smaller print to stay on one side of A4. */
	dense: boolean;
}

/** Characters of the charity's own text. The end-to-end test prints the page on both sides of it. */
export const DENSE_FROM = 1500;

const topicOrder = new Map(TOPICS.map((topic, index) => [topic.id, index]));

/** Governing documents first, then decisions with the newest first, then policies by topic. */
function compare(a: Item, b: Item): number {
	const rank = { 'governing-document': 0, decision: 1, policy: 2, resource: 3 };
	if (rank[a.kind] !== rank[b.kind]) return rank[a.kind] - rank[b.kind];
	if (a.kind === 'decision') {
		return (b.lastReviewedOn ?? '').localeCompare(a.lastReviewedOn ?? '');
	}
	const order = (item: Item) => topicOrder.get(item.topicId ?? '') ?? TOPICS.length;
	return order(a) - order(b) || a.title.localeCompare(b.title);
}

export function buildInductionPage(data: CharityData, today: string): InductionPage {
	const chosen = data.items.filter((item) => item.onInductionPage).sort(compare);
	const shown = chosen.slice(0, MAX_ITEMS);

	const uses = new Map<string, number>();
	for (const { ownerRole } of data.items) {
		if (ownerRole) uses.set(ownerRole, (uses.get(ownerRole) ?? 0) + 1);
	}
	const contacts = [...uses.entries()]
		.sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
		.slice(0, MAX_CONTACTS)
		.map(([role]) => role);
	const { name, purposes } = data.profile;
	const text = [name, purposes, ...shown.flatMap(({ title, says }) => [title, says]), ...contacts];
	return {
		items: shown.map((item) => ({
			item,
			binding: item.kind === 'governing-document',
			overdue: reviewStatus(item, today) === 'overdue'
		})),
		leftOut: chosen.slice(MAX_ITEMS).map((item) => item.title),
		contacts,
		dense: text.join('').length > DENSE_FROM
	};
}
