<script lang="ts">
	import { downloadFile } from '#lib/client/download.js';
	import { compare, comparisonCsv, type You } from '#lib/partners/compare.js';
	import DraftSummary from '#lib/partners/DraftSummary.svelte';
	import {
		pairEvidence,
		trusteeNote,
		type PairEvidence,
		type TrusteeCheck
	} from '#lib/partners/evidence.js';
	import FactTable from '#lib/partners/FactTable.svelte';
	import PeerList from '#lib/partners/PeerList.svelte';
	import Trustees from '#lib/partners/Trustees.svelte';
	import { MAX_SHORTLIST } from '#lib/workspace/shortlist.js';
	import { workspace } from '#lib/workspace/workspace.svelte.js';

	let { data } = $props();

	const result = $derived(workspace.result);
	const focus = $derived(result?.focus ?? null);
	const you = $derived<You>({
		id: focus?.id ?? null,
		name: focus?.name ?? 'Your search',
		number: focus?.number ?? '',
		text: [data.filters.q, focus?.description].filter(Boolean).join('. '),
		income: focus?.income ?? null,
		lat: focus?.lat ?? result?.origin?.lat ?? null,
		lng: focus?.lng ?? result?.origin?.lng ?? null
	});

	let evidence = $state.raw<Record<string, PairEvidence | null>>({});
	$effect(() => {
		const from = focus && { id: focus.id, name: focus.name, number: focus.number };
		const peers = workspace.shortlist;
		let current = true;
		evidence = {};
		if (from)
			Promise.all(
				peers.map(async (peer) => [peer.id, await pairEvidence(from, peer)] as const)
			).then((pairs) => {
				if (current) evidence = Object.fromEntries(pairs);
			});
		return () => {
			current = false;
		};
	});

	let trustees = $state.raw<TrusteeCheck | null>(null);
	const names = $derived(
		new Map([
			...(you.id ? [[you.id, you.name] as const] : []),
			...workspace.shortlist.map((p) => [p.id, p.name] as const)
		])
	);
	const rows = $derived(
		workspace.shortlist
			.filter((peer) => peer.id !== you.id)
			.map((peer) => compare(you, peer, evidence[peer.id]?.need))
	);

	const saveCsv = () =>
		downloadFile(
			'partner-comparison.csv',
			'text/csv',
			comparisonCsv(
				rows,
				Object.fromEntries(rows.map(({ peer }) => [peer.id, trusteeNote(peer.id, trustees, names)]))
			)
		);
</script>

<svelte:head><title>Partners | Place, Partnerships &amp; Funding</title></svelte:head>

<h1>Compare possible partners</h1>
<p class="lead">
	Put up to {MAX_SHORTLIST} charities side by side. The table gathers what public records say and marks
	what they leave out. It cannot tell you whether a charity wants a partner.
</p>

{#if rows.length}
	<section aria-labelledby="compare-title">
		<div class="head">
			<h2 id="compare-title">Side by side <span class="muted">({rows.length})</span></h2>
			<button type="button" class="secondary" onclick={saveCsv}>Download as a spreadsheet</button>
			<button type="button" onclick={() => (workspace.shortlist = [])}>Clear</button>
		</div>
		{#if !you.text}
			<p class="notice">
				Add an issue or your charity number above. Without one there is nothing to compare these
				charities with.
			</p>
		{/if}
		<FactTable {rows} {you} {evidence} />
		<Trustees own={focus} shortlist={rows.map((r) => r.peer)} bind:check={trustees} />
		{#if workspace.settings.draftSummaries}
			<DraftSummary {rows} {you} issue={data.filters.q} usesAi={data.draftSummariesUseAi} />
		{/if}
	</section>
{/if}

<section aria-labelledby="results-title">
	<h2 id="results-title">Charities like yours</h2>
	{#if !data.searched}
		<p class="card">
			Search above by issue, postcode or your charity number to find charities to compare.
		</p>
	{:else if result?.peers.length}
		<PeerList {result} sort={data.filters.sort} />
	{:else if workspace.searching}
		<p class="card muted">Searching the charity register…</p>
	{:else if result && !result.searchError}
		<p class="card">
			No charity matches. Try fewer words, a wider distance{data.filters.size === 'any'
				? ''
				: ', any size'}{data.filters.hasWebsite ||
			data.filters.hasAccounts ||
			data.filters.registeredAfter
				? ', or fewer of the extra filters'
				: ''}.
		</p>
	{/if}
</section>

<style>
	h2 {
		font-size: 1.4rem;
	}
	.lead {
		max-width: 68ch;
		margin: 0.4rem 0 1.2rem;
		color: var(--ink-2);
	}
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.9rem;
		margin-bottom: 1.8rem;
	}
	section > p {
		margin: 0;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
	}
	.head h2 {
		margin-right: auto;
	}
</style>
