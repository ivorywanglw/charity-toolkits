<script lang="ts">
	import { day, plural } from '#lib/format.js';
	import { workspace } from '#lib/workspace/workspace.svelte.js';
	import { itemFromMatch } from './board.ts';
	import CheckList from './CheckList.svelte';
	import type { ProgrammeMatch } from './matching.ts';
	import { opportunityLabels } from './opportunities.ts';

	let { match }: { match: ProgrammeMatch } = $props();
	const programme = $derived(match.programme);
	/** The funder's words as written, with an ellipsis where the quotation starts or stops mid-sentence. */
	const quote = $derived(
		programme.quotes?.[0]?.text.replace(/^(?=[a-z])/, '… ').replace(/,$/, ' …')
	);
	const item = $derived(itemFromMatch(match, new Date()));
	const saved = $derived(workspace.board.some((i) => i.id === item.id));
	const ruledOut = $derived(match.blockers.length > 0);
	const fitted = $derived(match.checks.filter((c) => c.status === 'pass' || c.stale === 'pass'));
</script>

<article class="card" class:ruled-out={ruledOut}>
	<header>
		<div>
			<h3>{programme.title}</h3>
			<p class="muted">{programme.funderName ?? programme.funderId} · {programme.amount}</p>
		</div>
		<span
			class="tag"
			class:accent={match.currentStatus === 'open'}
			class:warn={match.currentStatus === 'needs-review'}
		>
			{opportunityLabels[match.currentStatus]}
		</span>
	</header>
	{#if ruledOut}
		<ul class="reasons">
			{#each match.blockers as check}<li><strong>{check.label}:</strong> {check.detail}</li>{/each}
		</ul>
	{:else if fitted.length}
		<p class="fitted">
			{match.passed ? 'Fits' : `Fitted on ${day(programme.reviewedAt)}`}:
			{fitted.map((c) => c.label.toLowerCase()).join(', ')}
		</p>
	{/if}
	{#if match.purpose.terms.length}
		<p class="muted">Words in common with your purpose: {match.purpose.terms.join(', ')}</p>
	{/if}
	{#if match.peer?.peerCount}
		<p class="muted">
			This funder has given to {plural(
				match.peer.peerCount,
				'similar charity',
				'similar charities'
			)}
			in the last five years.
		</p>
	{/if}
	{#if quote}
		<blockquote>
			“{quote}”
			<cite>{programme.funderName ?? 'The funder'}, read {day(programme.reviewedAt)}</cite>
		</blockquote>
	{/if}
	<details>
		<summary>All {match.checks.length} checks</summary>
		<CheckList checks={match.checks} />
	</details>
	<footer>
		{#if !quote}<span class="muted">Rules last read {day(programme.reviewedAt)}</span>{/if}
		<a href={programme.sourceUrl} target="_blank" rel="noreferrer">Funder’s page</a>
		<button
			type="button"
			class="secondary"
			disabled={saved}
			onclick={() => workspace.addToBoard(item)}
		>
			{saved ? 'On your board' : 'Add to board'}<span class="sr-only">: {programme.title}</span>
		</button>
	</footer>
</article>

<style>
	article {
		display: grid;
		gap: 0.55rem;
	}
	.ruled-out {
		background: transparent;
	}
	header,
	footer {
		display: flex;
		gap: 0.5rem 1rem;
		align-items: start;
		justify-content: space-between;
		flex-wrap: wrap;
	}
	/* On a narrow screen the status goes under the title, so that no word has to break. */
	header div {
		flex: 1 12rem;
	}
	header .tag {
		flex-shrink: 0;
	}
	h3 {
		font-size: 1.1rem;
	}
	p,
	ul {
		margin: 0;
		font-size: var(--text-sm);
	}
	blockquote {
		margin: 0;
		font-size: var(--text-sm);
	}
	cite {
		color: var(--muted);
		font-style: normal;
	}
	.reasons {
		padding: 0;
		list-style: none;
	}
	.reasons strong {
		color: var(--bad);
	}
	.fitted {
		color: var(--ink);
		font-weight: 500;
	}
	summary {
		cursor: pointer;
		width: fit-content;
		font-size: var(--text-sm);
		font-weight: 600;
	}
	details[open] summary {
		margin-bottom: 0.7rem;
	}
	footer {
		align-items: center;
		font-size: var(--text-sm);
	}
	footer .muted {
		margin-right: auto;
	}
	button:disabled {
		cursor: default;
	}
</style>
