import { describe, expect, it } from 'vitest';
import { planReplacement } from '../src/lib/replace';
import { decideWithheld, recordPublished } from '../src/lib/withholding';
import { breakdown, project, share, source, total } from './helpers';

const old = source('Area,People\nEast,40\nWest,30\nNorth,3\nTotal,73', 'old');
const figures = [
	breakdown('Areas', 'B2:B4', 'people', 'old'),
	total('North', 'B4', 'people', 'old'),
	total('All', 'B5', 'people', 'old'),
	share('Share', 'North', 'All')
];

describe('replacing a file with a newer version', () => {
	it('finds each figure again by its row and column names', () => {
		const next = source(
			'Area,Hours,People\nSouth,1,9\nNorth,2,8\nWest,3,30\nEast,4,41\nTotal,10,88',
			'new'
		);
		const plan = planReplacement(project({ sources: [old], figures }), old, next);
		expect(plan.lost).toEqual([]);
		expect(plan.added).toEqual(['South']);
		expect(plan.figures[0]).toMatchObject({
			sourceId: 'new',
			cells: [
				{ row: 4, col: 2 },
				{ row: 3, col: 2 },
				{ row: 2, col: 2 }
			]
		});
		expect(plan.figures[3]).toEqual(figures[3]);
	});

	it('removes a figure whose row has gone, and any comparison that used it', () => {
		const next = source('Area,People\nEast,40\nWest,30\nTotal,70', 'new');
		const plan = planReplacement(project({ sources: [old], figures }), old, next);
		expect(plan.lost.map((f) => f.id)).toEqual(['Areas', 'North', 'Share']);
	});

	it('does not guess between two rows with the same name', () => {
		const next = source('Area,People\nEast,40\nNorth,3\nNorth,5\nWest,30\nTotal,78', 'new');
		const plan = planReplacement(project({ sources: [old], figures }), old, next);
		expect(plan.lost.map((f) => f.id)).toContain('North');
	});

	it('keeps protecting what a downloaded report withheld', () => {
		const before = project({ sources: [old], figures });
		const chosen = [figures[0]!];
		const record = recordPublished(
			before,
			{ templateId: 't', title: 'Sent', figureIds: ['Areas'] },
			decideWithheld(before, chosen)
		);
		const next = source('Area,People\nNorth,3\nEast,40\nWest,30\nTotal,73', 'new');
		const plan = planReplacement({ ...before, published: [record] }, old, next);
		const after = { ...before, sources: [next], figures: plan.figures, published: plan.published };
		const withheld = decideWithheld(after, plan.figures);
		expect(withheld.has('Areas:1:1')).toBe(true);
		expect(withheld.has('All')).toBe(true);
	});
});
