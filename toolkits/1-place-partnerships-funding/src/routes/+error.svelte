<script lang="ts">
	import { page } from '$app/state';

	const missing = $derived(page.status === 404);
</script>

<svelte:head><title>{missing ? 'Page not found' : 'Something went wrong'}</title></svelte:head>

<main>
	<h1>{missing ? 'There is no page here' : 'That did not work'}</h1>
	<p class="lead">
		{missing
			? 'The address may be old or mistyped.'
			: 'The connection may have dropped. Your shortlist and funding board are still saved in this browser.'}
	</p>
	<p>
		{#if !missing}<a class="btn accent" href={page.url.href} data-sveltekit-reload>
				Try again
			</a>{/if}
		<a class="btn" href="/">Start from Funding</a>
	</p>
</main>

<style>
	main {
		width: min(44rem, 100% - 2rem);
		margin: 15vh auto;
	}
</style>
