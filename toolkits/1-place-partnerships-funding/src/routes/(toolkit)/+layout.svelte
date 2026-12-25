<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { page } from '$app/state';
	import ContextBar from '#lib/workspace/ContextBar.svelte';
	import { workspace } from '#lib/workspace/workspace.svelte.js';

	let { data, children } = $props();

	onMount(() => workspace.load());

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
		const query = new URLSearchParams(page.url.search);
		for (const key of [...query.keys()])
			if (['tab', 'award', 'year', 'page', 'layers'].includes(key) || key.startsWith('p.'))
				query.delete(key);
		return query.size ? `?${query}` : '';
	});
	const views = $derived([
		{ path: '/', label: 'Funding' },
		{ path: '/partners', label: 'Partners', count: workspace.shortlist.length },
		{ path: '/area', label: 'Area picture' }
	]);
</script>

<a class="skip-link" href="#main">Skip to content</a>
<div class="shell">
	<header class="site-header">
		<a class="site-name" href="/">Place, Partnerships &amp; Funding</a>
		<nav class="site-nav" aria-label="Views">
			{#each views as view}
				<a
					href="{view.path}{shared}"
					aria-current={page.url.pathname === view.path ? 'page' : undefined}
				>
					{view.label}{#if view.count}<span class="count"><span class="sr-only">, shortlisted: </span>{view.count}</span>{/if}
				</a>
			{/each}
		</nav>
	</header>
	{#if !['/sources', '/settings'].includes(page.url.pathname)}
		<ContextBar filters={data.filters} searched={data.searched} />
	{/if}
	{#if workspace.result?.searchError}
		<p class="notice" role="alert">{workspace.result.searchError}</p>
	{/if}
	<main id="main">{@render children()}</main>
	<footer class="muted">
		<span>Built on public charity data. Your shortlist and funding board stay in this browser.</span>
		<span><a href="/sources">Sources and licences</a> · <a href="/settings">Settings</a></span>
	</footer>
</div>

<style>
	.shell {
		width: min(1400px, 100% - 2rem);
		min-height: 100vh;
		margin: 0 auto;
		padding: 0.9rem 0 1.25rem;
		display: grid;
		grid-template-rows: auto auto auto 1fr auto;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.9rem;
	}
	header {
		padding-inline: 0;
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
		grid-row: 4;
		min-width: 0;
	}
	footer {
		grid-row: 5;
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.4rem 1rem;
		border-top: 1px solid var(--line);
		padding-top: 0.8rem;
		font-size: var(--text-sm);
	}
	@media (max-width: 520px) {
		nav a {
			padding: 0.5rem 0.6rem;
		}
	}
</style>
