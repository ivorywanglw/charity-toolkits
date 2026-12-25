<script lang="ts">
	import { resolve } from '$app/paths';
	import { toBlocks } from '#lib/guidance/text.js';
	import { formatDate } from '#lib/reviews/dates.js';

	const { data } = $props();
	const blocks = $derived(toBlocks(data.section.text));
</script>

<svelte:head><title>{data.section.heading} – Board toolkit</title></svelte:head>

<article class="stack">
	<div class="stack">
		<p class="hint">Charity Commission guidance: {data.source.title}</p>
		<h1>{data.section.heading}</h1>
	</div>

	<div class="panel text">
		{#each blocks as block, index (index)}
			{#if block.kind === 'heading'}
				<h2>{block.text}</h2>
			{:else if block.kind === 'list'}
				<ul>
					{#each block.items as item, i (i)}<li>{item}</li>{/each}
				</ul>
			{:else}
				<p>{block.text}</p>
			{/if}
		{/each}
	</div>

	<p class="hint">
		The Commission’s own words, last updated {formatDate(
			data.source.public_updated_at.slice(0, 10)
		)}. We copied them on {formatDate(data.fetchedAt.slice(0, 10))}.
		<a href={data.section.url}>Check the current version on GOV.UK</a>
	</p>

	{#if data.topics.length > 0}
		<p>
			Used in:
			{#each data.topics as topic, index (topic.id)}{index > 0 ? ', ' : ''}<a
					href={resolve('/rules/[topic]', { topic: topic.id })}
				>
					{topic.title}
				</a>{/each}
		</p>
	{/if}
</article>

<style>
	article {
		max-width: 46rem;
	}

	.text {
		display: grid;
		gap: 0.8rem;
	}

	h2 {
		font-size: 1.0625rem;
	}
</style>
