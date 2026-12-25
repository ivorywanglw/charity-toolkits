import { beforeEach, describe, expect, it } from 'vitest';
import {
	awardId,
	awardWindow,
	charityNumber,
	clearFundersCache,
	commonFunders,
	funderFacts,
	getFunders,
	provenance,
	publisherCount,
	shardKey
} from './funders.js';

const COLUMNS = ['funder_id', 'awards_5y', 'gbp_5y', 'last_year'];

/** A tiny copy in the published file shapes. */
const FILES: Record<string, unknown> = {
	'/funding/index.json': {
		as_of: '2026-12-25',
		window: { start: '2021-12-26', end: '2026-12-25' }
	},
	'/funding/funders.json': [
		{ id: 'GB-CHC-1035628', name: 'City Bridge Foundation' },
		{ id: 'GB-GOR-PB188', name: 'The National Lottery Community Fund' }
	],
	'/funding/links/83.json': {
		columns: COLUMNS,
		recipients: {
			'GB-CHC-1164883': [
				['GB-CHC-1035628', 2, 120000, 2024],
				['GB-GOR-PB188', 1, 10000, 2023],
				['GB-UNKNOWN-1', 1, 500, 2022]
			]
		}
	},
	// Columns in a different order: the loader must read by header, not by position.
	'/funding/links/45.json': {
		columns: ['last_year', 'gbp_5y', 'funder_id', 'awards_5y'],
		recipients: { 'GB-SC-SC012345': [[2025, 30000, 'GB-CHC-1035628', 1]] }
	},
	'/funding/links/00.json': { columns: COLUMNS, recipients: {} },
	'/funding/licences.json': {
		columns: ['publisher', 'licence_url', 'awards'],
		rows: [
			['City Bridge Foundation', 'https://creativecommons.org/licenses/by/4.0/', 5],
			['City Bridge Foundation', 'https://creativecommons.org/licenses/by-sa/4.0/', 1]
		]
	},
	'/funding/provenance.json': [{ source_id: 'grantnav-uk', evidence_type: 'administrative_count' }]
};

let requests: string[] = [];
let failNext = new Set<string>();

const fakeFetch = (async (input: RequestInfo | URL) => {
	const url = String(input);
	requests.push(url);
	if (failNext.delete(url)) return new Response('boom', { status: 503 });
	if (!(url in FILES)) return new Response('not found', { status: 404 });
	return new Response(JSON.stringify(FILES[url]));
}) as typeof fetch;

beforeEach(() => {
	clearFundersCache();
	requests = [];
	failNext = new Set();
});

describe('identifiers', () => {
	it('reads the three UK charity registers, and nothing else', () => {
		expect(awardId('GB-CHC-1164883')).toBe('GB-CHC-1164883');
		expect(awardId(' 1164883 ')).toBe('GB-CHC-1164883');
		expect(awardId('SC012345')).toBe('GB-SC-SC012345');
		expect(awardId('GB-SC-SC012345')).toBe('GB-SC-SC012345');
		expect(awardId('100123')).toBe('GB-NIC-100123');
		expect(awardId('NIC100123')).toBe('GB-NIC-100123');
		// A linked charity's awards are counted under its main charity.
		expect(awardId('GB-CHC-219432-49')).toBe('GB-CHC-219432');
		for (const other of ['GB-COH-01234567', 'not-a-charity', '205', ''])
			expect(awardId(other)).toBeNull();
	});

	it('finds the file from the last two digits', () => {
		expect(shardKey('GB-CHC-230260')).toBe('60');
		expect(shardKey('GB-SC-SC012345')).toBe('45');
		expect(shardKey('GB-NIC-100123')).toBe('23');
	});

	it('reads a plain number for the England and Wales extracts', () => {
		expect(charityNumber(' gb-chc-01164883 ')).toBe(1164883);
		expect(charityNumber('GB-COH-01234567')).toBeNull();
		expect(charityNumber('GB-CHC-0')).toBeNull();
	});
});

describe('getFunders', () => {
	it('returns the links from the right file, with names', async () => {
		const funders = (await getFunders('GB-CHC-1164883', fakeFetch))!;
		expect(requests).toContain('/funding/links/83.json');
		expect(funders[0]).toEqual({
			funderId: 'GB-CHC-1035628',
			funderName: 'City Bridge Foundation',
			grants: 2,
			amountGbp: 120000,
			lastYear: 2024
		});
		expect(funders[2].funderName).toBeNull();
	});

	it('covers Scottish charities, and reads columns by header', async () => {
		expect((await getFunders('SC012345', fakeFetch))![0]).toMatchObject({
			funderId: 'GB-CHC-1035628',
			grants: 1,
			amountGbp: 30000,
			lastYear: 2025
		});
	});

	it('returns [] for a charity with no awards, and null for a wrong identifier without fetching', async () => {
		expect(await getFunders('GB-CHC-1000000', fakeFetch)).toEqual([]);
		requests = [];
		expect(await getFunders('GB-COH-01234567', fakeFetch)).toBeNull();
		expect(requests).toEqual([]);
	});

	it('reads each file once, and tries again after a failure', async () => {
		failNext.add('/funding/links/83.json');
		await expect(getFunders('GB-CHC-1164883', fakeFetch)).rejects.toThrow(/HTTP 503/);
		await Promise.all([1, 2].map(() => getFunders('GB-CHC-1164883', fakeFetch)));
		expect(requests.filter((u) => u.endsWith('/83.json'))).toHaveLength(2);
		expect(requests.filter((u) => u.endsWith('/funders.json'))).toHaveLength(1);
	});
});

it('lists the funders that two charities have in common, across registers', async () => {
	expect(await commonFunders('GB-CHC-1164883', 'SC012345', fakeFetch)).toEqual([
		{
			funderId: 'GB-CHC-1035628',
			funderName: 'City Bridge Foundation',
			a: { grants: 2, amountGbp: 120000 },
			b: { grants: 1, amountGbp: 30000 },
			grants: 3,
			amountGbp: 150000
		}
	]);
	expect(await commonFunders('GB-CHC-1164883', 'GB-CHC-1000000', fakeFetch)).toEqual([]);
	expect(await commonFunders('GB-CHC-1164883', 'not-a-charity', fakeFetch)).toBeNull();
});

it('gives the dates, facts, publishers and sources', async () => {
	expect(await awardWindow(fakeFetch)).toEqual({ start: '2021-12-26', end: '2026-12-25' });
	expect((await funderFacts(fakeFetch)).get('GB-GOR-PB188')?.name).toBe(
		'The National Lottery Community Fund'
	);
	expect(await publisherCount(fakeFetch)).toBe(1);
	expect((await provenance(fakeFetch))[0].source_id).toBe('grantnav-uk');
});
