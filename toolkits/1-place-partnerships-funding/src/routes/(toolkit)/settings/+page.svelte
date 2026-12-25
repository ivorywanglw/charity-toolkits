<script lang="ts">
	import type { AppSettings } from '#lib/client/settings.js';
	import { INCOME_PRESETS, MAP_REGIONS, RADIUS_OPTIONS } from '#lib/data/peers.js';
	import { workspace } from '#lib/workspace/workspace.svelte.js';

	let { data } = $props();
	const settings = $derived(workspace.settings);
	let confirming = $state(false);
	let cleared = $state(false);

	function set<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
		workspace.saveSettings({ ...settings, [key]: value });
		cleared = false;
	}

	function clear() {
		workspace.clear();
		confirming = false;
		cleared = true;
	}
</script>

{#snippet text(key: 'orgName' | 'orgNumber' | 'orgPostcode', label: string, max: number)}
	<label class="field">
		{label}
		<input value={settings[key]} maxlength={max} oninput={(e) => set(key, e.currentTarget.value.trim())} />
	</label>
{/snippet}

{#snippet choice(key: keyof AppSettings, label: string, options: { value: string | number; label: string }[])}
	<label class="field">
		{label}
		<select
			value={String(settings[key])}
			onchange={(e) =>
				set(key, options.find((o) => String(o.value) === e.currentTarget.value)!.value as never)}
		>
			{#each options as option}<option value={String(option.value)}>{option.label}</option>{/each}
		</select>
	</label>
{/snippet}

{#snippet tick(key: 'excludeSchoolPta' | 'requireWebsite' | 'requireAccounts' | 'draftSummaries', label: string)}
	<label class="tick">
		<input type="checkbox" checked={settings[key]} onchange={(e) => set(key, e.currentTarget.checked)} />
		{label}
	</label>
{/snippet}

<svelte:head><title>Settings | Place, Partnerships &amp; Funding</title></svelte:head>

<h1>Settings</h1>
<p class="muted">Changes save as you make them, in this browser only.</p>

<div class="panels">
	<section class="card">
		<h2>Your charity</h2>
		<p class="muted">Fills in the search bar. Nobody’s name or contact details are needed.</p>
		{@render text('orgName', 'Name', 200)}
		{@render text('orgNumber', 'Charity number', 12)}
		{@render text('orgPostcode', 'Postcode', 10)}
	</section>

	<section class="card">
		<h2>Search</h2>
		{@render choice('defaultRadius', 'Distance', RADIUS_OPTIONS.map((r) => ({ value: r, label: `${r} miles` })))}
		{@render choice('defaultCountry', 'Register', [
			{ value: 'ew', label: 'England and Wales' },
			{ value: 'sc', label: 'Scotland' },
			{ value: 'ni', label: 'Northern Ireland' }
		])}
		{@render choice('defaultIncomePreset', 'Size of charity', INCOME_PRESETS.map((p) => ({ value: p.id, label: p.label })))}
		{@render choice('defaultRegisteredAfter', 'Registered in the last', [
			{ value: '', label: 'Any time' },
			...['1', '3', '5', '10', '20'].map((y) => ({ value: y, label: `${y} year${y === '1' ? '' : 's'}` }))
		])}
		{@render choice('peerResultLimit', 'Charities to show', [10, 15, 20, 28].map((n) => ({ value: n, label: String(n) })))}
		{@render tick('excludeSchoolPta', 'Leave out schools and parent-teacher associations')}
		{@render tick('requireWebsite', 'Only charities with a website')}
		{@render tick('requireAccounts', 'Only charities that have filed accounts')}
	</section>

	<section class="card">
		<h2>Map</h2>
		{@render choice('defaultMapRegion', 'Start at', MAP_REGIONS.map((r) => ({ value: r.id, label: r.label })))}
		{@render choice('mapBasemap', 'Background', [
			{ value: 'modern', label: 'Streets (Esri)' },
			{ value: 'osm', label: 'OpenStreetMap' }
		])}
		<h2>Draft summaries</h2>
		{@render tick('draftSummaries', 'Offer to draft a summary of a shortlist')}
		<p class="muted">
			{data.draftSummariesUseAi
				? 'This copy uses an AI model for the draft. It receives public register text only, and only when you press the button.'
				: 'This copy has no AI model, so the draft is written by fixed rules.'}
		</p>
	</section>

	<section class="card">
		<h2>What this browser holds</h2>
		<p>
			Your settings, shortlist, funding board, project details and saved workspaces. None of it is sent
			to us. Searches do go to the public registers that answer them. Clearing your browser’s site data
			deletes all of it.
		</p>
		{#if confirming}
			<p>This deletes your board and saved workspaces for good.</p>
			<div class="actions">
				<button type="button" onclick={clear}>Delete everything</button>
				<button type="button" class="ghost" onclick={() => (confirming = false)}>Keep it</button>
			</div>
		{:else}
			<button type="button" class="secondary" onclick={() => (confirming = true)}>Delete everything here</button>
		{/if}
		<p aria-live="polite">{cleared ? 'Everything has been deleted.' : ''}</p>
	</section>
</div>

<style>
	h1 {
		font-size: 2rem;
	}
	h2 {
		font-size: 1.2rem;
	}
	p {
		margin: 0;
		font-size: 0.875rem;
	}
	.panels {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(20rem, 100%), 1fr));
		gap: 1rem;
		margin-top: 1rem;
		align-items: start;
	}
	section {
		display: grid;
		gap: 0.75rem;
	}
	section > button {
		justify-self: start;
	}
	.tick {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.875rem;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
	}
</style>
