import { describe, expect, it } from 'vitest';
import { loadServicePage } from '../server/service-feed.ts';
import { reportLink, SERVICE_FEEDS, type ServiceFeed } from './feeds.ts';
import { freshness } from './freshness.ts';
import { readService, readServicePage, type ServiceRecord } from './services.ts';

const full = {
	id: 's1',
	name: 'Lunch club',
	description: '<p>Hot meals &amp; company</p>',
	status: 'active',
	email: 'lunch@example.org',
	url: 'example.org/lunch',
	minimum_age: 60,
	assurer_email: 'jo.bloggs@example.org',
	assured_date: '2026-10-01',
	last_modified: '2026-11-02T10:00:00Z',
	organization: { name: 'Elm Street Centre' },
	contacts: [{ id: 'c', name: 'Jo Bloggs', email: 'jo.bloggs@example.org' }],
	phones: [{ id: 'p', number: '"01234 567890"' }],
	cost_options: [{ id: 'o', amount: 0 }],
	service_at_locations: [
		{
			id: 'l',
			schedules: [{ description: 'Tuesdays 12 to 2' }],
			location: {
				name: 'Elm Hall',
				latitude: 51.5,
				longitude: -0.1,
				addresses: [{ city: 'London', postal_code: 'E1 1AA' }]
			}
		}
	]
};

describe('readService', () => {
	it('keeps what signposting needs and no named person', () => {
		const service = readService(full) as ServiceRecord;
		expect(service).toMatchObject({
			organisation: 'Elm Street Centre',
			description: 'Hot meals & company',
			phone: '01234 567890',
			url: 'https://example.org/lunch',
			who: 'Ages 60 and over',
			cost: 'Listed as free',
			when: 'Tuesdays 12 to 2',
			locations: [{ lat: 51.5, lng: -0.1, label: 'Elm Hall, London, E1 1AA' }],
			assuredOn: '2026-10-01',
			missing: []
		});
		expect(JSON.stringify(service)).not.toMatch(/bloggs/i);
	});

	it('says what the publisher left out', () => {
		const service = readService({ id: 'a', name: 'Advice', url: 'https://example.org' });
		expect(service).toMatchObject({
			cost: null,
			missing: ['where it runs', 'cost', 'who it is for', 'opening times']
		});
	});

	it('leaves out services nobody can contact, and says which are closed', () => {
		expect(readService({ id: 'a', name: 'Advice' })).toBe('no-contact');
		expect(readService({ id: 'a', name: 'Advice', url: 'javascript:alert(1)' })).toBe('no-contact');
		for (const status of ['inactive', 'Defunct'])
			expect(readService({ ...full, status })).toMatchObject({
				name: 'Lunch club',
				status: 'closed'
			});
	});

	it('does not put an unknown location at 0,0', () => {
		const service = readService({
			...full,
			service_at_locations: [{ location: { latitude: 0, longitude: 0 } }]
		}) as ServiceRecord;
		expect(service.locations).toEqual([]);
	});
});

describe('readServicePage', () => {
	it('counts the records it skips', () => {
		const page = readServicePage({
			total_items: 41,
			total_pages: 3,
			page_number: 2,
			contents: [full, { id: 'x', name: 'No contact' }, { id: 'y' }]
		});
		expect(page).toMatchObject({
			page: 2,
			totalPages: 3,
			totalItems: 41,
			skipped: { noContact: 1, unreadable: 1 }
		});
		expect(page.services).toHaveLength(1);
	});
	it('keeps the first of two services with the same ID', () => {
		const page = readServicePage([full, { ...full, name: 'Again' }]);
		expect(page.services.map((s) => s.name)).toEqual(['Lunch club']);
	});
	it('refuses something that is not a service list', () => {
		expect(() => readServicePage({ hello: 'world' })).toThrow(/Open Referral UK v3/);
	});
});

describe('reportLink', () => {
	const feed = SERVICE_FEEDS.find((f) => f.id === 'shropshire')!;
	it('writes to the publisher of the data, with only what is wrong already named', () => {
		const link = new URL(reportLink(feed, readService(full) as ServiceRecord)!);
		expect(link.protocol + link.pathname).toBe('mailto:directory@shropshire.gov.uk');
		expect(link.searchParams.get('subject')).toBe(
			'Shropshire Council: problem with the listing “Lunch club”'
		);
		expect(link.searchParams.get('body')).toContain(
			'Directory: Shropshire Council (shropshire.openplace.directory)\nListing: Lunch club\nOrganisation: Elm Street Centre\nRecord: s1\n'
		);
		expect(link.href).not.toContain('+');
	});
	it('names the directory even when no listing is chosen', () => {
		const link = new URL(reportLink(feed)!);
		expect(link.searchParams.get('subject')).toBe('Shropshire Council: problem with a listing');
	});
	it('gives no link when the publisher names no contact', () => {
		expect(reportLink({ ...feed, reportTo: null }, readService(full) as ServiceRecord)).toBeNull();
	});
});

describe('loadServicePage', () => {
	const feed: ServiceFeed = {
		id: 'f',
		name: 'Feed',
		covers: '',
		baseUrl: 'https://feed.example/v3',
		searchParam: 'text',
		publisher: 'A council',
		reportTo: null
	};
	const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

	it('reads each service on its own when the list is short, and survives one failing', async () => {
		const { service_at_locations: _, ...short } = full;
		const asked: string[] = [];
		const page = await loadServicePage(feed, { search: 'lunch', page: 1 }, async (input) => {
			const url = String(input);
			asked.push(url);
			if (url.endsWith('/services/s1')) return reply(full);
			if (url.endsWith('/services/s2')) return reply({}, 500);
			return reply({ contents: [short, { ...short, id: 's2' }], total_pages: 1, total_items: 2 });
		});
		expect(asked[0]).toBe('https://feed.example/v3/services?page=1&per_page=20&text=lunch');
		expect(page.services.map((s) => s.locations.length)).toEqual([1, 0]);
	});
	it('names itself, because one directory refuses a request that does not', async () => {
		let agent: string | null = null;
		await loadServicePage(feed, { search: '', page: 1 }, async (_input, init) => {
			agent = new Headers(init?.headers).get('user-agent');
			return reply({ contents: [] });
		});
		expect(agent).toBeTruthy();
	});
	it('does not send a search to a feed that would ignore it', async () => {
		let asked = '';
		await loadServicePage(
			{ ...feed, searchParam: null },
			{ search: 'lunch', page: 2 },
			async (input) => {
				asked = String(input);
				return reply({ contents: [] });
			}
		);
		expect(asked).toBe('https://feed.example/v3/services?page=2&per_page=20');
	});
	it('gives no total when the feed only links to the next page', async () => {
		const page = await loadServicePage(feed, { search: '', page: 1 }, async () =>
			reply({
				contents: [full],
				total_items: 1,
				total_pages: 1,
				nextUrl: 'https://feed.example/next'
			})
		);
		expect([page.totalItems, page.totalPages]).toEqual([null, null]);
	});
	it('reports a feed that is down', async () => {
		await expect(
			loadServicePage(feed, { search: '', page: 1 }, async () => reply({}, 503))
		).rejects.toThrow('503');
	});
});

describe('freshness', () => {
	const now = new Date('2026-12-25T00:00:00Z');
	const level = (assuredOn: string | null, modifiedOn: string | null = null) =>
		freshness({ assuredOn, modifiedOn }, now).level;
	it('goes by the date somebody checked', () => {
		expect([level('2026-10-01'), level('2026-02-01'), level('2020-01-01'), level(null)]).toEqual([
			'recent',
			'ageing',
			'old',
			'unknown'
		]);
	});
	it('never calls a record recent because it changed', () => {
		expect(level(null, '2026-12-24')).toBe('ageing');
		expect(freshness({ assuredOn: null, modifiedOn: '2026-12-24' }, now).label).toContain(
			'no check recorded'
		);
	});
	it('ignores a date in the future', () => {
		expect(level('2027-06-01')).toBe('unknown');
	});
});
