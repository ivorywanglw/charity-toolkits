/**
 * Invented answers for the outside services the app reads, so the browser tests need no network.
 * Every charity, trustee and service here is made up.
 */
const TRUSTEES = ['Alex Example', 'Sam Sample'];
const charities = [
	['1000001', 'Marsh Lane Youth Club', 82_000, 'E8 1DY', 51.545, -0.055, 'Hackney'],
	['1000002', 'Riverside Football for All', 140_000, 'E2 7DG', 51.529, -0.069, 'Tower Hamlets'],
	['1000003', 'Canal Street Young People', 61_000, 'E1 6AN', 51.517, -0.074, 'Tower Hamlets'],
	['1000005', 'Shared Office Football Trust', 75_000, 'E8 1DY', 51.545, -0.055, 'Hackney'],
	['1000004', 'Bow Youth Sports Project', 230_000, 'E3 5TU', 51.532, -0.032, 'Tower Hamlets']
].map(([number, name, income, postcode, lat, lng, district], i) => ({
	number,
	postcode,
	lat,
	lng,
	district,
	hit: {
		id: `ew/${number}`,
		url: `https://opencharities.uk/ew/${number}`,
		json_url: `https://opencharities.uk/ew/${number}.json`,
		name,
		charity_number: number,
		country: 'ew',
		status: 'active',
		latest_income: income,
		postcode,
		town: 'London',
		about: 'Youth football and evening sessions for young people in east London.',
		distance_miles: i + 0.5
	},
	detail: {
		name,
		charity_number: number,
		activities: 'Youth football and evening sessions for young people in east London.',
		latest_income: income,
		postcode,
		lat,
		lng,
		website: `https://${number}.example.org`,
		classifications: [{ type: 'What', description: 'Amateur sport' }],
		trustees: i < 2 ? TRUSTEES.map((name) => ({ name })) : [{ name: `Trustee ${number}` }]
	}
}));

const place = (c) => ({
	latitude: c.lat,
	longitude: c.lng,
	postcode: c.postcode,
	admin_district: c.district,
	region: 'London'
});
const sameCode = (code) => (c) => c.postcode.replace(/\s/g, '') === code.replace(/\s/g, '').toUpperCase();
const reply = (body, status = 200) => Response.json(body, { status });

function answer(url, init) {
	if (url.hostname === 'opencharities.uk') {
		if (url.pathname === '/search.json')
			return reply({ results: charities.map((c) => c.hit), count: charities.length });
		const found = charities.find((c) => url.pathname === `/ew/${c.number}.json`);
		return found ? reply(found.detail) : reply({}, 404);
	}
	if (url.hostname === 'api.postcodes.io') {
		if (init?.method === 'POST')
			return reply({
				result: JSON.parse(init.body).postcodes.map((query) => {
					const found = charities.find(sameCode(query));
					return { query, result: found ? place(found) : null };
				})
			});
		const found = charities.find(sameCode(decodeURIComponent(url.pathname.split('/').at(-1))));
		return found ? reply({ result: place(found) }) : reply({}, 404);
	}
	if (url.hostname === 'shropshire.openplace.directory') {
		// The real directory has pages it cannot serve, with good ones after them.
		if (url.searchParams.get('page') === '2') return reply({}, 500);
		return reply({
			total_items: 3,
			total_pages: 3,
			page_number: 1,
			contents: [
				{
					id: 'lunch',
					name: 'Tuesday lunch club',
					status: 'active',
					url: 'https://lunch.example.org',
					last_modified: '2024-01-10T10:00:00Z',
					organization: { name: 'Elm Street Centre' },
					phones: [{ number: '01234 567890' }],
					service_at_locations: [{ location: { name: 'Elm Hall', latitude: 52.7, longitude: -2.75 } }]
				},
				{ id: 'gone', name: 'Friday choir', status: 'inactive', organization: { name: 'Elm Street Centre' } },
				{ id: 'silent', name: 'No contact details', status: 'active', service_at_locations: [] }
			]
		});
	}
	return null;
}

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
	const url = new URL(input instanceof Request ? input.url : String(input));
	return answer(url, init) ?? realFetch(input, init);
};
