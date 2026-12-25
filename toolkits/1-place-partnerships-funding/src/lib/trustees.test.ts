import { expect, it } from 'vitest';
import { sharedBoardCounts } from './trustees.ts';

it('counts possible shared trustees for every pair and returns no names', () => {
	const overlaps = sharedBoardCounts([
		{ id: 'ew/1', names: ['Dr Ann Example OBE', 'Sam Sample'] },
		{ id: 'ew/2', names: ['ANN EXAMPLE', 'Sam Sample', 'Sam Sample'] },
		{ id: 'ew/3', names: ['Chris Other'] }
	]);
	expect(overlaps).toEqual([
		{ a: 'ew/1', b: 'ew/2', count: 2 },
		{ a: 'ew/1', b: 'ew/3', count: 0 },
		{ a: 'ew/2', b: 'ew/3', count: 0 }
	]);
	expect(JSON.stringify(overlaps)).not.toMatch(/ann|sam/i);
});
