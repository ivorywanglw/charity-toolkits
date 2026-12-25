<script lang="ts">
	/** Shortlisted charities side by side. One column each, one row per fact. */
	import { CRITERIA, levelLabel } from '#lib/collaborate/match.js';
	import { day, money } from '#lib/format.js';
	import { workspace } from '#lib/workspace/workspace.svelte.js';
	import { describeRatio, type Comparison, type You } from './compare.js';
	import type { PairEvidence } from './evidence.js';

	let {
		rows,
		you,
		evidence
	}: { rows: Comparison[]; you: You; evidence: Record<string, PairEvidence | null> } = $props();

	const linked = $derived(
		(['boroughs', 'funders'] as const).filter((key) => rows.some((r) => evidence[r.peer.id]?.[key]))
	);
	const LINKS = {
		boroughs: 'London boroughs both name',
		funders: 'Funders in common'
	} as const;
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroll" role="region" aria-label="Comparison table" tabindex="0">
	<table>
		<thead>
			<tr>
				<th scope="col"><span class="sr-only">Fact</span></th>
				{#each rows as { peer } (peer.id)}
					<th scope="col">
						<a href={peer.href} target="_blank" rel="noreferrer">{peer.name}</a>
						<button type="button" class="linkish" onclick={() => workspace.toggleShortlist(peer)}>
							Remove<span class="sr-only"> {peer.name}</span>
						</button>
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			<tr>
				<th scope="row">What they do</th>
				{#each rows as { peer } (peer.id)}<td>
						{peer.purpose || 'The register does not say'}
					</td>{/each}
			</tr>
			<tr>
				<th scope="row">Who they help</th>
				{#each rows as { peer } (peer.id)}<td>{peer.whoHelps?.join(', ') || 'Not known'}</td>{/each}
			</tr>
			{#if rows.some((r) => r.peer.warning)}
				<tr>
					<th scope="row">Warning on the register</th>
					{#each rows as { peer } (peer.id)}<td>
							{peer.warning ? `This charity is ${peer.warning}` : 'None'}
						</td>{/each}
				</tr>
			{/if}
			<tr>
				<th scope="row">Yearly income</th>
				{#each rows as { peer, incomeRatio } (peer.id)}
					<td>
						{peer.income === null ? 'Not published' : money(peer.income)}
						{#if peer.income !== null && peer.accountsTo}<small>
								Year to {day(peer.accountsTo)}
							</small>{/if}
						{#if describeRatio(incomeRatio)}<small>{describeRatio(incomeRatio)}</small>{/if}
					</td>
				{/each}
			</tr>
			<tr>
				<th scope="row">Registered address</th>
				{#each rows as { peer, miles } (peer.id)}
					<td>
						{[peer.area, peer.postcode].filter(Boolean).join(', ') || 'Not known'}
						{#if miles !== null}<small>
								{miles} miles from {you.id ? 'yours' : 'your postcode'}
							</small>{/if}
					</td>
				{/each}
			</tr>
			{#each rows[0].criteria as criterion, i (criterion.key)}
				<tr>
					<th scope="row">{criterion.label}</th>
					{#each rows as row (row.peer.id)}
						<td>
							<span class="level" data-level={row.criteria[i].value}>
								{levelLabel(row.criteria[i].value)}
							</span>
							<small>{row.criteria[i].reason}</small>
						</td>
					{/each}
				</tr>
			{/each}
			<tr>
				<th scope="row">
					Fit score <small>
						{CRITERIA.map((c) => `${c.label} ${Math.round(c.weight * 100)}%`).join(', ')}
					</small>
				</th>
				{#each rows as { peer, score } (peer.id)}
					<td>
						{#if score === null}Too little is known to score{:else}<strong>{score}</strong> out of
							100{#if !score}<small>
									Nothing in what they do connects, so distance and local need do not count.
								</small>{/if}{/if}
					</td>
				{/each}
			</tr>
			{#each linked as key (key)}
				<tr>
					<th scope="row">{LINKS[key]}</th>
					{#each rows as { peer } (peer.id)}<td>
							{evidence[peer.id]?.[key] ?? 'None found in our copy'}
						</td>{/each}
				</tr>
			{/each}
			<tr>
				<th scope="row">Not known</th>
				{#each rows as { peer, unknown } (peer.id)}
					<td>{unknown.length ? unknown.join(', ') : 'Nothing missing from this table'}</td>
				{/each}
			</tr>
			<tr>
				<th scope="row">Find out more</th>
				{#each rows as { peer } (peer.id)}
					<td>
						<a href={peer.href} target="_blank" rel="noreferrer">
							Register entry
						</a>{#if peer.website},
							<a href={peer.website} target="_blank" rel="noreferrer">website</a>{/if}
						{#if peer.asOf}<small>
								These facts are from the register on {day(peer.asOf)}.
							</small>{/if}
					</td>
				{/each}
			</tr>
		</tbody>
	</table>
</div>

<style>
	.scroll {
		overflow: auto;
		max-height: 85vh;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius-card);
	}
	table {
		border-collapse: separate;
		border-spacing: 0;
		font-size: var(--text-sm);
	}
	th,
	td {
		padding: 0.65rem 0.8rem;
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid var(--line);
		background: var(--surface);
	}
	td,
	thead th {
		min-width: 15rem;
		max-width: 22rem;
	}
	thead th {
		position: sticky;
		top: 0;
		z-index: 2;
	}
	thead a {
		display: block;
		font-size: 0.95rem;
	}
	thead .linkish {
		font-size: var(--text-sm);
	}
	tbody th,
	thead th:first-child {
		position: sticky;
		left: 0;
		z-index: 1;
		width: 11rem;
		min-width: 11rem;
		border-right: 1px solid var(--line);
	}
	thead th:first-child {
		z-index: 3;
	}
	small {
		display: block;
		margin-top: 0.15rem;
		color: var(--muted);
		font-weight: 400;
		font-size: var(--text-sm);
	}
	.level {
		font-weight: 600;
	}
	.level[data-level='1'] {
		color: var(--ink);
		font-weight: 500;
	}
	.level:not([data-level]) {
		color: var(--muted);
		font-weight: 500;
	}
	@media (max-width: 700px) {
		tbody th,
		thead th:first-child {
			width: 7.5rem;
			min-width: 7.5rem;
		}
	}
</style>
