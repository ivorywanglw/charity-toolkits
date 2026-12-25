import { beforeEach, expect, it } from 'vitest';
import { clearFundersCache } from '../place/real/funders.js';
import { peerAwards } from './peer-awards.ts';

const peer = (number: string) => ({ id: `ew/${number}`, name: `Charity ${number}`, number });
const scottish = { id: 'sc/SC012345', name: 'Glen', number: 'SC012345' };
const down = (async () => new Response('', { status: 500 })) as unknown as typeof fetch;
const columns = ['funder_id', 'awards_5y', 'gbp_5y', 'last_year'];
const files: Record<string, unknown> = {
	'/funding/links/01.json': { columns, recipients: { 'GB-CHC-1000001': [['F1', 1, 100, 2025]] } },
	'/funding/links/02.json': { columns, recipients: { 'GB-CHC-1000002': [['F1', 2, 300, 2024]] } },
	'/funding/links/45.json': { columns, recipients: { 'GB-SC-SC012345': [['F1', 1, 50, 2026]] } },
	'/funding/funders.json': [
		{ id: 'F1', name: 'Example Trust', register: { status: 'removed', removed_on: '2026-03-01' } }
	]
};
const served = (async (url: string) =>
	url in files
		? new Response(JSON.stringify(files[url]))
		: new Response('', { status: 404 })) as unknown as typeof fetch;

beforeEach(clearFundersCache);

it('says how many charities could not be read instead of counting them as unfunded', async () => {
	const result = await peerAwards([peer('1000001'), peer('1000002')], null, down);
	expect(result).toMatchObject({ funders: [], failed: 2, peersWithAwards: 0 });
});

it('leaves out the searching charity and organisations with no charity number', async () => {
	const you = peer('1000001');
	const company = { id: 'web/example', name: 'No number', number: '' };
	expect((await peerAwards([you, company], you, down)).peersChecked).toBe(0);
});

it('adds up awards to charities on different registers, and passes on what the register says', async () => {
	const result = await peerAwards([peer('1000002'), scottish], peer('1000001'), served);
	expect(result).toMatchObject({ peersChecked: 2, peersWithAwards: 2, failed: 0 });
	expect(result.funders).toHaveLength(1);
	expect(result.funders[0]).toMatchObject({
		funderName: 'Example Trust',
		peerCount: 2,
		grants: 3,
		amountGbp: 350,
		lastYear: 2026,
		fundedYou: true,
		caution: 'This charity left the register on 1 Mar 2026.'
	});
});
