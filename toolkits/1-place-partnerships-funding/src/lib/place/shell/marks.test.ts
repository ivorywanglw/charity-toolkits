import { describe, expect, it } from 'vitest';
import { serviceLayer } from '../modes/services/layer.js';
import { MARKS, mapKey, markSvg } from './marks.js';

describe('map marks', () => {
	it('gives your charity, other charities, the postcode, services and nearby places their own shape', () => {
		const { session, ...kinds } = MARKS;
		const shapes = Object.values(kinds).map((m) => m.shape);
		expect(new Set(shapes).size).toBe(shapes.length);
		expect(session.shape).toBe(MARKS.service.shape);
	});
	it('keeps the shape of a service when several are drawn as one', () => {
		const group = markSvg(MARKS.service, 32, 12);
		expect(group).toContain('data-mark="square"');
		expect(group).toContain('>12</text>');
	});
	it('lists what is on the map once, services included, and nothing that is not there', () => {
		const layer = serviceLayer(
			[{ id: 'a', name: 'Lunch club', locations: [{ lat: 52, lng: -2, label: null }] }] as never,
			{ name: 'Shropshire Council', url: 'https://example.org', readOn: '2026-12-25' }
		)!;
		expect(mapKey(['peer', 'peer', 'origin'], [layer, { kind: 'polygon' }])).toEqual([
			MARKS.peer,
			MARKS.origin,
			MARKS.service
		]);
		expect(mapKey(['focus'], [{ kind: 'points', key: [MARKS.focus] }])).toEqual([MARKS.focus]);
	});
});
