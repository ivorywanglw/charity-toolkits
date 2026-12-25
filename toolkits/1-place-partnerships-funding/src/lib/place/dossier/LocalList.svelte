<script lang="ts">
	/** Charities and activity sessions in the clicked area, with what each list can and cannot say. */
	import { day, money, plural } from '#lib/format.js';
	import { reportLink, SERVICE_FEEDS } from '#lib/oruk/feeds.js';
	import { place } from '#lib/place/state.svelte.js';
	import type { SelectedArea } from '#lib/place/types.js';
	import ProvenanceNote from '#lib/place/ui/ProvenanceNote.svelte';
	import { getAreaLocal, searchFirst, type AreaLocal } from './local.js';

	let { area }: { area: SelectedArea } = $props();

	const openSessions = SERVICE_FEEDS.find((f) => f.id === 'open-sessions')!;
	const FIRST = 6;
	const MORE = 50;
	let local = $state.raw<AreaLocal | null>(null);
	let status = $state<'loading' | 'ready' | 'failed'>('loading');
	let charityCount = $state(FIRST);
	let serviceCount = $state(FIRST);

	$effect(() => {
		const chosen = area;
		let current = true;
		status = 'loading';
		charityCount = serviceCount = FIRST;
		getAreaLocal(chosen)
			.then((found) => {
				if (!current) return;
				local = found;
				status = 'ready';
			})
			.catch(() => {
				if (current) status = 'failed';
			});
		return () => {
			current = false;
		};
	});

	const found = $derived(new Set(place.context.peers.map((p) => p.number)));
	const charities = $derived(searchFirst(local?.charities ?? [], found));
	const count = (n: number) => n.toLocaleString('en-GB');
</script>

{#snippet more(shown: number, total: number, what: string, grow: () => void)}
	{#if total > shown}
		<button type="button" class="small" onclick={grow}>
			Show {Math.min(MORE, total - shown)} more {what}
		</button>
	{/if}
{/snippet}

{#if status === 'failed'}
	<p class="error">The charities and sessions here could not be loaded. Try again in a moment.</p>
{:else if status === 'loading'}
	<p class="muted">Looking for charities and sessions here…</p>
{:else if local}
	<section aria-labelledby="local-charities">
		<h3 id="local-charities">Charities linked to this area</h3>
		<p class="muted">
			{charities.length
				? `${plural(charities.length, 'charity', 'charities')} ${charities.length === 1 ? 'is' : 'are'} registered at an address here. That can be an office or a trustee’s home, so it does not show where ${charities.length === 1 ? 'it works' : 'they work'}.`
				: 'No charity is registered at an address here. Some may still work here.'}
			{#if local.workInBorough}
				{count(local.workInBorough.local)} charities name {local.borough.name} as a place they work, and
				{count(local.workInBorough.all - local.workInBorough.local)} more say they cover all of London
				or the whole country.
			{/if}
		</p>
		<ul>
			{#each charities.slice(0, charityCount) as charity (charity.number)}
				<li>
					<a href="/charity/ew/{charity.number}" target="_blank" rel="noreferrer">{charity.name}</a>
					<span class="muted">
						{charity.income === null
							? 'income not published'
							: `${money(charity.income)} a year`}{found.has(charity.number)
							? ' · in your search'
							: ''}
					</span>
				</li>
			{/each}
		</ul>
		{@render more(charityCount, charities.length, 'charities', () => (charityCount += MORE))}
	</section>
	<section aria-labelledby="local-services">
		<h3 id="local-services">Activity sessions listed here</h3>
		<p class="muted">
			{#if local.services.length}
				From Open Sessions, copied on {local.servicesReadOn
					? day(local.servicesReadOn)
					: 'a day we did not record'}. It lists sport and physical activity only, so other services
				are missing.
			{:else}
				Open Sessions lists none here. It covers sport and physical activity only, and we hold no
				other feed for {local.borough.name}, so this does not mean that there are no services.
			{/if}
		</p>
		<ul>
			{#each local.services.slice(0, serviceCount) as service (service.service_id)}
				<li>
					{#if service.url}
						<a href={service.url} target="_blank" rel="noreferrer">
							{service.name ?? 'Session without a name'}
						</a>
					{:else}{service.name ?? 'Session without a name'}{/if}
					<span class="muted">
						{[service.organisation_name, service.schedule_summary].filter(Boolean).join(' · ')}
					</span>
				</li>
			{/each}
		</ul>
		{#if local.services.length}
			<p class="muted">
				London Sport publishes these. If one is wrong, <a href={reportLink(openSessions)}>
					tell London Sport
				</a>.
			</p>
		{/if}
		{@render more(serviceCount, local.services.length, 'sessions', () => (serviceCount += MORE))}
	</section>
	<ProvenanceNote provenance={local.sources} />
{/if}

<style>
	section {
		display: grid;
		gap: 0.4rem;
		justify-items: start;
	}
	h3 {
		margin: 0.6rem 0 0;
		font-size: 1.05rem;
	}
	p {
		margin: 0;
	}
	ul {
		display: grid;
		gap: 0.45rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li .muted {
		display: block;
	}
</style>
