/** Points plotted on the Peers map (shared client + server). */
export type MapPoint = {
	id: string;
	kind: 'origin' | 'focus' | 'peer';
	name: string;
	lat: number;
	lng: number;
	score?: number;
	distanceKm?: number | null;
	postcode?: string | null;
	href?: string;
	purpose?: string;
	area?: string;
	tags?: string[];
	sizeBand?: string;
	number?: string;
};

/** Geographic bounding box from the map viewport. */
export type MapBounds = {
	north: number;
	south: number;
	east: number;
	west: number;
};

export function inBounds(point: { lat: number; lng: number }, bounds: MapBounds) {
	return (
		point.lat <= bounds.north &&
		point.lat >= bounds.south &&
		point.lng <= bounds.east &&
		point.lng >= bounds.west
	);
}

/** Broader purpose vocabulary for search autocomplete. */
export const PURPOSE_SUGGESTIONS = [
	'refugees',
	'homelessness',
	'food poverty',
	'mental health',
	'children education',
	'older people',
	'community advice',
	'environment climate',
	'advice advocacy',
	'arts culture',
	'asylum seekers',
	'benefits welfare',
	'cancer support',
	'carers support',
	'children young people',
	'community centre',
	'counselling wellbeing',
	'debt money advice',
	'disability support',
	'domestic abuse',
	'education training',
	'employment skills',
	'environment conservation',
	'families parenting',
	'food bank',
	'health wellbeing',
	'housing advice',
	'literacy learning',
	'migration support',
	'poverty hardship',
	'refugees asylum',
	'social care',
	'sports recreation',
	'substance misuse',
	'veterans armed forces',
	'women support',
	'youth services'
] as const;

export const RADIUS_OPTIONS = [1, 3, 5, 10, 15, 25] as const;

export const INCOME_PRESETS = [
	{ id: 'any', label: 'Any size', min: null as number | null, max: null as number | null },
	{ id: 'micro', label: 'Under £100k', min: null, max: 100_000 },
	{ id: 'small', label: '£100k–£500k', min: 100_000, max: 500_000 },
	{ id: 'medium', label: '£500k–£1m', min: 500_000, max: 1_000_000 },
	{ id: 'large', label: '£1m–£10m', min: 1_000_000, max: 10_000_000 },
	{ id: 'major', label: 'Over £10m', min: 10_000_000, max: null }
] as const;

export const MAP_REGIONS = [
	{ id: 'uk', label: 'Whole UK', bounds: { north: 59.4, south: 49.8, east: 1.8, west: -8.7 } },
	{ id: 'london', label: 'London', bounds: { north: 51.7, south: 51.28, east: 0.35, west: -0.55 } },
	{
		id: 'manchester',
		label: 'Manchester',
		bounds: { north: 53.55, south: 53.38, east: -2.1, west: -2.4 }
	},
	{
		id: 'bristol',
		label: 'Bristol',
		bounds: { north: 51.52, south: 51.4, east: -2.5, west: -2.7 }
	},
	{
		id: 'birmingham',
		label: 'Birmingham',
		bounds: { north: 52.55, south: 52.4, east: -1.75, west: -2.05 }
	}
] as const;

export function incomeBand(income: number): string {
	if (income < 100_000) return 'Under £100k';
	if (income < 500_000) return '£100k–£500k';
	if (income < 1_000_000) return '£500k–£1m';
	if (income < 10_000_000) return '£1m–£10m';
	return 'Over £10m';
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
	const toRad = (d: number) => (d * Math.PI) / 180;
	const R = 6371;
	const dLat = toRad(b.lat - a.lat);
	const dLng = toRad(b.lng - a.lng);
	const lat1 = toRad(a.lat);
	const lat2 = toRad(b.lat);
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
	return 2 * R * Math.asin(Math.sqrt(h));
}
