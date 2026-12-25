<script lang="ts">
	import { onMount } from 'svelte';
	import PeerMap from '#lib/components/PeerMap.svelte';
	import { money } from '#lib/format.js';
	import AreaDossier from '#lib/place/dossier/AreaDossier.svelte';
	import { detailSections, modes } from '#lib/place/registry.js';
	import { BOUNDARY_LEVELS } from '#lib/place/shell/boundary.js';
	import { buildPlaceContext, toCharityRef } from '#lib/place/shell/context.js';
	import LayerList from '#lib/place/shell/LayerList.svelte';
	import LazyComponent from '#lib/place/shell/LazyComponent.svelte';
	import PlaceDetailSections from '#lib/place/shell/PlaceDetailSections.svelte';
	import { mountPlaceShell } from '#lib/place/shell/shell.svelte.js';
	import { LAYER_IDS, type LayerId } from '#lib/place/shell/url.js';
	import { place } from '#lib/place/state.svelte.js';
	import { workspace } from '#lib/workspace/workspace.svelte.js';

	let { data } = $props();

	/** Until the page can act on a tick, the browser would show it and then lose it. */
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});

	const result = $derived(workspace.result);
	mountPlaceShell(() =>
		buildPlaceContext({
			focus: result?.focus,
			peers: result?.peers,
			origin: result?.origin,
			query: data.filters.q,
			radiusMiles: data.searched ? data.filters.radius : null
		})
	);

	const LAYERS = LAYER_IDS.map((id): { id: LayerId; label: string; description: string } => {
		const mode = modes.find((m) => m.id === id);
		return (
			mode ?? {
				id,
				label: 'Charities from your search',
				description: 'The charities the register search found, at their registered address.'
			}
		);
	});
	const shown = $derived(modes.filter((m) => place.active.includes(m.id)).sort((a, b) => LAYER_IDS.indexOf(a.id) - LAYER_IDS.indexOf(b.id)));
	const peersOn = $derived(place.active.includes('peers'));
	const points = $derived(peersOn ? (result?.mapPoints ?? []) : []);
	/** Where the postcode is, when we hold no need figures there. Only England has regions. */
	const elsewhere = $derived.by(() => {
		const { region, country } = result?.origin ?? {};
		return region === 'London' ? null : (region ?? country ?? null);
	});

	let selectedId = $state<string | null>(null);
	const selected = $derived(
		peersOn ? (result?.peers.find((p) => p.id === selectedId) ?? (result?.focus?.id === selectedId ? result?.focus : null) ?? null) : null
	);
	const selectedPeer = $derived(result?.peers.find((p) => p.id === selected?.id) ?? null);
	const region = $derived(
		workspace.settings.defaultMapRegion === 'uk' ? 'london' : workspace.settings.defaultMapRegion
	);
</script>

<svelte:head><title>Area picture | Place, Partnerships &amp; Funding</title></svelte:head>

<h1>See what an area needs and who works there</h1>
<p class="lead">
	Click an area on the map to open its figures. The need figures cover London only for now. The register
	search works across the UK.
</p>
{#if elsewhere}
	<p class="notice">
		Your postcode is in {elsewhere}. We hold no need figures there yet, so an empty map does
		not mean low need.
	</p>
{/if}

<div class="columns">
	<div class="map">
		<div class="frame"><PeerMap
			{points}
			activeId={selected?.id ?? null}
			preferredBasemap={workspace.settings.mapBasemap}
			preferredRegion={region}
			onSelect={(id) => (selectedId = id)}
			placeLayers={place.visibleLayers}
		/></div>
		<fieldset class="levels" disabled={!ready}>
			<legend>Areas to click</legend>
			{#each BOUNDARY_LEVELS as level (level.id)}
				<label>
					<input
						type="radio"
						name="areas"
						checked={(place.params.areas ?? 'borough') === level.id}
						onchange={() => place.setParam('areas', level.id === 'borough' ? null : level.id)}
					/>
					{level.label}
				</label>
			{/each}
		</fieldset>
		<details class="card">
			<summary>Key and sources for this map</summary>
			<LayerList />
		</details>
	</div>

	<div class="panel">
		<fieldset class="card switches" disabled={!ready}>
			<legend>Show on the map</legend>
			{#each LAYERS as layer (layer.id)}
				<label>
					<input
						type="checkbox"
						checked={place.active.includes(layer.id)}
						onchange={() => place.toggleActive(layer.id)}
					/>
					<span><strong>{layer.label}</strong> <small>{layer.description}</small></span>
				</label>
			{/each}
		</fieldset>

		{#if place.selectedArea}<AreaDossier area={place.selectedArea} />{/if}

		{#if selected}
			<article class="card" aria-labelledby="peer-title">
				<h2 id="peer-title"><a href={selected.href} target="_blank" rel="noreferrer">{selected.name}</a></h2>
				<p class="muted">
					{[selected.area, selected.income === null ? 'income not published' : `${money(selected.income)} a year`].filter(Boolean).join(' · ')}
				</p>
				{#if selectedPeer}
					<p>{selectedPeer.purpose || 'The register does not say what this charity does.'}</p>
					<button type="button" class="secondary" onclick={() => workspace.toggleShortlist(selectedPeer)}>
						{workspace.isShortlisted(selectedPeer.id) ? 'Remove from comparison' : 'Compare as a partner'}
					</button>
				{/if}
				<PlaceDetailSections sections={detailSections} charity={toCharityRef(selected)} />
			</article>
		{/if}

		{#each shown as mode (mode.id)}
			<details class="card" open>
				<summary><h2>{mode.label}</h2></summary>
				<LazyComponent load={mode.load} label={mode.label} />
			</details>
		{/each}
	</div>
</div>

<style>
	h2 {
		font-size: 1.2rem;
	}
	.lead {
		max-width: 68ch;
		margin: 0.4rem 0 1rem;
		color: var(--ink-2);
	}
	.notice {
		margin-bottom: 1rem;
	}
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
		gap: 1.25rem;
		align-items: start;
	}
	.map {
		position: sticky;
		top: 0.75rem;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
		max-height: calc(100vh - 1.5rem);
		overflow-y: auto;
	}
	.frame {
		height: clamp(22rem, 68vh, 44rem);
	}
	.panel {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.9rem;
	}
	fieldset {
		margin: 0;
	}
	.levels {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 1rem;
		border: 0;
		padding: 0;
		font-size: var(--text-sm);
	}
	.levels legend {
		float: left;
		padding: 0;
		margin-right: 1rem;
		font-weight: 600;
	}
	.levels label {
		display: flex;
		gap: 0.35rem;
		align-items: center;
	}
	.switches {
		display: grid;
		gap: 0.6rem;
	}
	.switches legend {
		float: left;
		width: 100%;
		padding: 0;
		font-size: 1.05rem;
		font-weight: 600;
	}
	.switches label {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.6rem;
		font-size: var(--text-sm);
	}
	.switches small {
		display: block;
		color: var(--muted);
	}
	summary {
		cursor: pointer;
	}
	summary h2 {
		display: inline;
	}
	details[open] > summary {
		margin-bottom: 0.7rem;
	}
	article p {
		margin: 0.35rem 0 0.6rem;
		font-size: var(--text-sm);
	}
	@media (max-width: 900px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
		}
		.map {
			position: static;
			max-height: none;
		}
	}
</style>
