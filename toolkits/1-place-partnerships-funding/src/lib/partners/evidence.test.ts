import { expect, it } from 'vitest';
import { trusteeNote } from './evidence.ts';

it('says whether trustees were compared, and with what result', () => {
	const names = new Map([['ew/1', 'First'], ['ew/2', 'Second'], ['ew/3', 'Third'], ['ew/4', 'Fourth']]);
	const found = { overlaps: [{ a: 'ew/1', b: 'ew/2', count: 2 }], unread: ['ew/4'] };
	expect(trusteeNote('ew/2', found, names)).toBe('2 with First');
	expect(trusteeNote('ew/3', found, names)).toBe('None found');
	expect(trusteeNote('ew/4', found, names)).toBeNull();
	expect(trusteeNote('ew/1', null, names)).toBeNull();
});
