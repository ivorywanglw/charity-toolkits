import { formatDate } from '../reviews/dates.js';
import { personalDataIn } from './personal-data.js';
import { isWebAddress } from '../ui/text.js';
import type { Item } from './types.js';

/** A web address can hold an @ or a long number without being anybody's contact details. */
export const contactIn = (location: string) =>
	isWebAddress(location) ? null : personalDataIn(location);

/**
 * Holds what comes from a file to the rules of the forms. Returns the entry without what they
 * would refuse, and a note on each change for the person to read.
 */
export function cleanItem(item: Item, today: string): { item: Item; notes: string[] } {
	const notes: string[] = [];
	const clean = { ...item, history: item.history.filter(({ on }) => on <= today) };
	if (clean.lastReviewedOn && clean.lastReviewedOn > today) {
		const latest =
			clean.history
				.map(({ on }) => on)
				.sort()
				.at(-1) ?? null;
		notes.push(
			latest
				? `the last review is in the future, so we used the latest one recorded, ${formatDate(latest)}.`
				: 'the last review is in the future, so its date was left blank.'
		);
		clean.lastReviewedOn = latest;
	}
	const future = item.history.length - clean.history.length;
	if (future > 0) notes.push(`recorded reviews dated in the future were left out: ${future}.`);
	const inOwner = personalDataIn(item.ownerRole);
	if (inOwner) {
		notes.push(`the owner looks like ${inOwner}, so it was left blank. Use a role.`);
		clean.ownerRole = '';
	}
	const inSays = personalDataIn(item.says);
	if (inSays) {
		notes.push(`what it says holds ${inSays}, so it was left blank.`);
		clean.says = '';
	}
	const inTitle = personalDataIn(item.title);
	if (inTitle) notes.push(`the title holds ${inTitle}. Please change it.`);
	const inLocation = contactIn(item.location);
	if (inLocation) notes.push(`where it is kept holds ${inLocation}. Please change it.`);
	return { item: clean, notes };
}
