<script lang="ts">
	/** Charities from the register search, with why each might be worth a look. */
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { day, money, plural } from '#lib/format.js';
	import type { PeerSort } from '#lib/matching/peer-score.js';
	import type { PeerSearch } from '#lib/server/charity.js';
	import { SORT_KEY } from '#lib/workspace/address.js';
	import { MAX_SHORTLIST } from '#lib/workspace/shortlist.js';
	import { workspace } from '#lib/workspace/workspace.svelte.js';

	let { result, sort }: { result: PeerSearch; sort: PeerSort } = $props();
	const near = $derived(result.peers.some((p) => p.distanceMiles !== null));
	const order = $derived(sort === 'distance' && !near ? 'match' : sort);
	const peers = $derived(result.peers);
	const top = $derived(peers.slice(0, 3).filter((p) => !workspace.isShortlisted(p.id)));
	const noIncome = $derived(peers.filter((p) => p.income === null).length);
	const full = $derived(workspace.shortlist.length >= MAX_SHORTLIST);

	/** The register sorts, because it holds every match and this page holds only the first few. */
	function sortBy(wanted: string) {
		const query = new URLSearchParams(page.url.search);
		query.set(SORT_KEY, wanted);
		return goto(`${page.url.pathname}?${query}`, { replace: true, reset: false });
	}
</script>

<div class="bar">
	{#if workspace.searching}
		<p class="muted" role="status">Searching the charity register…</p>
	{:else}
		<p>
			Showing <strong>{peers.length}</strong> of {plural(result.totalCount, 'charity', 'charities')}
			{result.source ? `on ${result.source.name}, as it stood on ${day(result.source.asOf)}` : ''}.
			{#if noIncome}{noIncome}
				{noIncome === 1 ? 'has' : 'have'} no published income, so size is left out of their match.{/if}
			{#if result.orderedAmong}This order covers only the {result.orderedAmong} closest matches.{/if}
		</p>
	{/if}
	<label class="field">
		Sort by
		<select value={order} onchange={(e) => sortBy(e.currentTarget.value)}>
			<option value="match">Closest match</option>
			<option value="distance" disabled={!near}>Nearest{near ? '' : ' (add a postcode)'}</option>
			<option value="income">Largest income</option>
		</select>
	</label>
	{#if top.length && !workspace.searching}
		<button
			type="button"
			class="secondary"
			disabled={full}
			onclick={() => workspace.addToShortlist(top)}
		>
			Add the top 3 to compare
		</button>
	{/if}
</div>
{#if !workspace.searching}
	<ul>
		{#each peers as peer (peer.id)}
			{@const added = workspace.isShortlisted(peer.id)}
			<li class="card">
				<h3><a href={peer.href} target="_blank" rel="noreferrer">{peer.name}</a></h3>
				<p class="muted">
					{[
						`Charity ${peer.number}`,
						peer.area,
						peer.distanceMiles === null ? null : `${peer.distanceMiles} miles away`,
						peer.income === null
							? 'income not published'
							: `${money(peer.income)}${peer.accountsTo ? ` in the year to ${day(peer.accountsTo)}` : ' a year'}`
					]
						.filter(Boolean)
						.join(' · ')}
				</p>
				{#if peer.warning}<p>
						<strong>The register says that this charity is {peer.warning}.</strong>
					</p>{/if}
				<p class="purpose">{peer.purpose || 'The register does not say what this charity does.'}</p>
				<p class="muted">
					{#if peer.sharedTags.length}Themes in common: {peer.sharedTags.join(', ')}.
					{:else if peer.sharedWords.length}Words in common: {peer.sharedWords
							.slice(0, 6)
							.join(', ')}.
					{:else}Nothing in common that we recognise.{/if}
					{peer.score.total === null
						? 'Too little is known to score.'
						: `Match ${peer.score.total} out of 100.`}
				</p>
				<button
					type="button"
					class="secondary"
					disabled={!added && full}
					onclick={() => workspace.toggleShortlist(peer)}
				>
					{added ? 'Remove from comparison' : 'Compare'}<span class="sr-only">: {peer.name}</span>
				</button>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem 1rem;
		align-items: end;
	}
	.bar p {
		flex: 1 1 20rem;
	}
	p {
		margin: 0;
		font-size: var(--text-sm);
	}
	ul {
		list-style: none;
		margin: 0.8rem 0 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(24rem, 100%), 1fr));
		gap: 0.8rem;
	}
	li {
		display: grid;
		gap: 0.45rem;
		align-content: start;
	}
	h3 {
		font-size: 1.05rem;
	}
	.purpose {
		display: -webkit-box;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	li button {
		justify-self: start;
		align-self: end;
	}
</style>
