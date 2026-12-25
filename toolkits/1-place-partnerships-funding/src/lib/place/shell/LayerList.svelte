<script lang="ts">
	/** What is on the map: a key, the source, a show or hide switch and a table for each layer. */
	import { place } from '../state.svelte.js';
	import { markSvg } from './marks.js';
	import { lineColor } from './style.js';
	import type { LegendItem, PlaceLayer } from '../types.js';
	import ProvenanceNote from '../ui/ProvenanceNote.svelte';
	import LayerTable from './LayerTable.svelte';

	let tablesOpen = $state<string[]>([]);
	const toggleTable = (id: string) =>
		(tablesOpen = tablesOpen.includes(id)
			? tablesOpen.filter((t) => t !== id)
			: [...tablesOpen, id]);

	function legendFor(layer: PlaceLayer): LegendItem[] {
		if (layer.legend?.length) return layer.legend;
		if (layer.kind !== 'polygon') return [];
		return [{ label: layer.title, swatch: 'outline', color: layer.style.color ?? '#0f766e' }];
	}
</script>

<ul class="layers">
	{#each place.layers as layer (layer.id)}
		{@const open = tablesOpen.includes(layer.id)}
		<li>
			<label>
				<input
					type="checkbox"
					checked={!place.hidden.includes(layer.id)}
					onchange={() => place.toggleLayer(layer.id)}
				/>
				{layer.title}
			</label>
			{#if legendFor(layer).length}
				<ul class="legend" aria-label="Key for {layer.title}">
					{#each legendFor(layer) as item}
						<li>
							{#if item.swatch === 'point'}
								{@html markSvg({ shape: item.shape ?? 'square', color: item.color }, 14)}
							{:else}
								<i
									class={item.swatch}
									style:--sw={item.swatch === 'fill' ? item.color : lineColor(item.color)}
									aria-hidden="true"
								></i>
							{/if}
							{item.label}
						</li>
					{/each}
				</ul>
			{/if}
			<div class="foot">
				<ProvenanceNote provenance={layer.provenance} />
				<button
					type="button"
					class="linkish"
					aria-expanded={open}
					onclick={() => toggleTable(layer.id)}
				>
					{open ? 'Hide table' : 'Show as a table'}<span class="sr-only">: {layer.title}</span>
				</button>
			</div>
			{#if open}<LayerTable {layer} />{/if}
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.layers {
		display: grid;
		gap: 0.7rem;
		font-size: var(--text-sm);
	}
	.layers > li {
		display: grid;
		gap: 0.3rem;
	}
	.layers > li + li {
		padding-top: 0.7rem;
		border-top: 1px solid var(--line);
	}
	label {
		display: flex;
		gap: 0.45rem;
		align-items: center;
		font-weight: 600;
	}
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 0.9rem;
		font-size: var(--text-sm);
	}
	.legend li {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	i {
		width: 0.8rem;
		height: 0.8rem;
		border-radius: 2px;
		background: var(--sw);
		border: 1px solid var(--line-strong);
	}
	i.outline {
		background: none;
		border: 2px solid var(--sw);
	}
	i.line {
		height: 3px;
		border: 0;
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.3rem 1rem;
	}
	.linkish {
		font-size: var(--text-sm);
	}
</style>
