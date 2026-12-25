import { env } from 'cloudflare:workers';
import { typedNumber } from '#lib/funding/identifiers.js';
import { INCOME_PRESETS, RADIUS_OPTIONS } from '#lib/data/peers.js';
import { findPeers, type PeerSearch } from '#lib/server/charity.js';
import { llmConfigured } from '#lib/server/llm.js';

const REGISTERED_AFTER = [1, 3, 5, 10, 20];

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T {
	return allowed.find((option) => option === value) ?? allowed[0];
}

function readFilters(params: URLSearchParams) {
	const text = (key: string, max: number) => (params.get(key) ?? '').trim().slice(0, max);
	const number = (key: string) => {
		const value = params.get(key);
		return value && Number.isFinite(Number(value)) ? Number(value) : null;
	};
	const radius = number('radius');
	const registered = number('registered');
	return {
		q: text('q', 200),
		number: typedNumber(text('number', 24)),
		postcode: text('postcode', 10),
		radius: RADIUS_OPTIONS.find((r) => r === radius) ?? 5,
		size: INCOME_PRESETS.find((p) => p.id === params.get('size'))?.id ?? 'any',
		country: oneOf(params.get('country'), ['ew', 'sc', 'ni'] as const),
		sort: oneOf(params.get('sort'), ['match', 'distance', 'income'] as const),
		hasWebsite: params.get('website') === '1',
		hasAccounts: params.get('accounts') === '1',
		includeSchools: params.get('schools') === '1',
		registeredAfter: REGISTERED_AFTER.find((y) => y === registered) ?? null,
		limit: Math.min(28, Math.max(10, number('limit') ?? 20))
	};
}

export type Filters = ReturnType<typeof readFilters>;

async function search(filters: Filters): Promise<PeerSearch> {
	const size = INCOME_PRESETS.find((p) => p.id === filters.size)!;
	try {
		return await findPeers(
			{
				...filters,
				excludeSchoolPta: !filters.includeSchools,
				incomeMin: size.min,
				incomeMax: size.max
			},
			env.DB as D1Database | undefined
		);
	} catch (error) {
		console.error('Charity search failed', error);
		return {
			focus: null,
			peers: [],
			origin: null,
			mapPoints: [],
			tagsUsed: [],
			totalCount: 0,
			orderedAmong: null,
			source: null,
			searchError: 'The charity search failed. Try again in a moment.'
		};
	}
}

export function load({ url }: { url: URL }) {
	const filters = readFilters(url.searchParams);
	const searched = Boolean(filters.q || filters.number || filters.postcode);
	return {
		filters,
		searched,
		draftSummariesUseAi: llmConfigured(),
		// Not awaited: a slow register must not hold up the funding rules.
		search: searched ? search(filters) : null
	};
}
