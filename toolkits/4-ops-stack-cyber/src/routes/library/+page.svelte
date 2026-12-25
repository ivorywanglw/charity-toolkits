<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDate } from '#lib/dates.ts';
	import { listOf } from '#lib/format.ts';
	import { functionLabel, library, type LibraryTool } from '#lib/tech-library.ts';

	const groups = library.functions
		.map(({ id, label }) => ({ id, label, tools: library.tools.filter((tool) => tool.job === id) }))
		.filter(({ tools }) => tools.length);

	const status = { confirmed: 'Charity price', ask: 'Ask the seller', 'none-found': 'None found' };

	function also(tool: LibraryTool): string {
		return listOf(tool.alsoIncludes.map((job) => functionLabel(job).toLowerCase()));
	}
</script>

<svelte:head><title>Tech Library · IT check-up</title></svelte:head>

<h1>Tech Library</h1>
<p class="lead">
	Software charities use, what else each tool covers, and what we found on charity prices.
</p>
<p>
	We take no money from sellers and don’t rank anything. Being listed is not a recommendation.
	Prices and rules change, so check the seller’s page.
</p>

{#each groups as { id, label, tools } (id)}
	<h2>{label}</h2>
	{#each tools as tool (tool.id)}
		<article>
			<h3>
				{tool.name}
				{#if tool.charityOffer}
					<span class={['tag', { good: tool.charityOffer.status === 'confirmed' }]}>
						{status[tool.charityOffer.status]}
					</span>
				{/if}
			</h3>
			{#if tool.alsoIncludes.length}<p>Usually includes {also(tool)}.</p>{/if}
			{#if tool.charityOffer}
				<p>
					{tool.charityOffer.summary}
					<a href={tool.charityOffer.url} rel="noreferrer">Seller’s page</a>
					<span class="muted">(checked {formatDate(tool.charityOffer.checked)})</span>
				</p>
			{:else}
				<p class="muted">We have not checked for a charity price yet.</p>
			{/if}
		</article>
	{/each}
{/each}

<h2>What charities pay and think</h2>
{#if library.peerReports.length}
	<p>{library.peerReports.length} charities have shared what they pay. See the data file.</p>
{:else}
	<p>
		No charity has shared this yet, so there is nothing to show. We would rather leave it empty than
		guess.
	</p>
{/if}
<p>
	The whole library is an open <a href={resolve('/tech-library.json')} data-sveltekit-reload>
		JSON file
	</a>
	that other tools can read. Last updated {formatDate(library.updated)}.
</p>

<style>
	article {
		padding: 12px 0;
		border-bottom: 1px solid var(--line);
	}
	article p {
		margin: 0 0 4px;
	}
</style>
