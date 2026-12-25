import type { Item } from '../charity/types.js';
import { addMonths, daysBetween } from './dates.js';

export type ReviewStatus = 'overdue' | 'never-reviewed' | 'due-soon' | 'in-date' | 'no-review';

export const DUE_SOON_DAYS = 60;

export const STATUS_LABELS: Record<ReviewStatus, string> = {
	overdue: 'Overdue',
	'never-reviewed': 'No review date recorded',
	'due-soon': 'Due soon',
	'in-date': 'In date',
	'no-review': 'No regular review'
};

type Reviewed = Pick<Item, 'lastReviewedOn' | 'reviewEveryMonths'>;

/**
 * The day by which the item needs its next review, or null if there is none.
 * The rule "last reviewed plus interval" follows alphagov/tech-docs-gem's page review.
 */
export function reviewBy(item: Reviewed): string | null {
	if (item.lastReviewedOn === null || item.reviewEveryMonths === null) return null;
	return addMonths(item.lastReviewedOn, item.reviewEveryMonths);
}

export function reviewStatus(item: Reviewed, today: string): ReviewStatus {
	if (item.reviewEveryMonths === null) return 'no-review';
	const due = reviewBy(item);
	if (due === null) return 'never-reviewed';
	const days = daysBetween(today, due);
	if (days < 0) return 'overdue';
	return days <= DUE_SOON_DAYS ? 'due-soon' : 'in-date';
}
