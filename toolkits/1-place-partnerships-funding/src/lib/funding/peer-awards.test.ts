import { expect, it } from 'vitest';
import { peerAwards } from './peer-awards.ts';

const peer = (number: string) => ({ id: `ew/${number}`, name: `Charity ${number}`, number });
const down = (async () => new Response('', { status: 500 })) as unknown as typeof fetch;

it('says how many charities could not be read instead of counting them as unfunded', async () => {
	const result = await peerAwards([peer('1000001'), peer('1000002')], null, down);
	expect(result).toMatchObject({ funders: [], failed: 2, peersWithAwards: 0 });
});

it('leaves out the searching charity and registers the extract does not cover', async () => {
	const you = peer('1000001');
	const scottish = { id: 'sc/SC012345', name: 'Glen', number: 'SC012345' };
	expect((await peerAwards([you, scottish], you, down)).peersChecked).toBe(0);
});
