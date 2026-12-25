<script lang="ts">
	/**
	 * Area Dossier: published figures for the area someone clicked, next to its borough and London, and
	 * then the charities and sessions there.
	 * Fixed sentence templates write it, and every number comes from `getAreaFigures`.
	 */
	import { place } from '#lib/place/state.svelte.js';
	import type { SelectedArea } from '#lib/place/types.js';
	import ProvenanceNote from '#lib/place/ui/ProvenanceNote.svelte';
	import LocalList from './LocalList.svelte';
	import { getAreaFigures, type AreaFigures, type Count, type Gap, type RateUnit } from './data.js';
	import { formatNumber, formatRate, GAP_SHORT, narrate } from './narrate.js';

	let { area }: { area: SelectedArea } = $props();

	const LEVEL = {
		borough: 'Borough',
		ward: 'Ward',
		msoa: 'Neighbourhood (MSOA)',
		lsoa: 'Neighbourhood (LSOA)'
	};
	let asTable = $state(false);
	let failed = $state(false);
	let figures = $state.raw<AreaFigures | null>(null);
	const loading = $derived(!figures && !failed);
	const story = $derived(figures ? narrate(figures) : null);

	$effect(() => {
		let current = true;
		figures = null;
		failed = false;
		getAreaFigures(area)
			.then((found) => {
				if (current) figures = found;
			})
			.catch(() => {
				if (current) failed = true;
			});
		return () => {
			current = false;
		};
	});

	const subBorough = $derived(figures?.level != null && figures.level !== 'borough');
	const areaHeading = $derived(
		figures?.level === 'borough' ? (figures.borough?.name ?? '') : (figures?.requested.name ?? '')
	);

	const cell = (c: Count | null, unit: RateUnit) =>
		c === null || c.rate === null
			? null
			: {
					rate: formatRate(c.rate, unit),
					parts:
						c.numerator === null || c.denominator === null
							? 'Counts not published'
							: `${formatNumber(c.numerator)} of ${formatNumber(c.denominator)}`
				};
	const gapLabel = (gap: Gap | null) => (gap ? GAP_SHORT[gap] : null);
</script>

<article class="card explain" aria-labelledby="dossier-title" data-testid="area-dossier">
	<header>
		<div>
			<h2 id="dossier-title">{area.name}</h2>
			<p class="hint">{LEVEL[area.level]} · {area.code}</p>
		</div>
		<div class="view" role="group" aria-label="Show figures as">
			<button
				type="button"
				class="toggle"
				aria-pressed={!asTable}
				onclick={() => (asTable = false)}
			>
				Summary
			</button>
			<button type="button" class="toggle" aria-pressed={asTable} onclick={() => (asTable = true)}>
				Table
			</button>
		</div>
		<button type="button" onclick={() => (place.selectedArea = null)}>Close</button>
	</header>
	<div aria-live="polite" aria-busy={loading}>
		{#if failed}
			<p class="error">Figures could not be loaded. Try again in a moment.</p>
		{:else if loading}
			<p class="hint">Loading figures…</p>
		{:else if story && figures}
			<p class="intro">{story.intro}</p>

			{#if story.sentences.length && !asTable}
				<ul class="sentences">
					{#each story.sentences as s (s.indicatorId)}
						<li>
							<p>{s.text}</p>
							<p class="period">Period: {s.period}</p>
							<ProvenanceNote provenance={s.provenance} />
						</li>
					{/each}
				</ul>
			{:else if story.sentences.length && figures.borough}
				<div class="table-wrap">
					<table>
						<caption>
							Figures for {areaHeading}{subBorough ? `, ${figures.borough.name}` : ''} and London
						</caption>
						<thead>
							<tr>
								<th scope="col">Indicator</th>
								<th scope="col">{areaHeading}</th>
								{#if subBorough}<th scope="col">{figures.borough.name}</th>{/if}
								<th scope="col">London</th>
								<th scope="col">Source</th>
							</tr>
						</thead>
						<tbody>
							{#each figures.figures as f (f.indicatorId)}
								{@const a = cell(f.area, f.unit)}
								{@const b = cell(f.borough, f.unit)}
								{@const l = cell(f.london, f.unit)}
								<tr>
									<th scope="row">
										{f.label}<span class="base">of {f.base} · {f.period}</span>
									</th>
									<td>
										{#if a}
											{a.rate}<span class="parts">{a.parts}</span>
										{:else}
											<span class="nodata">No data</span>
											{#if gapLabel(f.areaGap)}<span class="parts">{gapLabel(f.areaGap)}</span>{/if}
										{/if}
									</td>
									{#if subBorough}
										<td>
											{#if b}{b.rate}<span class="parts">{b.parts}</span>{:else}<span
													class="nodata"
												>
													No data
												</span>{/if}
										</td>
									{/if}
									<td>
										{#if l}{l.rate}<span class="parts">{l.parts}</span>{:else}<span class="nodata">
												No data
											</span>{/if}
									</td>
									<td><ProvenanceNote provenance={f.provenance} /></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}

			<details class="limits">
				<summary>Before relying on this</summary>
				<ul>
					{#each story.limitations as item}<li>{item}</li>{/each}
				</ul>
			</details>
		{/if}
	</div>
	<LocalList {area} />
</article>

<style>
	.explain {
		display: grid;
		gap: 0.5rem;
		font-size: var(--text-sm);
	}
	.hint,
	.intro {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.intro {
		color: var(--ink-2);
		font-size: var(--text-sm);
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		gap: 0.5rem;
	}
	header > :first-child {
		margin-right: auto;
	}
	h2 {
		font-size: 1.3rem;
	}
	.view {
		display: inline-flex;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		overflow: hidden;
	}
	.toggle {
		padding: 0.3rem 0.65rem;
		border: none;
		border-radius: 0;
		background: var(--surface);
		color: var(--ink-2);
		font-size: var(--text-sm);
	}
	.toggle:hover:not(:disabled) {
		background: var(--accent-soft);
		color: var(--accent);
	}
	.toggle[aria-pressed='true'] {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.sentences .period {
		font-size: var(--text-sm);
		color: var(--muted);
	}
	.sentences {
		list-style: none;
		margin: 0.5rem 0 0;
		padding: 0;
		display: grid;
		gap: 0.6rem;
	}
	.sentences li {
		padding-left: 0.65rem;
	}
	.sentences p {
		margin: 0 0 0.2rem;
		color: var(--ink);
	}
	.table-wrap {
		margin-top: 0.5rem;
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	caption {
		text-align: left;
		font-weight: 600;
		color: var(--ink-2);
		padding-bottom: 0.3rem;
	}
	th,
	td {
		text-align: left;
		vertical-align: top;
		padding: 0.35rem 0.4rem;
		border-bottom: 1px solid var(--line);
	}
	thead th {
		font-size: var(--text-sm);
		color: var(--muted);
	}
	tbody th {
		font-weight: 600;
	}
	.base,
	.parts {
		display: block;
		font-weight: 400;
		color: var(--muted);
		font-size: var(--text-sm);
	}
	.nodata {
		font-style: italic;
		color: var(--muted);
	}
	.limits {
		margin-top: 0.6rem;
		font-size: var(--text-sm);
		color: var(--ink-2);
	}
	.limits summary {
		cursor: pointer;
		font-weight: 600;
	}
	.limits ul {
		margin: 0.3rem 0 0;
		padding-left: 1.1rem;
	}
</style>
