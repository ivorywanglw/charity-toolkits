<script lang="ts">
	import { resolve } from '$app/paths';
	import { plural } from '#lib/format.ts';
	import { store } from '#lib/store.svelte.ts';
	import { summariseSupplier } from '#lib/summary.ts';
	import art from 'toolkit-style/art/it.svg';
	import apps from 'toolkit-style/icons/apps.svg';
	import mail from 'toolkit-style/icons/mail-exclamation.svg';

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

<div class="hero">
	<div>
		<h1>Is your IT supplier looking after your charity?</h1>
		<p class="lead">
			You don’t need to know about IT. Ask six plain questions, compare the replies with what a good
			answer sounds like, and take one page to your trustees.
		</p>

		<div class="start">
			{#if started}
				<a class="button primary" href={resolve('/check')}>Carry on with your check</a>
				<p class="muted">
					{plural(store.data.suppliers.length, 'supplier')} on your list. {toAsk
						? `${plural(toAsk, 'first question')} still to answer.`
						: 'All the first questions are answered.'}
				</p>
			{:else}
				<a class="button primary" href={resolve('/check')}>Check your IT supplier</a>
				<p class="muted">No account. What you type stays in this browser.</p>
			{/if}
		</div>
	</div>
	<img class="hero-art" src={art} alt="" width="360" height="260" />
</div>

<ol class="how">
	<li><strong>Add your supplier</strong> and copy the questions into an email.</li>
	<li><strong>Record the replies</strong> next to the good answers and red flags.</li>
	<li><strong>Print one page</strong> with what to fix and what to chase.</li>
</ol>

<h2>Also here</h2>
<div class="card also">
	<a href={resolve('/software')}>
		<img class="icon-tile" src={apps} alt="" />
		<span>
			<strong>List your software</strong> See what you pay for, what renews soon, and which tools may
			do the same job.
		</span>
	</a>
	<a href={resolve('/scam')}>
		<img class="icon-tile" src={mail} alt="" />
		<span>
			<strong>Check a suspicious message</strong> Six quick questions for anyone who handles a shared
			inbox. Nothing is saved.
		</span>
	</a>
</div>

<style>
	.hero {
		margin-bottom: 32px;
	}
	.hero .lead {
		margin: 0;
	}
	.start {
		margin-top: 20px;
	}
	.start p {
		margin: 10px 0 0;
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
		gap: 24px 40px;
		margin: 0;
	}
	.also a {
		display: flex;
		gap: 14px;
		align-items: start;
		color: var(--ink-2);
		text-decoration: none;
	}
	.also strong {
		display: block;
		color: var(--accent);
		font-size: var(--text-lg);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.also a:hover strong {
		color: var(--accent-hover);
		text-decoration-thickness: 2px;
	}
	.also .icon-tile {
		flex: none;
	}
</style>
