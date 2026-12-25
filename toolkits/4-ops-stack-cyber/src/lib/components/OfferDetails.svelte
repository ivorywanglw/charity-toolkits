<script lang="ts">
	import { formatDate } from '#lib/dates.ts';
	import { listOf } from '#lib/format.ts';
	import type { CharityOffer } from '#lib/tech-library.ts';

	let { offer }: { offer: CharityOffer } = $props();

	const kinds: Record<string, string> = {
		cic: 'community interest companies',
		faith: 'faith groups',
		school: 'schools',
		health: 'health bodies',
		government: 'government bodies',
		political: 'political groups',
		'grant-maker': 'grant-makers',
		'member-body': 'membership bodies',
	};
	const ruledOut = $derived(listOf(offer.notFor.map((kind) => kinds[kind] ?? kind)));
</script>

{offer.summary}
{#if offer.status !== 'none-found'}
	{#if offer.uk === 'not-named'}The page does not say whether the UK is covered.{/if}
	{#if ruledOut}It rules out {ruledOut}.{/if}
{/if}
<a href={offer.url} rel="noreferrer">Seller’s page</a>
<span class="muted">(read {formatDate(offer.checked)})</span>
