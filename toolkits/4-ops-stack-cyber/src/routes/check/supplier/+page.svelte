<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import CopyText from '#lib/components/CopyText.svelte';
	import QuestionCard from '#lib/components/QuestionCard.svelte';
	import { plural } from '#lib/format.ts';
	import { firstQuestions, furtherQuestions } from '#lib/questions.ts';
	import { forget, isStarted } from '#lib/state.ts';
	import { store } from '#lib/store.svelte.ts';
	import { questionsEmail, summariseSupplier } from '#lib/summary.ts';

	// The page is built ahead of time, when there is no address to read, so wait for the browser.
	let id = $state<string | null>(null);
	let includeFurther = $state(false);

	onMount(() => {
		id = page.url.searchParams.get('id');
	});

	const supplier = $derived(store.data.suppliers.find((s) => s.id === id));
	const toAsk = $derived(supplier ? summariseSupplier(supplier).toAsk : []);
	const furtherToAsk = $derived(
		furtherQuestions.filter((q) => !isStarted(supplier?.answers[q.key])),
	);
	const furtherStarted = $derived(furtherQuestions.length - furtherToAsk.length);
	const onlyFurther = $derived(!toAsk.length);
	const inEmail = $derived([...toAsk, ...(includeFurther || onlyFurther ? furtherToAsk : [])]);

	function remove() {
		if (!supplier) return;
		if (!window.confirm(`Delete ${supplier.name} and everything you recorded about them?`)) return;
		forget(store.data, supplier.id);
		goto(resolve('/check'));
	}
</script>

<svelte:head>
	<title>{supplier ? `${supplier.name} · ` : ''}IT check-up</title>
</svelte:head>

<p class="no-print"><a href={resolve('/check')}>All suppliers</a></p>

{#if supplier}
	<h1>{supplier.name}</h1>
	<p class="lead">
		{toAsk.length
			? `${firstQuestions.length - toAsk.length} of ${firstQuestions.length} first questions answered.`
			: 'You have an answer to every first question.'}
	</p>

	{#if toAsk.length}
		<p class="notice no-print">
			Waiting for a reply? Some browsers delete saved work after about a week without a visit.
			<a href={resolve('/your-data')}>Download a backup</a> before you leave.
		</p>
	{/if}

	{#if inEmail.length}
		<details class="card" open={toAsk.length === firstQuestions.length}>
			<summary>Email {onlyFurther ? 'further' : 'the'} questions to them</summary>
			<p>Copy this into an email from your own mailbox. Ask for a reply in writing.</p>
			<CopyText
				label="Email to {supplier.name}"
				text={questionsEmail(
					supplier.name,
					store.data.charity,
					inEmail.map((q) => q.key),
				)}
			/>
			{#if !onlyFurther && furtherToAsk.length}
				<label class="check">
					<input type="checkbox" bind:checked={includeFurther} />
					Add {plural(furtherToAsk.length, 'further question')}
				</label>
			{/if}
		</details>
	{/if}

	<h2>Six to ask first</h2>
	{#each firstQuestions as question (question.key)}
		<QuestionCard {question} {supplier} />
	{/each}

	<details class="further">
		<summary>
			{plural(furtherQuestions.length, 'further question')}{furtherStarted
				? `, ${furtherStarted} started`
				: ''}
		</summary>
		<p class="muted">
			Ask these when the first six are settled, or when a contract is up for renewal.
		</p>
		{#each furtherQuestions as question (question.key)}
			<QuestionCard {question} {supplier} />
		{/each}
	</details>

	<div class="row end">
		<a class="button primary" href={resolve('/summary')}>See the trustee summary</a>
		<button class="button danger" onclick={remove}>Delete this supplier</button>
	</div>
{:else if store.ready && id !== null}
	<h1>We can’t find that supplier</h1>
	<p>
		It may have been deleted, or saved in a different browser.
		<a href={resolve('/check')}>See your suppliers</a>.
	</p>
{:else}
	<h1>Supplier check</h1>
	{#if store.ready}<p><a href={resolve('/check')}>Choose a supplier</a> to start.</p>{/if}
{/if}

<style>
	summary {
		cursor: pointer;
		font-weight: 600;
		font-size: 1.1rem;
		min-height: 28px;
	}
	details[open] > summary {
		margin-bottom: 12px;
	}
	.further {
		margin: 32px 0;
	}
	.check {
		display: flex;
		gap: 10px;
		align-items: center;
		margin: 14px 0 0;
		font-weight: 400;
	}
	.check input {
		width: 20px;
		height: 20px;
	}
	.end {
		margin-top: 32px;
	}
</style>
