import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { asD1, inventedRegisters } from '../../../tests/register-database.ts';
import { findPeers, isSchoolOrPtaNoise, type PeerSearchInput } from './charity.ts';

const places: Record<string, object> = {
	E27DG: {
		latitude: 51.529,
		longitude: -0.069,
		postcode: 'E2 7DG',
		admin_district: 'Tower Hamlets',
		country: 'England'
	},
	EH11YZ: {
		latitude: 55.9,
		longitude: -3.2,
		postcode: 'EH1 1YZ',
		admin_district: 'City of Edinburgh',
		country: 'Scotland'
	},
	BT11AA: {
		latitude: 54.6,
		longitude: -5.9,
		postcode: 'BT1 1AA',
		admin_district: 'Belfast',
		country: 'Northern Ireland'
	}
};
const registers = inventedRegisters();
const find = (input: PeerSearchInput) => findPeers(input, asD1(registers));
const asked: string[] = [];

beforeEach(() => {
	asked.length = 0;
	vi.stubGlobal('fetch', async (input: string) => {
		asked.push(new URL(input).hostname);
		const place = places[decodeURIComponent(input.split('/').at(-1)!)];
		return place ? Response.json({ result: place }) : Response.json({}, { status: 404 });
	});
});
afterAll(() => {
	vi.unstubAllGlobals();
	registers.close();
});

describe('findPeers', () => {
	it('gives status, income, purpose and the date of the register for a charity number', async () => {
		const { focus, searchError } = await find({ number: '1000001' });
		expect(focus).toMatchObject({
			name: 'Marsh Lane Youth Club',
			status: 'registered',
			income: 82_000,
			accountsTo: '2026-03-31',
			registerName: 'the register for England and Wales',
			asOf: '2026-12-25'
		});
		expect(focus?.description).toContain('Youth football');
		// The invented postcode is unknown to Postcodes.io, so the register's own point is used.
		expect(searchError).toBeNull();
	});

	it('finds charities like it, and only asks another service where a postcode is', async () => {
		const { peers, source } = await find({ number: '1000001', postcode: 'E2 7DG' });
		expect(peers.map((p) => p.name)).toContain('Riverside Football for All');
		expect(peers.map((p) => p.number)).not.toContain('1000001');
		expect(peers[0].distanceMiles).toBeTypeOf('number');
		expect(source?.asOf).toBe('2026-12-25');
		expect(new Set(asked)).toEqual(new Set(['api.postcodes.io']));
	});

	it('widens to charities with some of the words when few have them all', async () => {
		expect((await find({ q: 'football' })).peers.map((p) => p.name)).not.toContain(
			'Quiet Garden Trust'
		);
		const names = (await find({ q: 'garden football' })).peers.map((p) => p.name);
		expect(names).toContain('Quiet Garden Trust');
		expect(names).toContain('Marsh Lane Youth Club');
	});

	it('keeps a missing income missing', async () => {
		const garden = (await find({ q: 'garden' })).peers[0];
		expect(garden).toMatchObject({ income: null, sizeBand: 'Unknown size', warning: 'insolvent' });
	});

	it('says when a charity was removed or is insolvent', async () => {
		const removed = await find({ number: '1000007' });
		expect(removed.focus?.status).toBe('removed');
		expect(removed.searchError).toContain(
			'was removed from the register for England and Wales on 29 Feb 2024'
		);
		expect((await find({ number: '1000006' })).searchError).toContain(
			'says that Quiet Garden Trust is insolvent.'
		);
	});

	it('says that no charity has a number', async () => {
		const result = await find({ q: 'food', number: '1999999' });
		expect(result.focus).toBeNull();
		expect(result.searchError).toContain(
			'The register for England and Wales has no charity with the number 1999999'
		);
	});

	it.each(['99999999', 'abc', 'NIC999999'])(
		'blames no register for %s, which is not a charity number',
		async (number) => {
			const { focus, searchError } = await find({ q: 'food', number });
			expect(focus).toBeNull();
			expect(searchError).toBe(
				`${number} is not a charity number in any part of the UK, so nothing here uses it. Check the number.`
			);
		}
	);

	it.each(['sc', 'ni', 'ew'] as const)(
		'reads an English number whichever register is chosen (%s)',
		async (country) => {
			expect((await find({ number: '1000001', country })).focus?.name).toBe(
				'Marsh Lane Youth Club'
			);
		}
	);

	it.each(['sc', 'ni', 'ew'] as const)(
		'knows a Northern Irish number whichever register is chosen (%s)',
		async (country) => {
			expect((await find({ number: 'NIC100123', country })).searchError).toContain(
				'does not hold the register for Northern Ireland'
			);
		}
	);

	it.each(['1,000,001', '1 000 001', 'GB-CHC-1000001', '01000001'])(
		'finds the charity for %s, however it is spelled',
		async (number) => {
			expect((await find({ number })).focus?.name).toBe('Marsh Lane Youth Club');
		}
	);

	it('reads a linked charity with a long dash as part of its main charity', async () => {
		expect((await find({ number: '1000001–1' })).focus?.name).toBe('Marsh Lane Youth Club');
	});

	it.each(['SC012345', 'sc 012345', 'SC-012345', 'sc – 012345'])(
		'reads %s as Scottish whichever register is chosen',
		async (number) => {
			expect((await find({ number })).focus?.name).toBe('Glen Football Trust');
		}
	);

	it('says so when the charity is on another register than the one searched', async () => {
		const other =
			'The number SC012345 belongs to the Scottish Charity Register, but this search covers the register for England and Wales.';
		expect((await find({ number: 'SC012345' })).searchError).toContain(other);
		expect((await find({ number: 'SC012345', country: 'sc' })).searchError).toBeNull();
		// One notice is enough when the postcode already gives the reason.
		expect((await find({ number: 'SC012345', postcode: 'EH1 1YZ' })).searchError).not.toContain(
			other
		);
	});

	it('points to the right register for a postcode in another country', async () => {
		expect((await find({ q: 'food', postcode: 'EH1 1YZ' })).searchError).toContain(
			'EH1 1YZ is in Scotland'
		);
	});

	it('says when it cannot place a postcode, and searches everywhere', async () => {
		const result = await find({ q: 'football', postcode: 'ZZ9 9ZZ' });
		expect(result.searchError).toContain(
			'could not find the postcode ZZ9 9ZZ, so these charities come from the whole register'
		);
		expect(result.peers.length).toBeGreaterThan(0);
	});

	it('says which register is not loaded, and blames nobody’s number for it', async () => {
		expect((await find({ q: 'food', country: 'ni', postcode: 'BT1 1AA' })).searchError).toMatch(
			/does not hold the register for Northern Ireland/
		);
		expect((await find({ number: '100123', country: 'ni' })).searchError).not.toMatch(
			/no charity with the number/
		);
		const none = await findPeers({ q: 'food', number: '1000001' }, undefined);
		expect(none.searchError).toMatch(/no charity register yet/);
		expect(none.searchError).not.toMatch(/no charity with the number/);
		expect(none.source).toBeNull();
	});
});

describe('the order, when more charities match than the closest 100', () => {
	const many = inventedRegisters();
	const table = 'register_0123456789abcdef';
	const add = many.prepare(
		`INSERT INTO ${table}(id, name, status, income, purpose, lat, lng) VALUES (?, ?, 'registered', ?, ?, ?, -0.069)`
	);
	// 150 small clubs are the closest match. Five big charities next door only mention chess in passing.
	for (let i = 0; i < 150; i++) add.run(1100000 + i, `Chess Club ${i}`, 1000 + i, 'Chess.', 51.54);
	const passing =
		'A hall for the whole neighbourhood, with music, dance, cooking, language and chess classes every week of the year.';
	for (let i = 0; i < 5; i++)
		add.run(1200000 + i, `Big Trust ${i}`, 9_000_000 - i, passing, 51.529);
	many.exec(`INSERT INTO ${table}_text(${table}_text) VALUES('rebuild')`);
	afterAll(() => many.close());
	const first = async (input: PeerSearchInput) => {
		const { peers, orderedAmong, totalCount } = await findPeers(
			{ postcode: 'E2 7DG', ...input },
			asD1(many)
		);
		return {
			names: peers
				.slice(0, 5)
				.map((p) => p.name)
				.sort(),
			orderedAmong,
			totalCount
		};
	};
	const big = [0, 1, 2, 3, 4].map((i) => `Big Trust ${i}`);

	it('sorts every charity that matches the words someone typed', async () => {
		expect((await first({ q: 'chess' })).names).not.toContain('Big Trust 0');
		for (const sort of ['distance', 'income'] as const)
			expect(await first({ q: 'chess', sort })).toEqual({
				names: big,
				orderedAmong: null,
				totalCount: 155
			});
	});

	it('keeps to the closest matches for a charity’s own description, and says so', async () => {
		const result = await first({ number: '1100000', sort: 'income' });
		expect(result.orderedAmong).toBe(100);
		expect(result.names).not.toContain('Big Trust 0');
		expect((await first({ number: '1100000' })).orderedAmong).toBeNull();
	});
});

it('leaves out school funds and parent groups, and keeps charities that work with schools', () => {
	for (const [name, purpose] of [
		['Elm Primary School Fund', null],
		['Elm Pre-School', null],
		['Elm Fund', 'We are the parent teacher association.'],
		['Friends of Elm', 'Raises money for Elm School.']
	] as const)
		expect(isSchoolOrPtaNoise(name, purpose), name).toBe(true);
	for (const [name, purpose] of [
		['Calm Minds', 'Counselling for primary school children.'],
		['Elm Village Hall', 'Home to a pre-school and a youth club.'],
		['Friends of Elm Park', 'Looks after the park.']
	] as const)
		expect(isSchoolOrPtaNoise(name, purpose), name).toBe(false);
});
