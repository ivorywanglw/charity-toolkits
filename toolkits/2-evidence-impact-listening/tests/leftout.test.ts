import { describe, expect, it } from 'vitest';
import type { Figure } from '../src/lib/figures';
import { decideWithheld } from '../src/lib/withholding';
import { breakdown, project, source, total } from './helpers';

const withheldFrom = (text: string, figures: Figure[]) =>
	decideWithheld(project({ sources: [source(text)], figures }), figures);

describe('a small row that no figure shows', () => {
	const plain = 'Area,People\nEast,12\nWest,3\nNorth,25\nTotal,40';
	const hidden = 'Area,People\nEast,12\nWest,<5\nNorth,25\nTotal,40';

	it.each([
		['in plain sight', plain],
		['hidden in the file', hidden]
	])('cannot be found by subtracting the rows shown from the total (%s)', (_, text) => {
		const rows = {
			...breakdown('Areas', 'B2'),
			cells: [
				{ row: 1, col: 1 },
				{ row: 3, col: 1 }
			]
		};
		expect(withheldFrom(text, [rows, total('All', 'B5')]).size).toBeGreaterThan(0);
	});

	it.each([
		['in plain sight', plain],
		['hidden in the file', hidden]
	])('cannot be found by comparing two totals (%s)', (_, text) => {
		const two = {
			...total('Two', 'B2'),
			cells: [
				{ row: 1, col: 1 },
				{ row: 3, col: 1 }
			]
		};
		expect(withheldFrom(text, [two, total('All', 'B5')]).size).toBeGreaterThan(0);
	});

	it('is not a reason to withhold anything when nothing gives it away', () => {
		expect(withheldFrom(plain, [total('All', 'B5')]).size).toBe(0);
		expect(withheldFrom(hidden, [total('All', 'B5')]).size).toBe(0);
	});

	it('is protected even when the file does not say how small it is', () => {
		const text = 'Area,People\nEast,12\nWest,*\nNorth,25\nTotal,60';
		expect(withheldFrom(text, [breakdown('Areas', 'B2:B4'), total('All', 'B5')]).size).toBe(2);
	});
});
