<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { download } from '#lib/download.ts';
	import { store } from '#lib/store.svelte.ts';

	let { children } = $props();

	const links = [
		{ href: resolve('/check'), label: 'IT suppliers' },
		{ href: resolve('/software'), label: 'Software' },
		{ href: resolve('/summary'), label: 'Trustee summary' },
	];

	onMount(() => store.load());
	$effect(() => store.save());

	function startAgain() {
		if (window.confirm('Delete the data this browser could not read, and start again?'))
			store.clear();
	}
</script>

<svelte:window onstorage={(event) => store.onStorage(event)} />

<a class="skip no-print" href="#main">Skip to main content</a>
<header class="no-print">
	<a class="name" href={resolve('/')}>IT check-up <span>for small charities</span></a>
	<nav aria-label="Main">
		{#each links as { href, label } (href)}
			<a {href} aria-current={page.url.pathname.startsWith(href) ? 'page' : undefined}>{label}</a>
		{/each}
		<a class="scam" href={resolve('/scam')}>Suspicious message?</a>
	</nav>
</header>

{#if store.problem}
	<div class="problem no-print" role="alert">
		{#if store.problem === 'unreadable'}
			<p>
				This browser has saved data that we could not read, so nothing you type now will be saved.
				Download it first if you want to keep it.
			</p>
			<div class="row">
				<button
					class="btn quiet"
					onclick={() => download('it-check-up-unread.json', store.rawSaved(), 'application/json')}
				>
					Download it
				</button>
				<button class="btn danger" onclick={startAgain}>Delete it and start again</button>
			</div>
		{:else}
			<p>
				Your browser is not letting us save. Before you close this page, go to
				<a href={resolve('/your-data')}>Your data</a> and download a backup.
			</p>
		{/if}
	</div>
{/if}

<main id="main" tabindex="-1">
	{@render children()}
</main>

<footer class="no-print">
	<p>What you type stays in this browser. It is not sent to us or anyone else.</p>
	<p>
		<a href={resolve('/your-data')}>Your data and backups</a> ·
		<a href={resolve('/library')}>Tech Library</a> ·
		<a href={resolve('/about')}>Sources and limits</a>
	</p>
</footer>

<style>
	.skip {
		position: absolute;
		left: -999px;
	}
	.skip:focus {
		left: 8px;
		top: 8px;
		z-index: 1;
		padding: 8px 12px;
		background: var(--surface);
	}
	header {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 8px 24px;
		padding: 12px 16px;
		background: var(--surface);
		border-bottom: 1px solid var(--line);
	}
	.name {
		color: var(--ink);
		font-size: 1.15rem;
		font-weight: 700;
		text-decoration: none;
	}
	.name span {
		color: var(--muted);
		font-weight: 400;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 20px;
		align-items: center;
	}
	nav a {
		padding: 6px 0;
	}
	nav a[aria-current] {
		color: var(--ink);
		font-weight: 700;
		text-decoration-thickness: 3px;
	}
	.scam {
		padding: 6px 14px;
		border: 2px solid var(--brand);
		border-radius: var(--radius);
		font-weight: 700;
		text-decoration: none;
	}
	.problem {
		max-width: 860px;
		margin: 16px auto 0;
		padding: 16px;
		border: 2px solid var(--concern);
		border-radius: var(--radius);
		background: var(--concern-bg);
	}
	main:focus {
		outline: none;
	}
	footer {
		padding: 24px 16px 40px;
		border-top: 1px solid var(--line);
		color: var(--muted);
		font-size: 0.92rem;
		text-align: center;
	}
	footer p {
		margin: 0 auto 6px;
	}
</style>
