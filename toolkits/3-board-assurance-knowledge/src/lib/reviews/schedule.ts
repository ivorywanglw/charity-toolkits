import type { Item } from '../charity/types.js';
import { addMonthsToMonth, monthOf } from './dates.js';
import { reviewBy, reviewStatus } from './status.js';

export const HORIZON_MONTHS = 12;

/**
 * - `on-time`: in the month it falls due, or earlier.
 * - `catch-up`: already overdue or never reviewed, so in the first month with room.
 * - `late`: every month up to its due date is full.
 */
export type Placement = 'on-time' | 'catch-up' | 'late';

export interface PlannedReview {
	itemId: string;
	month: string;
	placement: Placement;
}

export interface MonthPlan {
	month: string;
	/** Effort that falls in this month if every item waits for its due date. */
	dueEffort: number;
	plannedEffort: number;
	reviews: PlannedReview[];
}

export interface ReviewPlan {
	months: MonthPlan[];
	/** No room in the next twelve months. */
	unplaced: string[];
	/** Due after the next twelve months. */
	later: string[];
}

/**
 * Spreads reviews over the next twelve months so that no month exceeds the capacity.
 *
 * 1. A month that the charity already chose is kept.
 * 2. An item with a future due date goes in its due month, or the nearest earlier month with room.
 *    The latest due dates go first, so early months stay free for items that need them.
 * 3. Overdue items, oldest first, then never-reviewed ones, go in the first month with room.
 * 4. An item that could not make its date goes in the first month with room after it.
 *
 * An item larger than the whole monthly capacity may take an otherwise empty month.
 */
export function planReviews(items: Item[], today: string, capacity: number): ReviewPlan {
	const first = monthOf(today);
	const months: MonthPlan[] = Array.from({ length: HORIZON_MONTHS }, (_, index) => ({
		month: addMonthsToMonth(first, index),
		dueEffort: 0,
		plannedEffort: 0,
		reviews: []
	}));
	const last = addMonthsToMonth(first, HORIZON_MONTHS - 1);
	const plan: ReviewPlan = { months, unplaced: [], later: [] };

	const put = (item: Item, slot: MonthPlan, placement: Placement) => {
		slot.plannedEffort += item.effort;
		slot.reviews.push({ itemId: item.id, month: slot.month, placement });
	};
	const hasRoom = (slot: MonthPlan, item: Item) =>
		slot.plannedEffort === 0 || slot.plannedEffort + item.effort <= capacity;

	const catchUp: Item[] = [];
	const upcoming: { item: Item; dueMonth: string }[] = [];

	for (const item of items) {
		const status = reviewStatus(item, today);
		if (status === 'no-review') continue;
		const due = reviewBy(item);
		const overdue = due === null || status === 'overdue';
		const dueMonth = overdue ? first : monthOf(due);

		const dueSlot = months.find((slot) => slot.month === dueMonth);
		if (dueSlot) dueSlot.dueEffort += item.effort;

		const chosen = months.find((slot) => slot.month === item.plannedMonth);
		if (chosen) {
			put(item, chosen, overdue ? 'catch-up' : chosen.month > dueMonth ? 'late' : 'on-time');
		} else if (overdue) {
			catchUp.push(item);
		} else if (dueMonth > last) {
			plan.later.push(item.id);
		} else {
			upcoming.push({ item, dueMonth });
		}
	}

	const late: { item: Item; dueMonth: string }[] = [];
	upcoming.sort((a, b) => b.dueMonth.localeCompare(a.dueMonth) || b.item.effort - a.item.effort);
	for (const { item, dueMonth } of upcoming) {
		const slot = months.findLast((slot) => slot.month <= dueMonth && hasRoom(slot, item));
		if (slot) put(item, slot, 'on-time');
		else late.push({ item, dueMonth });
	}

	const oldestFirst = (item: Item) => reviewBy(item) ?? '9999';
	catchUp.sort((a, b) => oldestFirst(a).localeCompare(oldestFirst(b)));
	for (const item of catchUp) {
		const slot = months.find((slot) => hasRoom(slot, item));
		if (slot) put(item, slot, 'catch-up');
		else plan.unplaced.push(item.id);
	}

	late.sort((a, b) => a.dueMonth.localeCompare(b.dueMonth));
	// Every month up to its due date is full, so the first with room comes after it.
	for (const { item } of late) {
		const slot = months.find((slot) => hasRoom(slot, item));
		if (slot) put(item, slot, 'late');
		else plan.unplaced.push(item.id);
	}
	return plan;
}
