import { describe, expect, it } from 'vitest';
import type { Item } from '#lib/charity/types.js';
import { toCalendar } from '#lib/reviews/calendar.js';
import { addMonths, isDate, lastDayOf } from '#lib/reviews/dates.js';
import { planReviews, type ReviewPlan } from '#lib/reviews/schedule.js';
import { reviewStatus } from '#lib/reviews/status.js';
import { item, TODAY } from './helpers.js';

describe('dates', () => {
	it('keeps to the last day of a shorter month', () => {
		expect(addMonths('2026-08-31', 6)).toBe('2027-02-28');
		expect(addMonths('2027-08-31', 6)).toBe('2028-02-29');
		expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
		expect(lastDayOf('2026-12')).toBe('2026-12-31');
	});

	it('refuses a day that does not exist', () => {
		expect(isDate('2027-02-29')).toBe(false);
		expect(isDate('2028-02-29')).toBe(true);
		expect(isDate('27-2-1')).toBe(false);
	});
});

describe('reviewStatus', () => {
	it.each([
		['2025-12-24', 'overdue'],
		['2025-12-25', 'due-soon'],
		['2026-02-23', 'due-soon'],
		['2026-02-24', 'in-date'],
		[null, 'never-reviewed']
	])('last reviewed %s, every 12 months: %s', (lastReviewedOn, status) => {
		expect(reviewStatus({ lastReviewedOn, reviewEveryMonths: 12 }, TODAY)).toBe(status);
	});

	it('leaves alone what needs no regular review', () => {
		expect(reviewStatus({ lastReviewedOn: null, reviewEveryMonths: null }, TODAY)).toBe(
			'no-review'
		);
	});
});

describe('planReviews', () => {
	const monthOf = (plan: ReviewPlan, id: string) =>
		plan.months.flatMap((month) => month.reviews).find((review) => review.itemId === id);
	/** Due in the given month, because it was reviewed a year before. */
	const due = (id: string, month: string, over: Partial<Item> = {}) =>
		item({
			id,
			lastReviewedOn: `${Number(month.slice(0, 4)) - 1}${month.slice(4)}-15`,
			...over
		});

	it('covers twelve months from this one', () => {
		const { months } = planReviews([], TODAY, 3);
		expect(months.map((month) => month.month)).toEqual([
			'2026-12',
			...Array.from({ length: 11 }, (_, i) => `2027-${String(i + 1).padStart(2, '0')}`)
		]);
	});

	it('moves work out of a crowded month, earlier and never later', () => {
		const items = ['a', 'b', 'c', 'd'].map((id) => due(id, '2027-05', { effort: 2 }));
		const plan = planReviews(items, TODAY, 3);
		expect(plan.months[5]!.dueEffort).toBe(8);
		expect(plan.months.every((month) => month.plannedEffort <= 3)).toBe(true);
		const placed = items.map(({ id }) => monthOf(plan, id)!);
		expect(placed.map((review) => review.month).sort()).toEqual([
			'2027-02',
			'2027-03',
			'2027-04',
			'2027-05'
		]);
		expect(placed.every((review) => review.placement === 'on-time')).toBe(true);
	});

	it('takes the longest overdue first, then what was never reviewed', () => {
		const plan = planReviews(
			[
				item({ id: 'never', lastReviewedOn: null }),
				item({ id: 'old', lastReviewedOn: '2025-06-01' }),
				item({ id: 'older', lastReviewedOn: '2024-06-01' })
			],
			TODAY,
			1
		);
		expect(['older', 'old', 'never'].map((id) => monthOf(plan, id)?.month)).toEqual([
			'2026-12',
			'2027-01',
			'2027-02'
		]);
	});

	it('keeps a month that the charity chose, and says when that is late', () => {
		const plan = planReviews([due('a', '2027-02', { plannedMonth: '2027-06' })], TODAY, 3);
		expect(monthOf(plan, 'a')).toEqual({ itemId: 'a', month: '2027-06', placement: 'late' });
	});

	it('calls an overdue review a catch-up, even in a month that the charity chose', () => {
		const overdue = item({ lastReviewedOn: '2025-01-01', plannedMonth: '2027-02' });
		expect(monthOf(planReviews([overdue], TODAY, 3), 'a')?.placement).toBe('catch-up');
	});

	it('fills a month exactly to its limit', () => {
		const items = [due('a', '2027-03', { effort: 2 }), due('b', '2027-03', { effort: 1 })];
		const plan = planReviews(items, TODAY, 3);
		expect(items.map(({ id }) => monthOf(plan, id)?.month)).toEqual(['2027-03', '2027-03']);
	});

	it('forgets a chosen month that has passed', () => {
		const plan = planReviews([due('a', '2027-02', { plannedMonth: '2026-10' })], TODAY, 3);
		expect(monthOf(plan, 'a')?.month).toBe('2027-02');
	});

	it('places something late only when every month up to its date is full', () => {
		const items = ['a', 'b', 'c'].map((id) => due(id, '2027-01'));
		const plan = planReviews(items, TODAY, 1);
		const placements = items.map(({ id }) => monthOf(plan, id)!);
		expect(placements.filter((review) => review.placement === 'late')).toEqual([
			expect.objectContaining({ month: '2027-02' })
		]);
	});

	it('lets one large review have a month to itself', () => {
		const plan = planReviews([due('a', '2027-02', { effort: 3 })], TODAY, 1);
		expect(monthOf(plan, 'a')?.month).toBe('2027-02');
	});

	it('accounts for every item exactly once', () => {
		const items = Array.from({ length: 40 }, (_, i) =>
			item({
				id: `i${i}`,
				lastReviewedOn: i % 5 === 0 ? null : addMonths(TODAY, -(i % 30)),
				reviewEveryMonths: i % 7 === 0 ? null : 6 + i,
				effort: ((i % 3) + 1) as Item['effort']
			})
		);
		const plan = planReviews(items, TODAY, 3);
		const seen = [
			...plan.months.flatMap((month) => month.reviews.map((review) => review.itemId)),
			...plan.unplaced,
			...plan.later
		];
		const expected = items.filter((entry) => entry.reviewEveryMonths !== null);
		expect(seen.toSorted()).toEqual(expected.map((entry) => entry.id).toSorted());
		expect(plan.unplaced.length).toBeGreaterThan(0);
	});
});

describe('toCalendar', () => {
	const now = new Date('2026-12-25T09:30:00Z');

	it('uses the planned month, else the due date', () => {
		const text = toCalendar([item(), item({ id: 'b', plannedMonth: '2027-02' })], now);
		expect(text).toContain('DTSTART;VALUE=DATE:20270601');
		expect(text).toContain('DTSTART;VALUE=DATE:20270228');
		expect(text).toContain('DTSTAMP:20261225T093000Z');
	});

	it('reminds people two weeks before, and today of what is already late', () => {
		const text = toCalendar([item({ lastReviewedOn: '2025-01-01' })], now);
		expect(text).toContain('DTSTART;VALUE=DATE:20261225');
		expect(text).toContain('TRIGGER:-P14D');
	});

	it('leaves out what has no date', () => {
		expect(toCalendar([item({ lastReviewedOn: null })], now)).not.toContain('VEVENT');
	});

	it('escapes text and folds long lines without losing any', () => {
		const title = 'Réserves; pay, and £ policy '.repeat(4).trim();
		const text = toCalendar([item({ title })], now);
		const encoder = new TextEncoder();
		for (const line of text.split('\r\n')) {
			expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
		}
		expect(text.replaceAll('\r\n ', '')).toContain(
			`SUMMARY:Review: ${title.replaceAll(';', '\\;').replaceAll(',', '\\,')}\r\n`
		);
	});
});
