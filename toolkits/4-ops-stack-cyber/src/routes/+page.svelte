<script lang="ts">
	import { resolve } from '$app/paths';
	import { plural } from '#lib/format.ts';
	import { store } from '#lib/store.svelte.ts';
	import { summariseSupplier } from '#lib/summary.ts';

	const toAsk = $derived(
		store.data.suppliers.reduce((sum, s) => sum + summariseSupplier(s).toAsk.length, 0),
	);
	const started = $derived(store.ready && store.data.suppliers.length > 0);
</script>

<svelte:head>
	<title>IT check-up for small charities</title>
	<meta
		name="description"
		content="Find out whether your charity’s IT supplier is doing the basics. Six plain questions, what a good answer sounds like, and a one-page summary for trustees."
	/>
</svelte:head>

<h1>Is your IT supplier looking after your charity?</h1>
<p class="lead">
	You don’t need to know about IT. Ask six plain questions, compare the replies with what a good
	answer sounds like, and take one page to your trustees.
</p>

<div class="start">
	{#if started}
		<a class="btn" href={resolve('/check')}>Carry on with your check</a>
		<p class="muted">
			{plural(store.data.suppliers.length, 'supplier')} on your list. {toAsk
				? `${plural(toAsk, 'first question')} still to answer.`
				: 'All the first questions are answered.'}
		</p>
	{:else}
		<a class="btn" href={resolve('/check')}>Check your IT supplier</a>
		<p class="muted">No account. What you type stays in this browser.</p>
	{/if}
</div>

<ol class="how">
	<li><strong>Add your supplier</strong> and copy the questions into an email.</li>
	<li><strong>Record the replies</strong> next to the good answers and red flags.</li>
	<li><strong>Print one page</strong> with what to fix and what to chase.</li>
</ol>

<h2>Also here</h2>
<div class="also">
	<a class="card" href={resolve('/software')}>
		<h3>List your software</h3>
		<p>See what you pay for, what renews soon, and which tools may do the same job.</p>
	</a>
	<a class="card" href={resolve('/scam')}>
		<h3>Check a suspicious message</h3>
		<p>Six quick questions for anyone who handles a shared inbox. Nothing is saved.</p>
	</a>
</div>

<style>
	.start {
		margin: 24px 0 32px;
	}
	.start p {
		margin-top: 10px;
	}
	.how {
		padding-left: 1.4em;
		margin: 0;
	}
	.how li {
		margin-bottom: 8px;
	}
	.also {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
		gap: 16px;
	}
	.also .card {
		margin: 0;
		color: inherit;
		text-decoration: none;
	}
	.also h3 {
		color: var(--brand);
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.also p {
		margin: 0;
	}
</style>
