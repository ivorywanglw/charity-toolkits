/**
 * Real London data for Expansion candidates, read through the static Place loaders:
 *
 * - need: one indicator at borough level, either published at borough level or the borough summary the
 *   indicators export provides (published, official summary, or derived from numerators and
 *   denominators). Never re-aggregated here, never averaged from rates;
 * - provision: charities whose self-declared area of operation lists the borough (national and
 *   Throughout London charities excluded), tagged in one UK-CAT top-level category, per 10,000 usual
 *   residents (Census 2021 TS007, borough figure). Registered addresses are never used.
 *
 * Every function takes an optional `fetchFn` (pass SvelteKit's `fetch` in a load function). Nothing is
 * fetched at import time. Missing values stay null ("No data"), distinct from a real zero.
 */
import { LONDON_BOROUGHS } from '#lib/place/boroughs.js';
import {
	getBoroughProvision,
	listUkcatCategories,
	provenance as charitiesProvenance
} from '#lib/place/real/charities.js';
import {
	areaStatus,
	getIndicator,
	listIndicators,
	listThemes,
	periodText,
	type AreaValueStatus,
	type IndicatorLevelBasis,
	type IndicatorMeta,
	type IndicatorValueType
} from '#lib/place/real/indicators.js';
import type { AreaLevel, Provenance } from '#lib/place/types.js';

/** Census 2021 usual resident population, borough figure: the denominator for provision per 10,000. */
export const POPULATION_INDICATOR_ID = 'c21_pop_usual_residents';
export const DEFAULT_INDICATOR_ID = 'census21_disabled_limited_a_lot';
export const DEFAULT_ACTIVITY_ID = 'HE';

/** Ordinal positions (ranks, deciles) are not offered: no rankings, and their direction is reversed. */
const EXCLUDED_VALUE_TYPES: ReadonlySet<IndicatorValueType> = new Set(['rank', 'decile']);

export type NeedIndicator = {
	id: string;
	/** Label of the borough figure (an official summary can be a different measure from the native one). */
	label: string;
	unit: string;
	valueType: IndicatorValueType;
	/** When set, value = numerator / denominator × multiplier. */
	multiplier: number | null;
	numeratorLabel: string | null;
	denominatorLabel: string | null;
	theme: string;
	themeLabel: string;
	/** What it counts, in plain words. */
	counts: string;
	/** Why a charity would look at it. */
	why: string;
	nativeResolution: AreaLevel;
	/** How the borough figure was produced. */
	boroughBasis: IndicatorLevelBasis;
	/** null: neutral context (a larger share is not in itself worse). */
	higherIsWorse: boolean | null;
	period: string;
	caveats: string | null;
};

/** A UK-CAT top-level category: charities tagged in it count as relevant provision. */
export type Activity = {
	/** UK-CAT top-level code, e.g. `HE`. */
	id: string;
	code: string;
	label: string;
	/** London charities (whole export) with at least one tag in this category. */
	charities: number;
};

/** Where a borough's provision count comes from. Every borough uses declared areas of operation. */
export type ProvisionSource = 'declared_area';

export type ExpansionRow = {
	code: string;
	name: string;
	need: {
		numerator: number | null;
		denominator: number | null;
		/** null unless `status` is `available`. Zero is a real value. */
		value: number | null;
		status: AreaValueStatus;
	};
	provision: {
		/** Local charities tagged in the category. null when the borough has no provision row. */
		count: number | null;
		/** Every local charity listing the borough, tagged or not. */
		localTotal: number | null;
		/** Census 2021 usual residents. */
		residents: number | null;
		/** count / residents * 10,000; null when either is missing. Zero is a real value. */
		per10k: number | null;
		source: ProvisionSource;
		nationalExcluded: boolean;
	};
};

export type ExpansionData = {
	indicator: NeedIndicator;
	activity: Activity;
	rows: ExpansionRow[];
	/** Method note for the borough need figure (e.g. derived from LSOA counts). */
	needMethod: string | null;
	needProvenance: Provenance;
	/** Charity provision counts, then UK-CAT. */
	provisionProvenance: Provenance[];
	populationProvenance: Provenance;
	/** Every source above, once each (by source_id), need first. */
	provenance: Provenance[];
};

// ---- indicators -----------------------------------------------------------------------------------

function toNeedIndicator(meta: IndicatorMeta, themeLabel: string): NeedIndicator | null {
	const borough = meta.levels.find((l) => l.level === 'borough');
	if (!borough) return null;
	return {
		id: meta.id,
		label: borough.label ?? meta.label,
		unit: borough.unit ?? meta.unit,
		valueType: meta.value_type,
		multiplier: meta.multiplier,
		numeratorLabel: meta.numerator_label ?? null,
		denominatorLabel: meta.denominator_label ?? null,
		theme: meta.theme,
		themeLabel,
		counts: meta.counts,
		why: meta.why,
		nativeResolution: meta.native_resolution,
		boroughBasis: borough.basis,
		higherIsWorse: meta.higher_is_worse,
		period: periodText(meta),
		caveats: meta.caveats ?? null
	};
}

/**
 * Indicators with a borough figure that can be read as need: every value type except ranks and
 * deciles, and not where a higher value means less need. Sorted by theme (registry order), then label.
 */
export function needIndicatorsFrom(
	metas: readonly IndicatorMeta[],
	themes: readonly { id: string; label: string }[]
): NeedIndicator[] {
	const themeOrder = new Map(themes.map((t, i) => [t.id, i]));
	const themeLabel = new Map(themes.map((t) => [t.id, t.label]));
	const order = (t: string) => themeOrder.get(t) ?? Number.MAX_SAFE_INTEGER;
	return metas
		.filter((m) => !EXCLUDED_VALUE_TYPES.has(m.value_type) && m.higher_is_worse !== false)
		.map((m) => toNeedIndicator(m, themeLabel.get(m.theme) ?? m.theme))
		.filter((i) => i !== null)
		.sort((a, b) => order(a.theme) - order(b.theme) || a.label.localeCompare(b.label, 'en-GB'));
}

export type IndicatorGroup = { theme: string; label: string; indicators: NeedIndicator[] };

/** Consecutive indicators of the same theme, for `<optgroup>`s (input sorted as `needIndicatorsFrom`). */
export function groupByTheme(indicators: readonly NeedIndicator[]): IndicatorGroup[] {
	const groups: IndicatorGroup[] = [];
	for (const i of indicators) {
		const last = groups.at(-1);
		if (last && last.theme === i.theme) last.indicators.push(i);
		else groups.push({ theme: i.theme, label: i.themeLabel, indicators: [i] });
	}
	return groups;
}

/** Plain words for how the borough figure was produced. */
export function boroughBasisText(indicator: NeedIndicator): string {
	if (indicator.nativeResolution === 'borough') return 'published at borough level';
	if (indicator.boroughBasis === 'derived')
		return `borough summary derived from ${indicator.nativeResolution.toUpperCase()} counts (sum of numerators over sum of denominators)`;
	if (indicator.boroughBasis === 'official_summary')
		return 'official borough summary published by the source';
	return `borough figure published by the source (native resolution ${indicator.nativeResolution.toUpperCase()})`;
}

/** Need indicators available at borough level, grouped by theme order then label. */
export async function listNeedIndicators(fetchFn: typeof fetch = fetch): Promise<NeedIndicator[]> {
	const [metas, themes] = await Promise.all([listIndicators(fetchFn), listThemes(fetchFn)]);
	return needIndicatorsFrom(metas, themes);
}

// ---- activities -----------------------------------------------------------------------------------

/** UK-CAT top-level categories, alphabetical by name. */
export async function listActivities(fetchFn: typeof fetch = fetch): Promise<Activity[]> {
	const categories = await listUkcatCategories(fetchFn);
	return categories
		.map((c) => ({ id: c.code, code: c.code, label: c.name, charities: c.charities }))
		.sort((a, b) => a.label.localeCompare(b.label, 'en-GB'));
}

// ---- expansion data -------------------------------------------------------------------------------

const pick = <T extends { id: string }>(
	items: readonly T[],
	id: string,
	fallback: string
): T | undefined =>
	items.find((i) => i.id === id) ?? items.find((i) => i.id === fallback) ?? items[0];

/** One entry per source_id, first wins (ProvenanceNote keys on source_id). */
export function uniqueProvenance(items: readonly Provenance[]): Provenance[] {
	const seen = new Set<string>();
	return items.filter((p) => (seen.has(p.source_id) ? false : (seen.add(p.source_id), true)));
}

/**
 * Borough need for one indicator against local charity provision for one UK-CAT category. An unknown
 * indicator or category falls back to the defaults. Rows cover all 33 London boroughs, alphabetical.
 */
export async function getExpansionData(
	indicatorId: string,
	activityId: string,
	fetchFn: typeof fetch = fetch
): Promise<ExpansionData> {
	const [indicators, activities] = await Promise.all([
		listNeedIndicators(fetchFn),
		listActivities(fetchFn)
	]);
	const indicator = pick(indicators, indicatorId, DEFAULT_INDICATOR_ID);
	const activity = pick(activities, activityId, DEFAULT_ACTIVITY_ID);
	if (!indicator) throw new Error('No need indicator is published at borough level');
	if (!activity) throw new Error('No UK-CAT categories in the charities data');

	const [need, population, provision, charitySources] = await Promise.all([
		getIndicator(indicator.id, 'borough', fetchFn),
		getIndicator(POPULATION_INDICATOR_ID, 'borough', fetchFn),
		getBoroughProvision(activity.code, fetchFn),
		charitiesProvenance(fetchFn)
	]);
	const provisionByBorough = new Map(provision.map((p) => [p.borough, p]));

	const rows = LONDON_BOROUGHS.map((b): ExpansionRow => {
		const status = areaStatus(need, b.code);
		const v = need.values[b.code] ?? null;
		const pop = population.values[b.code]?.value ?? null;
		const residents = typeof pop === 'number' && pop > 0 ? pop : null;
		const p = provisionByBorough.get(b.code);
		const count = p ? p.local : null;
		return {
			code: b.code,
			name: b.name,
			need: {
				numerator: v?.numerator ?? null,
				denominator: v?.denominator ?? null,
				value: status === 'available' ? (v?.value ?? null) : null,
				status
			},
			provision: {
				count,
				localTotal: p ? p.local_total : null,
				residents,
				per10k: count === null || residents === null ? null : (count / residents) * 10000,
				source: 'declared_area',
				nationalExcluded: true
			}
		};
	}).sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));

	const provisionSource = charitySources.find((s) =>
		s.source_id.startsWith('place-charities-provision')
	);
	if (!provisionSource) throw new Error('No provenance for charity provision counts');
	const ukcatSource = charitySources.find((s) => s.source_id.startsWith('ukcat'));
	const provisionProvenance = ukcatSource ? [provisionSource, ukcatSource] : [provisionSource];
	const populationProvenance: Provenance = {
		...population.meta.provenance,
		method:
			`Used as the denominator for provision per 10,000 residents. ${population.meta.provenance.method ?? ''}`.trim()
	};

	return {
		indicator,
		activity,
		rows,
		needMethod: need.meta.method ?? null,
		needProvenance: need.meta.provenance,
		provisionProvenance,
		populationProvenance,
		provenance: uniqueProvenance([
			need.meta.provenance,
			populationProvenance,
			...provisionProvenance
		])
	};
}
