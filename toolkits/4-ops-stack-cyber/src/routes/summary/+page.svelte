<script lang="ts">
	import { resolve } from '$app/paths';
	import ScrollTable from '#lib/components/ScrollTable.svelte';
	import { formatDate, today } from '#lib/dates.ts';
	import { money, plural } from '#lib/format.ts';
	import { firstQuestions } from '#lib/questions.ts';
	import { LIMITS } from '#lib/state.ts';
	import { store } from '#lib/store.svelte.ts';
	import { buildSummary } from '#lib/summary.ts';

	const summary = $derived(buildSummary(store.data, today()));
	const empty = $derived(!store.data.suppliers.length && !store.data.tools.length);
</script>

<svelte:head><title>Trustee summary · IT check-up</title></svelte:head>

{#if !store.ready || empty}
	<h1>Trustee summary</h1>
	{#if store.ready}
		<p class="lead">There is nothing to show yet.</p>
		<p>
			<a class="btn" href={resolve('/check')}>Check your IT supplier</a>
		</p>
	{/if}
{:else}
	<div class="no-print controls">
		<div>
			<label for="charity">Your charity’s name</label>
			<input id="charity" bind:value={store.data.charity} maxlength={LIMITS.name} />
		</div>
		<button class="btn" onclick={() => window.print()}>Print or save as PDF</button>
	</div>

	<h1>IT check-up{store.data.charity ? `: ${store.data.charity}` : ''}</h1>
	<p class="muted">
		Prepared {formatDate(today())} from what staff recorded. Nobody has independently checked it.
	</p>

	{#if summary.concerns.length}
		<h2>Concerns</h2>
		<ul>
			{#each summary.concerns as { supplier, question, reply, next }, index (index)}
				<li>
					<strong>{supplier}: {question}</strong><br />
					{#if reply}They said: “{reply}”<br />{/if}
					{next}
				</li>
			{/each}
		</ul>
	{/if}
	{#if summary.actions.length}
		<h2>To chase or decide</h2>
		<ul>
			{#each summary.actions as action, index (index)}<li>{action}</li>{/each}
		</ul>
	{/if}
	{#if !summary.concerns.length && !summary.actions.length}
		<h2>No actions</h2>
		<p>Nothing recorded so far needs a decision.</p>
	{/if}

	{#if summary.suppliers.length}
		<h2>IT suppliers</h2>
		<ScrollTable label="IT suppliers">
			<thead>
				<tr>
					<th scope="col">Supplier</th>
					<th scope="col" class="num">Concerns</th>
					<th scope="col" class="num">Not sure</th>
					<th scope="col" class="num">Good answers</th>
					<th scope="col" class="num">Still to ask</th>
				</tr>
			</thead>
			<tbody>
				{#each summary.suppliers as { supplier, concerns, unsure, good, toAsk } (supplier.id)}
					<tr>
						<th scope="row">{supplier.name}</th>
						<td class="num">{concerns.length}</td>
						<td class="num">{unsure.length}</td>
						<td class="num">{good.length}</td>
						<td class="num">{toAsk.length} of {firstQuestions.length}</td>
					</tr>
				{/each}
			</tbody>
		</ScrollTable>
	{/if}

	{#if store.data.tools.length}
		<h2>Software</h2>
		<p>
			{plural(store.data.tools.length, 'tool')}, {money(summary.spend.total)} a year{summary.spend
				.unknown
				? `, not counting ${plural(summary.spend.unknown, 'tool')} with no cost entered`
				: ''}.
		</p>
	{/if}
{/if}

<style>
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		align-items: end;
		margin-bottom: 32px;
	}
	.controls > div {
		flex: 1 1 260px;
	}
	li {
		margin-bottom: 6px;
		max-width: 75ch;
	}
</style>
