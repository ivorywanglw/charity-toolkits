import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYERS, parsePlaceUrl, placeKey, writePlaceUrl } from './url.js';

describe('map layers in the address', () => {
	it('starts with need and peers, and leaves the defaults out of the address', () => {
		expect(parsePlaceUrl('q=food')).toEqual({ active: DEFAULT_LAYERS, params: {} });
		expect(writePlaceUrl('q=food', parsePlaceUrl('')).toString()).toBe('q=food');
	});

	it('keeps several layers on at once and ignores names it does not know', () => {
		const state = parsePlaceUrl('layers=services,needs,made-up&p.indicator=age65&p.=x&p.empty=');
		expect(state).toEqual({ active: ['needs', 'services'], params: { indicator: 'age65' } });
	});

	it('remembers that every layer is off', () => {
		const url = writePlaceUrl('', { active: [], params: {} });
		expect(url.toString()).toBe('layers=none');
		expect(parsePlaceUrl(url).active).toEqual([]);
	});

	it('replaces only its own parameters', () => {
		const url = writePlaceUrl('q=a&layers=needs&p.old=1&postcode=E2', {
			active: ['services'],
			params: { feed: 'dorset' }
		});
		expect(url.toString()).toBe('q=a&postcode=E2&layers=services&p.feed=dorset');
	});

	it('compares states whatever order they were built in', () => {
		expect(placeKey({ active: ['services', 'needs'], params: { b: '2', a: '1' } })).toBe(
			placeKey({ active: ['needs', 'services'], params: { a: '1', b: '2' } })
		);
	});
});
