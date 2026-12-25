<script lang="ts">
	/** Accessible table alternative for one map layer: the same values the map shows. */
	import type { FeatureCollection } from 'geojson';
	import type { PlaceLayer } from '../types.js';
	import { loadGeoJson } from './geo.js';
	import { layerTable } from './table.js';

	let { layer }: { layer: PlaceLayer } = $props();

	const MAX_ROWS = 400;
	let fc = $state<FeatureCollection | null>(null);
	let loadError = $state<string | null>(null);
	let filter = $state('');

	$effect(() => {
		const l = layer;
		fc = null;
		loadError = null;
		if (l.kind !== 'polygon') return;
		if (l.data) {
			fc = l.data;
			return;
		}
		if (!l.url) return;
		let cancelled = false;
		loadGeoJson(l.url)
			.then((data) => {
				if (!cancelled) fc = data;
			})
			.catch((e: Error) => {
				if (!cancelled) loadError = e.message;
			});
		return () => {
			cancelled = true;
		};
	});

	const waiting = $derived(
		layer.kind === 'polygon' && !layer.data && Boolean(layer.url) && !fc && !loadError
	);
	const table = $derived(layerTable(layer, fc));
	const filtered = $derived.by(() => {
		const q = filter.trim().toLowerCase();
		if (!q) return table.rows;
		return table.rows.filter((r) => r.some((c) => c.toLowerCase().includes(q)));
	});
	const shown = $derived(filtered.slice(0, MAX_ROWS));
</script>

<div class="layer-table">
	{#if waiting}
		<p class="note" aria-live="polite">Loading table…</p>
	{:else if loadError}
		<p class="note error" role="alert">{loadError}</p>
	{:else if !table.rows.length}
		<p class="note">No rows to show.</p>
	{:else}
		{#if table.rows.length > 12}
			<label class="filter">
				<span>Filter rows</span>
				<input type="search" bind:value={filter} placeholder="Name or code" />
			</label>
		{/if}
		<div class="scroll">
			<table>
				<caption>
					{layer.title}: {filtered.length.toLocaleString('en-GB')} row{filtered.length === 1
						? ''
						: 's'}
					{#if filtered.length > MAX_ROWS}(first {MAX_ROWS} shown, filter to narrow){/if}
				</caption>
				<thead>
					<tr>
						{#each table.columns as col}<th scope="col">{col}</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each shown as row}
						<tr>
							{#each row as cell, i}
								{#if i === 0}<th scope="row">{cell}</th>{:else}<td
										class:no-data={cell === 'No data'}
									>
										{cell}
									</td>{/if}
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#if table.note}<p class="note">{table.note}</p>{/if}
	{/if}
</div>

<style>
	.layer-table {
		display: grid;
		gap: 0.4rem;
		margin-top: 0.4rem;
	}

	.note {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--muted);
	}

	.filter {
		display: grid;
		gap: 0.2rem;
		font-size: var(--text-sm);
		font-weight: 700;
		color: var(--muted);
	}

	.filter input {
		font-size: var(--text-sm);
		padding: 0.35rem 0.5rem;
	}

	.scroll {
		max-height: 16rem;
		overflow: auto;
		border: 1px solid var(--line);
		border-radius: var(--radius, 0.5rem);
		background: var(--surface);
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}

	caption {
		text-align: left;
		padding: 0.4rem 0.55rem;
		font-size: var(--text-sm);
		color: var(--muted);
	}

	th,
	td {
		text-align: left;
		padding: 0.3rem 0.55rem;
		border-top: 1px solid var(--line);
		vertical-align: top;
	}

	thead th {
		position: sticky;
		top: 0;
		background: var(--surface-2);
		font-weight: 700;
		color: var(--ink-2);
	}

	tbody th {
		font-weight: 600;
	}

	td.no-data {
		color: var(--muted);
		font-style: italic;
	}
</style>
