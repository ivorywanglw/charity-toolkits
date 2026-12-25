<script lang="ts">
	import mark from 'toolkit-style/icons/highlight.svg';

	const secure = new URL(location.href);
	secure.protocol = 'https:';
</script>

<main>
	<h1 class="site-name"><img class="site-mark" src={mark} alt="" />Impact report helper</h1>
	<div class="notice bad" role="alert">
		<p><strong>Stop: this page needs an address that starts with https.</strong></p>
		<p>
			This one starts with http. Someone on the network could change the page on its way to you and
			read the files you add, so it does not take any.
		</p>
	</div>
	<p>Try <a href={secure.href}>{secure.href}</a>.</p>
	<p>If that does not open, ask the person who runs this website to turn on HTTPS.</p>
</main>

<style>
	main {
		display: grid;
		gap: 1rem;
		width: min(100%, 44rem);
		margin-inline: auto;
		padding: 1rem clamp(1rem, 3vw, 2rem);
	}

	.site-name {
		padding: 0;
		font-family: var(--font);
	}

	.notice p + p {
		margin-top: 0.5rem;
	}

	a {
		overflow-wrap: anywhere;
	}
</style>
