/**
 * Invented answers for the outside services the app reads, so the browser tests need no network.
 * The invented charity registers are in `tests/fixtures/register.sql`.
 */
const places = [
	['E8 1DY', 51.545, -0.055, 'Hackney'],
	['E2 7DG', 51.529, -0.069, 'Tower Hamlets'],
	['E1 6AN', 51.517, -0.074, 'Tower Hamlets'],
	['E3 5TU', 51.532, -0.032, 'Tower Hamlets']
].map(([postcode, latitude, longitude, admin_district]) => ({
	postcode,
	latitude,
	longitude,
	admin_district,
	region: 'London',
	country: 'England'
}));
const reply = (body, status = 200) => Response.json(body, { status });

function answer(url, init) {
	if (url.hostname === 'api.postcodes.io') {
		const code = decodeURIComponent(url.pathname.split('/').at(-1))
			.replace(/\s/g, '')
			.toUpperCase();
		const found = places.find((p) => p.postcode.replace(' ', '') === code);
		return found ? reply({ result: found }) : reply({}, 404);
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
					service_at_locations: [
						{ location: { name: 'Elm Hall', latitude: 52.7, longitude: -2.75 } }
					]
				},
				{
					id: 'gone',
					name: 'Friday choir',
					status: 'inactive',
					organization: { name: 'Elm Street Centre' }
				},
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
