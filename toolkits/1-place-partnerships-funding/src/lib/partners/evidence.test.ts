import { afterEach, expect, it, vi } from 'vitest';
import { clearFundersCache } from '../place/real/funders.js';
import { pairEvidence, trusteeNote } from './evidence.ts';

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
	vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[url]), { status: url in files ? 200 : 404 }));
	const found = await pairEvidence(
		{ id: 'sc/SC012345', name: 'Glen', number: 'SC012345' },
		{ id: 'ni/100123', name: 'Lough', number: '100123' }
	);
	expect(found.funders).toContain('Example Trust');
	expect(found).toMatchObject({ need: null, trustees: null, boroughs: null });
});

it('says whether trustees were compared, and with what result', () => {
	const names = new Map([['ew/1', 'First'], ['ew/2', 'Second'], ['ew/3', 'Third'], ['ew/4', 'Fourth']]);
	const found = { overlaps: [{ a: 'ew/1', b: 'ew/2', count: 2 }], unread: ['ew/4'] };
	expect(trusteeNote('ew/2', found, names)).toBe('2 with First');
	expect(trusteeNote('ew/3', found, names)).toBe('None found');
	expect(trusteeNote('ew/4', found, names)).toBeNull();
	expect(trusteeNote('ew/1', null, names)).toBeNull();
});
