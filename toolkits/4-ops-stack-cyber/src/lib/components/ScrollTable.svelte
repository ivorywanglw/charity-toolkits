<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		/** The table's thead and tbody. */
		children: Snippet;
	}
	let { label, children }: Props = $props();
</script>

<!-- A table wider than the screen scrolls inside this box, so the keyboard has to be able to reach it. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div role="region" aria-label={label} tabindex="0">
	<table>
		<caption class="visually-hidden">{label}</caption>
		{@render children()}
	</table>
</div>

<style>
	div {
		overflow-x: auto;
		margin-bottom: 12px;
	}
	div:focus-visible {
		outline: 3px solid var(--sun);
	}
</style>
