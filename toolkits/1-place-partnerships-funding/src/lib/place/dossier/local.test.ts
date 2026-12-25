import { readFile } from 'node:fs/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contains, getAreaLocal, searchFirst } from './local.js';

/** The real bundled files, read from disk. */
const fromDisk = (async (url: string) =>
	new Response(
		await readFile(new URL(`../../../../static${url}`, import.meta.url), 'utf8')
	)) as unknown as typeof fetch;

afterEach(() => vi.unstubAllGlobals());

describe('contains', () => {
	const square = (from: number, to: number) => [
		[from, from],
		[to, from],
		[to, to],
		[from, to],
		[from, from]
	];
	it('leaves out holes and reads every part', () => {
		const shape = {
			type: 'MultiPolygon' as const,
			coordinates: [[square(0, 10), square(4, 6)], [square(20, 30)]]
		};
		expect(contains(shape, 2, 2)).toBe(true);
		expect(contains(shape, 5, 5)).toBe(false);
		expect(contains(shape, 25, 25)).toBe(true);
		expect(contains(shape, 15, 15)).toBe(false);
	});
});

describe('getAreaLocal', () => {
	it('gives a ward only what lies inside it, and its borough the whole list', async () => {
		vi.stubGlobal('fetch', fromDisk);
		const layer = JSON.parse(
			await readFile(
				new URL('../../../../static/place/layers/london-wards-2026.geojson', import.meta.url),
				'utf8'
			)
		) as { features: { properties: { code: string; name: string; borough_code: string } }[] };
		const wards = layer.features
			.map((f) => f.properties)
			.filter((p) => p.borough_code === 'E09000006');
		const borough = (await getAreaLocal({ code: 'E09000006', name: 'Bromley', level: 'borough' }))!;
		const parts = await Promise.all(
			wards.map((w) => getAreaLocal({ code: w.code, name: w.name, level: 'ward' }))
		);
		const placed = borough.charities.filter((c) => c.lat !== null).length;
		const summed = parts.reduce((n, p) => n + p!.charities.length, 0);
		expect(parts.every((p) => p!.charities.length < placed)).toBe(true);
		// Boundaries are simplified for the map, so a few addresses fall between two wards.
		expect(summed / placed).toBeGreaterThan(0.98);
		expect(summed / placed).toBeLessThan(1.02);
		expect(borough.workInBorough!.all).toBeGreaterThan(borough.workInBorough!.local);
	});
	it('says nothing about an area outside London', async () => {
		expect(
			await getAreaLocal({ code: 'S12000036', name: 'Edinburgh', level: 'borough' }, fromDisk)
		).toBeNull();
	});
});

describe('searchFirst', () => {
	it('puts the charities from the search on top', () => {
		const list = [
			{ number: '1', name: 'Zed' },
			{ number: '2', name: 'Alpha' },
			{ number: '3', name: 'Mid' }
		] as never;
		expect(searchFirst(list, new Set(['1'])).map((c) => c.number)).toEqual(['1', '2', '3']);
	});
});
