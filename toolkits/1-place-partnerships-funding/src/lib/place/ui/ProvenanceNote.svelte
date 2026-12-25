<script lang="ts">
	/** One-line source note with expandable details (publisher, licence, date, resolution, evidence type). */
	import type { Provenance } from '../types.js';
	import IllustrativeBadge from './IllustrativeBadge.svelte';

	let { provenance }: { provenance: Provenance | Provenance[] } = $props();
	const items = $derived(Array.isArray(provenance) ? provenance : [provenance]);
	const licences = $derived([
		...new Set(items.map((p) => p.licence).filter((l) => l && l !== 'n/a'))
	]);
	const evidence: Record<string, string> = {
		administrative_count: 'Administrative count',
		survey_estimate: 'Survey estimate',
		modelled_estimate: 'Modelled estimate',
		composite_index: 'Composite index',
		reference_geography: 'Reference geography',
		directory_listing: 'Directory listing',
		registered_address: 'Registered address',
		illustrative: 'Illustrative'
	};
</script>

<details class="provenance">
	<summary>
		Source: {[...new Set(items.map((p) => p.publisher))].join('; ')}
		{#each licences as licence}<span class="tag">{licence}</span>{/each}
		{#if items.some((p) => p.evidence_type === 'illustrative')}<IllustrativeBadge compact />{/if}
	</summary>
	<dl>
		{#each items as p (p.source_id)}
			<dt>{p.title}</dt>
			<dd>
				{evidence[p.evidence_type] ?? p.evidence_type} · {p.resolution} · as of {p.as_of}
				{#if p.licence !== 'n/a'}· {p.licence}{/if}
				{#if p.source_url}· <a href={p.source_url} rel="noopener noreferrer" target="_blank">
						source
					</a>{/if}
				{#if p.attribution}<br /><small>{p.attribution}</small>{/if}
			</dd>
		{/each}
	</dl>
</details>

<style>
	.provenance {
		font-size: var(--text-sm);
		color: var(--ink-2);
	}
	.provenance summary {
		cursor: pointer;
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		align-items: center;
	}
	dl {
		margin: 0.35rem 0 0;
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0 0 0.35rem;
	}
</style>
