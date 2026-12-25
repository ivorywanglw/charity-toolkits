<script lang="ts">
	/** Searches the web for programmes outside our catalogue. Everything it finds is unverified. */
	import { day, plural } from '#lib/format.js';
	import { workspace } from '#lib/workspace/workspace.svelte.js';
	import { BOARD_CHECKS, itemFromLead } from './board.ts';
	import type { LiveFundingInput, LiveFundingResponse } from './live.ts';
	import type { Opportunity } from './opportunities.ts';
	import { newLeads } from './web-leads.ts';

	let {
		input,
		programmes,
		available
	}: { input: LiveFundingInput; programmes: Opportunity[]; available: boolean } = $props();

	let response = $state.raw<LiveFundingResponse | null>(null);
	let busy = $state(false);
	let error = $state('');
	const leads = $derived(response ? newLeads(programmes, response.results) : []);
	const KIND = {
		'known-funder': 'Funder’s own website',
		government: 'Government website',
		discovered: 'Publisher not known'
	} as const;

	async function search() {
		busy = true;
		error = '';
		try {
			const reply = await fetch('/api/funders/live', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(input)
			});
			const body = (await reply.json()) as LiveFundingResponse & { error?: string };
			if (!reply.ok) throw new Error(body.error ?? 'The web search failed.');
			response = body;
		} catch (cause) {
			error = (cause as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<section aria-labelledby="web-title">
	<h2 id="web-title">Look beyond our list</h2>
	{#if !available}
		<p class="muted">
			Web search is not set up on this copy. You can add a programme you found yourself on the
			<a href="?tab=board">board</a>, or use the free
			<a href="https://www.gov.uk/guidance/find-government-grants" target="_blank" rel="noreferrer">
				Find a Grant
			</a> service from GOV.UK.
		</p>
	{:else}
		<p class="muted">
			Your issue, area, country and amount go to a web search service (Tavily). If you have not
			typed an issue, the register’s description of your charity goes instead, and that may name it.
			We keep the pages found for up to seven days, or until the next search after that. We do not
			keep what you asked.
		</p>
		<button
			type="button"
			class="secondary"
			onclick={search}
			disabled={busy || input.purpose.trim().length < 3}
		>
			{busy ? 'Searching the web…' : 'Search the web'}
		</button>
		{#if input.purpose.trim().length < 3}<p class="muted">
				Add an issue or purpose above first.
			</p>{/if}
	{/if}
	<div aria-live="polite">
		{#if error}<p class="error">{error}</p>{/if}
		{#if response}
			<p class="muted">
				{plural(leads.length, 'page')} found on {day(
					response.searchedAt
				)}{#if leads.length < response.results.length}. Pages for programmes already in our list are
					left out{/if}.
				{response.notice ?? ''}
			</p>
		{/if}
	</div>
	{#each leads as lead (lead.url)}
		{@const item = itemFromLead(lead, new Date())}
		{@const saved = workspace.board.some((i) => i.url === lead.url)}
		<article class="card">
			<h3><a href={lead.url} target="_blank" rel="noreferrer">{lead.title}</a></h3>
			<p class="muted">{lead.host} · {KIND[lead.sourceKind]}</p>
			{#if lead.excerpt}<p class="excerpt">{lead.excerpt}</p>{/if}
			{#if lead.evidence.length}
				<details>
					<summary>What the page says</summary>
					<dl>
						{#each lead.evidence as part}<dt>{part.label}</dt>
							<dd>“{part.text}”</dd>{/each}
					</dl>
				</details>
			{/if}
			<div class="verify">
				<strong>Verification still needed</strong>
				<ul>
					{#each Object.values(BOARD_CHECKS) as check}<li>{check}</li>{/each}
				</ul>
			</div>
			<footer>
				<span class="muted">
					{lead.pageReadAt
						? `Page read ${day(lead.pageReadAt)}`
						: 'We could not read the page, only the search excerpt'}
				</span>
				<button
					type="button"
					class="secondary"
					disabled={saved}
					onclick={() => workspace.addToBoard(item)}
				>
					{saved ? 'On your board' : 'Add to board'}<span class="sr-only">: {lead.title}</span>
				</button>
			</footer>
		</article>
	{/each}
</section>

<style>
	section,
	article {
		display: grid;
		gap: 0.6rem;
	}
	h2 {
		font-size: 1.3rem;
	}
	h3 {
		font-size: 1.05rem;
	}
	p {
		margin: 0;
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
	}
	section > button {
		width: fit-content;
	}
	.excerpt {
		display: -webkit-box;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.verify {
		padding: 0.6rem 0.8rem;
		border: 1px solid var(--warn);
		border-radius: var(--radius);
		background: var(--warn-soft);
		font-size: var(--text-sm);
	}
	.verify ul {
		margin: 0.3rem 0 0;
		padding-left: 1.1rem;
		columns: 2 14rem;
	}
	summary {
		cursor: pointer;
		font-size: var(--text-sm);
		font-weight: 600;
	}
	dl {
		margin: 0.5rem 0 0;
		font-size: var(--text-sm);
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0 0 0.5rem;
	}
	footer {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		align-items: center;
		justify-content: space-between;
		font-size: var(--text-sm);
	}
	button:disabled {
		cursor: default;
	}
</style>
