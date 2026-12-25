<script lang="ts">
	import '../app.css';
	import display from 'toolkit-style/display.js?raw';
	import mark from 'toolkit-style/icons/scale.svg';
	import { onMount, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { charity } from '#lib/charity/store.svelte.js';

	const { children }: { children: Snippet } = $props();

	const NAV = [
		{ route: '/', label: 'Rules' },
		{ route: '/reviews', label: 'Reviews' },
		{ route: '/induction', label: 'Induction' },
		{ route: '/charity', label: 'Your charity' }
	] as const;

	const isCurrent = (route: string) =>
		route === '/'
			? page.route.id === '/' || page.route.id?.startsWith('/rules')
			: page.route.id === route;

	// Not an effect: the store reads what it writes, so an effect would start it again.
	onMount(() => charity.start());
</script>

<svelte:head>
	<!-- Part of the page, so that the chosen look applies before the first paint and no slow request
	     can hold the page back. vite.config.ts allows it by its hash. -->
	{@html `<script>${display}</` + 'script>'}
</svelte:head>

<a class="skip-link no-print" href="#main">Skip to the page</a>

<header class="no-print">
	<div class="site-header bar">
		<a class="site-name" href={resolve('/')}>
			<img class="site-mark" src={mark} alt="" />Board toolkit
		</a>
		<nav aria-label="Main">
			<ul class="site-nav">
				{#each NAV as { route, label } (route)}
					<li>
						<a href={resolve(route)} aria-current={isCurrent(route) ? 'page' : undefined}>
							{label}
						</a>
					</li>
				{/each}
			</ul>
		</nav>
		<toolkit-display></toolkit-display>
	</div>
</header>

{#if charity.problem}
	<p class="notice bad problem no-print" role="alert">
		{charity.problem} <a href={resolve('/charity')}>Go to your copy</a>
	</p>
{/if}

<main id="main" tabindex="-1">{@render children()}</main>

<footer class="no-print">
	<div class="foot">
		<p>
			For charities in England and Wales. This is guidance, not legal advice. Contains public sector
			information licensed under the Open Government Licence v3.0.
		</p>
		<p>
			<a href={resolve('/about')}>Sources and how we label rules</a>
		</p>
	</div>
</footer>

<style>
	.bar {
		max-width: var(--page);
		margin: 0 auto;
		padding-inline: 1.25rem;
	}

	.site-nav {
		padding: 0;
		list-style: none;
	}

	main {
		max-width: var(--page);
		min-height: 60vh;
		margin: 0 auto;
		padding: 1.5rem 1.25rem 4rem;
	}

	main:focus {
		outline: none;
	}

	.problem {
		max-width: var(--page);
		margin: 1rem auto 0;
	}

	footer {
		border-top: 1px solid var(--line);
		color: var(--ink-2);
		font-size: 0.9375rem;
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.5rem 2rem;
		max-width: var(--page);
		margin: 0 auto;
		padding: 1.25rem;
	}

	.foot p:first-child {
		max-width: 42rem;
	}

	@media print {
		main {
			max-width: none;
			padding: 0;
		}
	}
</style>
