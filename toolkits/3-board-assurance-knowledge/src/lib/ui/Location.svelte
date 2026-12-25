<script lang="ts">
	import { isWebAddress } from './text.js';

	const { location }: { location: string } = $props();

	/** Only web links become links. Anything else, such as javascript:, stays as text. */
	const isWebLink = $derived(isWebAddress(location));
</script>

{#if isWebLink}
	<a href={location} rel="noreferrer external">Open the document</a>
{:else if location}
	<span>Kept in: {location}</span>
{/if}
