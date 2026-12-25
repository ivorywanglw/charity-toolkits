import { describe, expect, it } from 'vitest';
import { replaceFile } from '../src/lib/replace';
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
		const plan = replaceFile(project({ sources: [old], figures }), 'old', next);
		expect(plan.lost).toEqual([]);
		expect(plan.added).toEqual(['South']);
		expect(plan.project.figures[0]).toMatchObject({
			sourceId: 'new',
			cells: [
				{ row: 4, col: 2 },
				{ row: 3, col: 2 },
				{ row: 2, col: 2 }
			]
		});
		expect(plan.project.figures[3]).toEqual(figures[3]);
	});

	it('removes a figure whose row has gone, and any comparison that used it', () => {
		const next = source('Area,People\nEast,40\nWest,30\nTotal,70', 'new');
		const plan = replaceFile(project({ sources: [old], figures }), 'old', next);
		expect(plan.lost.map((f) => f.id)).toEqual(['Areas', 'North', 'Share']);
	});

	it('removes a percentage of something that is now zero', () => {
		const next = source('Area,People\nEast,0\nWest,0\nNorth,0\nTotal,0', 'new');
		const plan = replaceFile(project({ sources: [old], figures }), 'old', next);
		expect(plan.lost.map((f) => f.id)).toEqual(['Share']);
	});

	it('does not guess between two rows with the same name', () => {
		const next = source('Area,People\nEast,40\nNorth,3\nNorth,5\nWest,30\nTotal,78', 'new');
		const plan = replaceFile(project({ sources: [old], figures }), 'old', next);
		expect(plan.lost.map((f) => f.id)).toContain('North');
	});

	it.each(['', '<5', 'TBC', '£40', '3.5'])('removes a count of people that is now “%s”', (cell) => {
		const next = source(`Area,People\nEast,40\nWest,30\nNorth,3\nTotal,${cell}`, 'new');
		const plan = replaceFile(project({ sources: [old], figures }), 'old', next);
		expect(plan.lost.map((f) => f.id)).toEqual(['All', 'Share']);
	});
});
