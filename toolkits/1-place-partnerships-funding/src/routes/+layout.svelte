<script lang="ts">
	import '../app.css';
	import display from 'toolkit-style/display.js?raw';

	let { children } = $props();
</script>

<svelte:head>
	<!-- Part of the page, so that the chosen look applies before the first paint. -->
	{@html `<script>${display}</` + 'script>'}
</svelte:head>

{@render children()}
