<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import art from 'toolkit-style/art/place.svg';
	import mark from 'toolkit-style/icons/map-pin.svg';
	import { sharedSearch } from '#lib/workspace/address.js';
	import ContextBar from '#lib/workspace/ContextBar.svelte';
	import KeepCopy from '#lib/workspace/KeepCopy.svelte';
	import { workspace } from '#lib/workspace/workspace.svelte.js';

	let { data, children } = $props();

	/** The server sends the page before its scripts. Until they run, whatever someone enters is lost. */
	let ready = $state(false);
	onMount(() => {
		workspace.load();
		ready = true;
	});

	$effect(() => {
		const search = data.search;
		let current = true;
		untrack(() => {
			workspace.searching = search !== null;
			if (!search) workspace.result = null;
		});
		search?.then((result) => {
			if (!current) return;
			workspace.result = result;
			workspace.searching = false;
		});
		return () => {
			current = false;
		};
	});

	/** The search travels between views. A view's own parameters do not. */
	const shared = $derived.by(() => {
		const query = sharedSearch(page.url.search);
		return query.size ? `?${query}` : '';
	});
	/** The very first screen: Funding, before anyone has searched. */
	const first = $derived(
		page.url.pathname === '/' && !data.searched && !page.url.searchParams.has('tab')
	);
	const views = $derived([
		{ path: '/', label: 'Funding' },
		{ path: '/partners', label: 'Partners', count: workspace.shortlist.length },
		{ path: '/area', label: 'Area picture' }
	]);
</script>

<a class="skip-link" href="#main">Skip to content</a>
<div class="shell">
	<header class="site-header">
		<a class="site-name" href="/">
			<img class="site-mark" src={mark} alt="" />Place, Partnerships &amp; Funding
		</a>
		<nav class="site-nav" aria-label="Views">
			{#each views as view}
				<a
					href="{view.path}{shared}"
					aria-current={page.url.pathname === view.path ? 'page' : undefined}
				>
					{view.label}{#if view.count}<span class="count">
							<span class="sr-only">, shortlisted: </span>{view.count}
						</span>{/if}
				</a>
			{/each}
		</nav>
		<toolkit-display class="no-print"></toolkit-display>
	</header>
	<main id="main">
		<fieldset class="until-ready" role="presentation" disabled={!ready}>
			{#if !['/sources', '/settings'].includes(page.url.pathname)}
				<div class={{ hero: first }}>
					{#if first}
						<div>
							<h1>Rule out the wrong funders first</h1>
							<p class="lead">
								Tell us what you need funded. We compare it with each programme’s published rules,
								show which rule fails, and leave the rest for you to verify.
							</p>
						</div>
						<img class="hero-art" src={art} alt="" width="360" height="260" />
					{/if}
					<ContextBar filters={data.filters} searched={data.searched} />
				</div>
			{/if}
			{#if workspace.result?.searchError}
				<p class="notice" role="alert">{workspace.result.searchError}</p>
			{/if}
			<div>{@render children()}</div>
		</fieldset>
		{#if !ready}
			<p class="notice waiting">
				This page is still loading. If this note stays,
				<a href="{page.url.pathname}{page.url.search}" data-sveltekit-reload>load it again</a>.
				<noscript>It needs JavaScript, which is off in this browser.</noscript>
			</p>
		{/if}
	</main>
	<footer class="muted">
		<span>
			Built on public charity data. Your shortlist and funding board stay in this browser.
			<KeepCopy />
		</span>
		<span>
			<a href="/sources">Sources and licences</a> ·
			<a
				href="https://github.com/ivorywanglw/charity-toolkits/tree/main/toolkits/1-place-partnerships-funding"
			>
				Source code (AGPL-3.0)
			</a>
			·
			<a href="/settings">Settings</a>
		</span>
	</footer>
</div>

<style>
	.shell {
		width: min(1400px, 100% - 2rem);
		min-height: 100vh;
		margin: 0 auto;
		padding: 0.9rem 0 1.25rem;
		display: grid;
		grid-template-rows: auto 1fr auto;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.9rem;
	}
	header {
		padding-inline: 0;
	}
	header :global(.display-panel) {
		right: 0;
	}
	/* The name takes two lines on a phone. They line up beside the mark. */
	.site-name {
		display: flex;
		align-items: center;
	}
	.count {
		margin-left: 0.4rem;
		padding: 0 0.4rem;
		border-radius: 1rem;
		background: var(--accent-soft);
		color: var(--accent);
		font-size: var(--text-sm);
	}
	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 1.4rem;
		align-content: start;
		min-width: 0;
	}
	.until-ready {
		display: contents;
	}
	/* Browsers fade a disabled list, which would flicker each time a page opens. */
	.until-ready:disabled :global(select) {
		opacity: 1;
	}
	/* Most pages are ready before this note would show. */
	.waiting {
		position: fixed;
		inset: auto 1rem 1rem;
		z-index: 1000;
		width: fit-content;
		margin-inline: auto;
		animation: appear 1s step-end backwards;
	}
	@keyframes appear {
		from {
			visibility: hidden;
		}
	}
	footer {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.4rem 1rem;
		border-top: 1px solid var(--line);
		padding-top: 0.8rem;
		font-size: var(--text-sm);
	}
	@media (max-width: 520px) {
		.site-name {
			font-size: var(--text);
		}
		nav a {
			padding: 0.5rem 0.6rem;
		}
	}
</style>
