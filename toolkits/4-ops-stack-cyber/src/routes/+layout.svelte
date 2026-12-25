<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { download } from '#lib/download.ts';
	import { store } from '#lib/store.svelte.ts';
	import display from 'toolkit-style/display.js?raw';
	import mark from 'toolkit-style/icons/device-laptop.svg';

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

<svelte:head>
	<!-- Part of the page, so that the chosen look applies before the first paint and no slow request
	     can hold the page back. vite.config.ts allows it by its hash. -->
	{@html `<script>${display}</` + 'script>'}
</svelte:head>

<a class="skip-link no-print" href="#main">Skip to main content</a>
<header class="site-header no-print">
	<a class="site-name" href={resolve('/')}>
		<img class="site-mark" src={mark} alt="" />IT check-up <span>for small charities</span>
	</a>
	<nav class="site-nav" aria-label="Main">
		{#each links as { href, label } (href)}
			<a {href} aria-current={page.url.pathname.startsWith(href) ? 'page' : undefined}>{label}</a>
		{/each}
		<a class="scam" href={resolve('/scam')}>Suspicious message?</a>
	</nav>
	<toolkit-display></toolkit-display>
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
					class="button"
					onclick={() => download('it-check-up-unread.json', store.rawSaved(), 'application/json')}
				>
					Download it
				</button>
				<button class="button danger" onclick={startAgain}>Delete it and start again</button>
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

<footer class="site-footer no-print">
	<p>
		What you type stays in this browser. It is not sent to us or anyone else. Some browsers delete
		saved work after about a week without a visit.
		<a href={resolve('/your-data')}>Download a backup</a> to keep yours.
	</p>
	<p>
		<a href={resolve('/your-data')}>Your data</a> ·
		<a href={resolve('/library')}>Tech Library</a> ·
		<a href={resolve('/about')}>Sources and limits</a>
	</p>
</footer>

<style>
	.site-name span {
		color: var(--muted);
		font-weight: 400;
	}
	/* An outline, so that it stands apart from both the pages and the main button. */
	.site-nav .scam {
		border: 1px solid var(--accent);
		color: var(--accent);
		font-weight: 500;
	}
	.problem {
		max-width: 860px;
		margin: 16px auto 0;
		padding: 16px;
		border: 2px solid var(--bad);
		border-radius: var(--radius);
		background: var(--bad-soft);
	}
	main:focus {
		outline: none;
	}
	footer {
		text-align: center;
	}
	footer p {
		margin: 0 auto 6px;
	}
</style>
