import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, readSettings } from '../client/settings.ts';
import { fromFunders, fromGrants, fromPlace } from './legacy-links.ts';
import { sharedSearch, withoutFunding } from './address.ts';
import { MAX_SHORTLIST, parseSavedWorkspaces, parseShortlist } from './shortlist.ts';

const query = (text: string) => new URLSearchParams(text);

describe('the address', () => {
	it('carries the search between views and leaves each view its own settings', () => {
		const full =
			'q=youth&postcode=E2+7DG&tab=board&award=x&layers=needs&p.indicator=age65&sort=income';
		expect(sharedSearch(full).toString()).toBe('q=youth&postcode=E2+7DG');
		expect(withoutFunding(full).toString()).toBe(
			'q=youth&postcode=E2+7DG&layers=needs&p.indicator=age65&sort=income'
		);
	});
});

describe('old links', () => {
	it('keep the search', () => {
		expect(fromFunders(query('purpose=youth&charityId=GB-CHC-302947&area=E2 7DG'))).toBe(
			'/?q=youth&number=302947&postcode=E2+7DG'
		);
		expect(fromFunders(query('returnTo=/?q=food&radius=5'))).toBe('/?q=food');
		expect(fromGrants(query('tab=awards&q=arts&year=2025'))).toBe(
			'/?tab=awards&award=arts&year=2025'
		);
		expect(fromGrants(query(''))).toBe('/');
		expect(fromPlace(query('place=1&pmode=needs&q=youth'))).toBe(
			'/area?q=youth&layers=needs%2Cpeers'
		);
		expect(fromPlace(query('q=youth'))).toBeNull();
	});

	it('never lead to another site', () => {
		expect(fromFunders(query('returnTo=https://example.org/?q=x'))).toBe('/');
		expect(fromFunders(query('returnTo=//example.org'))).toBe('/');
	});
});

describe('what the browser kept', () => {
	const peer = { id: 'ew/1', name: 'Elm Street', href: 'https://example.org/1' };

	it('is read back without anything unsafe or unknown', () => {
		const [read] = parseShortlist([
			{ ...peer, website: 'javascript:alert(1)', income: 'lots', extra: 1 }
		]);
		expect(read).toMatchObject({ ...peer, website: null, income: null });
		expect(read).not.toHaveProperty('extra');
		expect(parseShortlist([{ ...peer, href: 'javascript:alert(1)' }, null, 'x'])).toEqual([]);
		expect(parseShortlist('broken')).toEqual([]);
	});

	it('holds each charity once and has a limit', () => {
		expect(parseShortlist([peer, peer])).toHaveLength(1);
		const many = Array.from({ length: MAX_SHORTLIST + 5 }, (_, i) => ({ ...peer, id: `ew/${i}` }));
		expect(parseShortlist(many)).toHaveLength(MAX_SHORTLIST);
	});

	it('drops saved searches with no date', () => {
		const good = {
			id: 'a',
			name: 'Bid',
			savedAt: '2026-12-25T00:00:00Z',
			query: 'q=x',
			shortlist: [peer]
		};
		expect(parseSavedWorkspaces([good, { ...good, savedAt: 'soon' }])).toHaveLength(1);
	});

	it('resets settings that make no sense and forgets old contact details', () => {
		const read = readSettings({
			defaultRadius: 999,
			peerResultLimit: 5000,
			orgEmail: 'a@example.org',
			orgName: 'Elm'
		});
		expect(read).toMatchObject({
			defaultRadius: DEFAULT_SETTINGS.defaultRadius,
			peerResultLimit: 28,
			orgName: 'Elm'
		});
		expect(read).not.toHaveProperty('orgEmail');
	});
});
