import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCharitiesCache } from '../place/real/charities.js';
import { clearFundersCache } from '../place/real/funders.js';
import { compareTrustees, pairEvidence, trusteeNote, trusteePage } from './evidence.ts';

afterEach(() => {
	vi.unstubAllGlobals();
	clearFundersCache();
});

it('finds funders in common for a Scottish and a Northern Irish charity, and guesses nothing else', async () => {
	const columns = ['funder_id', 'awards_5y', 'gbp_5y', 'last_year'];
	const files: Record<string, unknown> = {
		'/funding/links/45.json': { columns, recipients: { 'GB-SC-SC012345': [['F1', 1, 50, 2026]] } },
		'/funding/links/23.json': { columns, recipients: { 'GB-NIC-100123': [['F1', 2, 90, 2025]] } },
		'/funding/funders.json': [{ id: 'F1', name: 'Example Trust' }],
		'/funding/provenance.json': []
	};
	vi.stubGlobal(
		'fetch',
		async (url: string) =>
			new Response(JSON.stringify(files[url]), { status: url in files ? 200 : 404 })
	);
	const found = await pairEvidence(
		{ id: 'sc/SC012345', name: 'Glen', number: 'SC012345' },
		{ id: 'ni/100123', name: 'Lough', number: '100123' }
	);
	expect(found.funders).toContain('Example Trust');
	expect(found).toMatchObject({ need: null, boroughs: null });
});

describe('trustees in common', () => {
	const charity = (id: string, name: string) => ({ id, name, number: id.split('/')[1] });
	const first = charity('ew/1000001', 'First');
	const second = charity('ew/1000002', 'Second');
	const third = charity('ew/1000003', 'Third');
	const outside = charity('ew/1000004', 'Outside London');
	const scottish = charity('sc/SC012345', 'Glen');
	const all = [first, second, third, outside, scottish];
	const names = new Map(all.map((c) => [c.id, c.name]));

	beforeEach(() => {
		clearCharitiesCache();
		const profile = (name: string, shared_trustees: unknown[] = []) => ({
			name,
			areas: [],
			ukcat: [],
			shared_trustees
		});
		const files: Record<string, unknown> = {
			'profiles/01.json': {
				1000001: profile('First', [
					[1000002, 2, 'trustee_id'],
					[1000002, 1, 'name_match']
				])
			},
			'profiles/02.json': { 1000002: profile('Second') },
			'profiles/03.json': { 1000003: profile('Third') },
			'profiles/04.json': {},
			'provenance.json': [{ source_id: 'ccew-shared-trustees-by-id', as_of: '2026-12-04' }]
		};
		vi.stubGlobal('fetch', async (url: string) => {
			const file = files[url.replace('/place/data/charities/', '')];
			return new Response(JSON.stringify(file), { status: file ? 200 : 404 });
		});
	});

	it('tells a count, none found and not compared apart', async () => {
		const check = await compareTrustees(all);
		expect(check.links).toEqual([{ a: first.id, b: second.id, count: 2, sameName: 1 }]);
		expect(check.compared.sort()).toEqual([first.id, second.id, third.id]);
		expect(trusteeNote(second.id, check, names)).toMatch(
			/^2 trustees, and 1 more person with the same name.*, with First \(4 Dec 2026\)$/
		);
		expect(trusteeNote(third.id, check, names)).toBe('None found (4 Dec 2026)');
		expect(trusteeNote(outside.id, check, names)).toBe('Not compared');
		expect(trusteeNote(scottish.id, check, names)).toBe('Not compared');
		expect(trusteeNote(first.id, null, names)).toBe('Not compared');
	});

	it('compares nothing when our counts cover only one of them', async () => {
		expect((await compareTrustees([first, outside, scottish])).compared).toEqual([]);
	});

	it('links to the page where each regulator lists trustees', () => {
		expect(trusteePage({ id: 'ew/1', href: 'https://example.org/1' })).toBe(
			'https://example.org/1/trustees'
		);
		expect(trusteePage({ id: 'sc/SC012345', href: 'https://example.org/2' })).toBe(
			'https://example.org/2'
		);
	});
});
