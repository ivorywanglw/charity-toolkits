import { afterEach, describe, expect, it, vi } from 'vitest';
import { findPeers } from './charity.ts';

const org = {
	name: 'London Basketball Association',
	charity_number: 1164277,
	activities:
		'The promotion of community participation in healthy recreation by the provision of basketball and basketball related activities and the advancement of education for the public benefit.',
	postcode: 'W9 3HN'
};
const places: Record<string, object> = {
	W93HN: { latitude: 51.5, longitude: -0.2, postcode: 'W9 3HN', admin_district: 'Westminster', region: 'London', country: 'England' },
	EH11YZ: { latitude: 55.9, longitude: -3.2, postcode: 'EH1 1YZ', admin_district: 'City of Edinburgh', region: null, country: 'Scotland' }
};

/** Invented answers from the register and Postcodes.io. Returns the addresses that were asked for. */
function answer(status = 200) {
	const asked: URL[] = [];
	vi.stubGlobal('fetch', async (input: string) => {
		const url = new URL(input);
		asked.push(url);
		if (url.pathname === '/search.json') return Response.json({ results: [], count: 0 });
		if (url.pathname === '/ew/1164277.json') return Response.json(org, { status });
		const place = places[decodeURIComponent(url.pathname.split('/').at(-1)!)];
		return place ? Response.json({ result: place }) : Response.json({}, { status: 404 });
	});
	return asked;
}
afterEach(() => vi.unstubAllGlobals());

describe('findPeers', () => {
	it('searches with a few telling words when it has only a charity number', async () => {
		const asked = answer();
		const result = await findPeers({ number: '1164277' });
		const query = asked.find((u) => u.pathname === '/search.json')!.searchParams.get('q');
		expect(query).toMatch(/^basketball OR /);
		expect(query).not.toMatch(/promotion|public|benefit|community/);
		expect(result.focus?.name).toBe('London Basketball Association');
		expect(result.searchError).toBeNull();
	});

	it('keeps the words someone typed', async () => {
		const asked = answer();
		await findPeers({ number: '1164277', q: 'food poverty' });
		expect(asked.find((u) => u.pathname === '/search.json')!.searchParams.get('q')).toBe('food poverty');
	});

	it.each(['99999999', 'abc'])('says that no charity has the number %s', async (number) => {
		answer();
		const result = await findPeers({ q: 'food', number });
		expect(result.focus).toBeNull();
		expect(result.searchError).toContain(`no charity with the number ${number}`);
	});

	it('does not call a number wrong when the register fails', async () => {
		answer(503);
		const result = await findPeers({ q: 'food', number: '1164277' });
		expect(result.searchError).toContain('did not answer for your charity number');
	});

	it('points to the right register for a postcode in another country', async () => {
		answer();
		const result = await findPeers({ q: 'food', postcode: 'EH1 1YZ' });
		expect(result.searchError).toContain('EH1 1YZ is in Scotland');
	});
});
