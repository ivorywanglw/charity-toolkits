<script lang="ts">
	import '@fontsource-variable/atkinson-hyperlegible-next';
	import '../app.css';
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { charity } from '#lib/charity/store.svelte.js';

	const { children }: { children: Snippet } = $props();

	const NAV = [
		{ route: '/', label: 'Rules' },
		{ route: '/reviews', label: 'Reviews' },
		{ route: '/induction', label: 'Induction page' },
		{ route: '/charity', label: 'Your charity' }
	] as const;

	const isCurrent = (route: string) =>
		route === '/'
			? page.route.id === '/' || page.route.id?.startsWith('/rules')
			: page.route.id === route;

	$effect(() => charity.start());
</script>

<a class="skip no-print" href="#main">Skip to the page</a>

<header class="no-print">
	<div class="bar">
		<a class="wordmark" href={resolve('/')}>Board toolkit</a>
		<nav aria-label="Main">
			<ul>
				{#each NAV as { route, label } (route)}
					<li>
						<a href={resolve(route)} aria-current={isCurrent(route) ? 'page' : undefined}>
							{label}
						</a>
					</li>
				{/each}
			</ul>
		</nav>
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
	.skip {
		position: absolute;
		left: 1rem;
		top: -4rem;
		z-index: 10;
		padding: 0.6rem 1rem;
		background: var(--surface);
	}

	.skip:focus {
		top: 0.5rem;
	}

	header {
		border-bottom: 1px solid var(--line);
		background: var(--surface);
	}

	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 2rem;
		max-width: var(--page);
		margin: 0 auto;
		padding: 0 1.25rem;
	}

	.wordmark {
		padding: 0.9rem 0;
		color: var(--ink);
		font-size: 1.1875rem;
		font-weight: 750;
		letter-spacing: -0.01em;
		text-decoration: none;
	}

	nav ul {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1.4rem;
		padding: 0;
		list-style: none;
	}

	nav a {
		display: block;
		padding: 0.9rem 0 calc(0.9rem - 3px);
		border-bottom: 3px solid transparent;
		color: var(--ink-2);
		text-decoration: none;
	}

	nav a:hover {
		color: var(--ink);
		border-color: var(--line-strong);
	}

	nav a[aria-current] {
		border-color: var(--own);
		color: var(--ink);
		font-weight: 650;
	}

	main {
		max-width: var(--page);
		min-height: 60vh;
		margin: 0 auto;
		padding: 2rem 1.25rem 4rem;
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

	@media (max-width: 40rem) {
		.wordmark {
			padding-bottom: 0;
		}

		nav ul {
			gap: 0 1.1rem;
		}

		nav a {
			padding-top: 0.6rem;
		}
	}

	@media print {
		main {
			max-width: none;
			padding: 0;
		}
	}
</style>
