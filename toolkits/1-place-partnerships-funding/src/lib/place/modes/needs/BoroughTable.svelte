<script lang="ts">
	/** Borough summary table: the accessible alternative to the borough map and the paired bars. */
	import type { SelectedArea } from '#lib/place/types.js';
	import type { IndicatorValues, ProvisionCounts } from './data.js';
	import { aggregateRate, formatCount, formatValue, hasFraction, measureLabel } from './format.js';

	let {
		values,
		provision,
		activityLabel,
		selectedCode,
		onSelect
	}: {
		/** Borough values (native or the borough summary). */
		values: IndicatorValues;
		provision: ProvisionCounts | null;
		activityLabel: string;
		selectedCode: string | null;
		onSelect: (area: SelectedArea) => void;
	} = $props();

	const uid = $props.id();
	const measure = $derived(values.measure);
	const provisionByCode = $derived(new Map((provision?.rows ?? []).map((r) => [r.code, r])));
	const sessions = $derived(provision?.sessions_relevant ?? false);
	/** Null when the source gives the indicator no better or worse direction. */
	const worseFirst = $derived(values.indicator.higher_is_worse);
	const ranked = $derived(
		[...values.rows].sort((a, b) => {
			if (a.value === null || b.value === null)
				return (
					Number(a.value === null) - Number(b.value === null) ||
					a.name.localeCompare(b.name, 'en-GB')
				);
			return worseFirst === false ? a.value - b.value : b.value - a.value;
		})
	);
	/** Numerator and denominator columns only for rates. */
	const fractions = $derived(values.rows.some((r) => hasFraction(r, measure)));
	const london = $derived(
		fractions ? aggregateRate(values.rows, values.indicator.multiplier) : null
	);
</script>

<div class="table-wrap" role="region" aria-labelledby="{uid}-caption">
	<table>
		<caption id="{uid}-caption">
			{values.label} and local charities for {activityLabel}, by borough, {worseFirst === null
				? 'highest value first'
				: 'greatest need first'}. Boroughs with no figure come last. Local charity counts are not
			added up for London: one charity can list several boroughs.
		</caption>
		<thead>
			<tr>
				<th scope="col">Borough</th>
				<th scope="col" class="num">Value <span class="unit">({measureLabel(measure)})</span></th>
				{#if fractions}
					<th scope="col" class="num">Number</th>
					<th scope="col" class="num">
						Out of <span class="unit">({measure.denominator_noun})</span>
					</th>
				{/if}
				<th scope="col" class="num">Local charities</th>
				<th scope="col" class="num">Out of <span class="unit">(all local charities)</span></th>
				{#if sessions}<th scope="col" class="num">Open Sessions</th>{/if}
			</tr>
		</thead>
		<tbody>
			{#each ranked as row (row.code)}
				{@const p = provisionByCode.get(row.code)}
				<tr class:active={row.code === selectedCode}>
					<th scope="row">
						<button
							type="button"
							class="area-link"
							aria-pressed={row.code === selectedCode}
							onclick={() => onSelect({ code: row.code, name: row.name, level: 'borough' })}
						>
							{row.name}
						</button>
					</th>
					<td class="num" class:nodata={row.value === null}>
						{formatValue(row.value, measure.unit)}
					</td>
					{#if fractions}
						<td class="num" class:nodata={row.numerator === null}>{formatCount(row.numerator)}</td>
						<td class="num" class:nodata={row.denominator === null}>
							{formatCount(row.denominator)}
						</td>
					{/if}
					<td class="num" class:nodata={p?.count == null}>{formatCount(p?.count)}</td>
					<td class="num" class:nodata={p?.total == null}>{formatCount(p?.total)}</td>
					{#if sessions}<td class="num" class:nodata={p?.sessions == null}>
							{formatCount(p?.sessions)}
						</td>{/if}
				</tr>
			{/each}
		</tbody>
		{#if london}
			<tfoot>
				<tr>
					<th scope="row">London (boroughs with data)</th>
					<td class="num">{formatValue(london.value, measure.unit)}</td>
					<td class="num">{formatCount(london.numerator)}</td>
					<td class="num">{formatCount(london.denominator)}</td>
					<td class="num unit">Not added up</td>
					<td></td>
					{#if sessions}<td></td>{/if}
				</tr>
			</tfoot>
		{/if}
	</table>
</div>

<style>
	.table-wrap {
		/* Zero intrinsic width so a wide table scrolls here instead of stretching the panel. */
		width: 0;
		min-width: 100%;
		overflow: auto;
		max-height: 22rem;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}
	caption {
		text-align: left;
		padding: 0.5rem 0.6rem;
		font-size: var(--text-sm);
		color: var(--muted);
	}
	th,
	td {
		padding: 0.3rem 0.5rem;
		border-top: 1px solid var(--line);
		text-align: left;
		vertical-align: top;
	}
	thead th {
		position: sticky;
		top: 0;
		background: var(--surface-2);
		font-size: var(--text-sm);
		font-weight: 700;
		color: var(--ink-2);
		z-index: 1;
	}
	tbody th {
		font-weight: 600;
		min-width: 8rem;
	}
	tfoot th,
	tfoot td {
		font-weight: 700;
		background: var(--surface);
	}
	.num {
		text-align: right;
		white-space: nowrap;
	}
	.nodata {
		font-style: italic;
		color: var(--muted);
	}
	.unit {
		font-weight: 400;
		color: var(--muted);
	}
	tr.active th,
	tr.active td {
		background: var(--accent-soft);
	}
	.area-link {
		background: transparent;
		border: 0;
		padding: 0;
		color: var(--accent);
		font-size: inherit;
		font-weight: 600;
		text-align: left;
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.area-link:hover:not(:disabled) {
		background: transparent;
		color: var(--accent);
	}
</style>
