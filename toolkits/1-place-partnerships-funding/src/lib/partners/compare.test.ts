import { describe, expect, it } from 'vitest';
import type { ShortlistPeer } from '../workspace/shortlist.ts';
import { compare, comparisonCsv, describeRatio, milesApart, type You } from './compare.ts';

const you: You = {
	id: 'ew/1',
	name: 'Youth Jobs',
	number: '1',
	text: 'Employment support for young people',
	income: 100_000,
	lat: 51.5,
	lng: -0.1
};
const peer: ShortlistPeer = {
	id: 'ew/2',
	name: 'Mind Youth',
	number: '2',
	purpose: 'Counselling and mental health support for young people',
	income: 250_000,
	sizeBand: '£100k–£500k',
	postcode: 'E1 1AA',
	lat: 51.51,
	lng: -0.1,
	area: null,
	href: 'https://example.org/ew/2',
	website: null,
	whoHelps: ['Young people'],
	whatDoes: [],
	accountsTo: '2026-03-31',
	warning: null,
	asOf: '2026-12-25'
};

describe('partnership fact table', () => {
	it('works out distance, relative size and a score from the current search', () => {
		const row = compare(you, peer);
		expect(row.miles).toBe(0.7);
		expect(row.incomeRatio).toBe(2.5);
		expect(row.criteria.find((c) => c.key === 'complementarity')?.value).toBe(1);
		expect(row.score).toBeGreaterThan(0);
	});

	it('gives neighbours of the same size no score when their work does not connect', () => {
		const other = {
			...peer,
			purpose: 'Digital skills for older people',
			income: 100_000,
			whoHelps: ['Older people']
		};
		const row = compare(you, other);
		expect(row.criteria.find((c) => c.key === 'geography')?.value).toBe(1);
		expect(row.score).toBe(0);
	});

	it('keeps what is missing as unknown and gives no score without enough to go on', () => {
		const blank = { ...peer, purpose: '', income: null, lat: null, lng: null, whoHelps: [] };
		const row = compare(you, blank);
		expect(row.score).toBeNull();
		expect(row.incomeRatio).toBeNull();
		expect(row.unknown).toEqual([
			'income',
			'what they do',
			'distance',
			'who they help',
			'local need'
		]);
		expect(milesApart(you, blank)).toBeNull();
	});

	it('describes size without rounding a gap away', () => {
		expect(describeRatio(1.1)).toBe('About the same as yours');
		expect(describeRatio(2.5)).toBe('2.5 times yours');
		expect(describeRatio(0.05)).toBe('20 times smaller than yours');
		expect(describeRatio(0)).toBe('No income reported this year');
		expect(describeRatio(null)).toBeNull();
	});

	it('writes a spreadsheet file that cannot run a formula from a charity name', () => {
		const csv = comparisonCsv([compare(you, { ...peer, name: '=HYPERLINK("x")' })], {});
		expect(csv.split('\r\n')[1]).toMatch(/^"'=HYPERLINK\(""x""\)",2,/);
		expect(csv).toContain('Not compared');
	});
});
