<script lang="ts">
	/** The search every view shares: the issue, the place, the size, and saved workspaces. */
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { detectCurrentLocation } from '#lib/client/location.js';
	import { INCOME_PRESETS, PURPOSE_SUGGESTIONS, RADIUS_OPTIONS } from '#lib/data/peers.js';
	import { day as registerDay, money, plural } from '#lib/format.js';
	import type { Filters } from '../../routes/(toolkit)/+layout.server.ts';
	import { sharedSearch } from './address.js';
	import type { SavedWorkspace, ShortlistPeer } from './shortlist.js';
	import { workspace } from './workspace.svelte.js';

	let { filters, searched }: { filters: Filters; searched: boolean } = $props();

	const uid = $props.id();
	/** Parameters this form owns. Everything else in the address belongs to a view and is kept. */
	const OWN = [
		'q',
		'number',
		'postcode',
		'radius',
		'size',
		'country',
		'registered',
		'website',
		'accounts',
		'schools',
		'limit'
	];
	const settings = $derived(workspace.settings);
	const kept = $derived([...page.url.searchParams].filter(([key]) => !OWN.includes(key)));

	let form: HTMLFormElement | undefined = $state();
	let postcode = $derived(filters.postcode || (searched ? '' : settings.orgPostcode));
	let locating = $state(false);
	let locateError = $state('');
	let savedNote = $state('');
	/** The shortlist that opening a saved workspace took the place of. */
	let replaced = $state.raw<ShortlistPeer[] | null>(null);

	const country = $derived(searched ? filters.country : settings.defaultCountry);
	const size = $derived(searched ? filters.size : settings.defaultIncomePreset);
	const radius = $derived(searched ? filters.radius : settings.defaultRadius);
	const registered = $derived(
		searched ? String(filters.registeredAfter ?? '') : settings.defaultRegisteredAfter
	);
	const hasWebsite = $derived(searched ? filters.hasWebsite : settings.requireWebsite);
	const hasAccounts = $derived(searched ? filters.hasAccounts : settings.requireAccounts);
	const includeSchools = $derived(searched ? filters.includeSchools : !settings.excludeSchoolPta);
	const themes = $derived(workspace.result?.tagsUsed ?? []);
	const focus = $derived(workspace.result?.focus ?? null);
	const canSave = $derived(searched || workspace.shortlist.length > 0);

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const query = new URLSearchParams();
		for (const [key, value] of new FormData(form!))
			if (value !== '') query.append(key, String(value));
		await goto(`${page.url.pathname}?${query}`, { reset: false });
	}

	async function useLocation() {
		locating = true;
		locateError = '';
		try {
			postcode = (await detectCurrentLocation()).postcode;
		} catch (error) {
			locateError = (error as Error).message || 'Your location could not be found.';
		} finally {
			locating = false;
		}
	}

	function saveWorkspace() {
		const query = sharedSearch(page.url.search);
		const name =
			[filters.q || focus?.name, filters.postcode].filter(Boolean).join(', ') || 'Untitled search';
		workspace.saved = [
			{
				id: crypto.randomUUID(),
				name,
				savedAt: new Date().toISOString(),
				query: query.toString(),
				shortlist: workspace.shortlist
			},
			...workspace.saved
		];
		replaced = null;
		savedNote = workspace.storageFailed ? '' : `Saved “${name}” in this browser.`;
	}

	function restoreShortlist() {
		if (replaced) workspace.shortlist = replaced;
		replaced = null;
		savedNote = 'Your earlier shortlist is back.';
	}

	async function openWorkspace(saved: SavedWorkspace) {
		const same = (a: { id: string }[], b: { id: string }[]) =>
			a.length === b.length && a.every((p, i) => p.id === b[i].id);
		replaced =
			workspace.shortlist.length && !same(workspace.shortlist, saved.shortlist)
				? workspace.shortlist
				: null;
		workspace.shortlist = saved.shortlist;
		savedNote = `Opened “${saved.name}” with its shortlist.`;
		await goto(`${page.url.pathname}?${saved.query}`);
	}

	const day = (iso: string) =>
		new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<section class="context card" aria-label="Your search">
	<form method="GET" bind:this={form} onsubmit={submit}>
		{#each kept as [name, value]}<input type="hidden" {name} {value} />{/each}
		<input type="hidden" name="limit" value={settings.peerResultLimit} />
		<div class="main-fields">
			<label class="field issue">
				Issue or purpose
				<input
					name="q"
					value={filters.q}
					maxlength="200"
					list="{uid}-issues"
					placeholder="e.g. food poverty"
				/>
				<datalist id="{uid}-issues">
					{#each PURPOSE_SUGGESTIONS as issue}<option value={issue}></option>{/each}
				</datalist>
			</label>
			<label class="field">
				Your charity number
				<input
					name="number"
					value={filters.number || (searched ? '' : settings.orgNumber)}
					maxlength="24"
					placeholder="Optional"
				/>
			</label>
			<label class="field">
				Postcode
				<input name="postcode" bind:value={postcode} maxlength="10" placeholder="e.g. E2 7DG" />
			</label>
			<label class="field">
				Size of charity
				<select name="size" value={size}>
					{#each INCOME_PRESETS as preset}<option value={preset.id}>{preset.label}</option>{/each}
				</select>
			</label>
			<button class="accent" type="submit" disabled={workspace.searching}>
				{workspace.searching ? 'Searching…' : 'Search'}
			</button>
		</div>
		<details class="more filters">
			<summary>More filters</summary>
			<div class="more-fields">
				<label class="field">
					Within
					<select name="radius" value={radius}>
						{#each RADIUS_OPTIONS as miles}<option value={miles}>{miles} miles</option>{/each}
					</select>
				</label>
				<label class="field">
					Register
					<select name="country" value={country}>
						<option value="ew">England and Wales</option>
						<option value="sc">Scotland</option>
						<option value="ni">Northern Ireland</option>
					</select>
				</label>
				<label class="field">
					Registered in the last
					<select name="registered" value={registered}>
						<option value="">Any time</option>
						{#each ['1', '3', '5', '10', '20'] as years}
							<option value={years}>{years} year{years === '1' ? '' : 's'}</option>
						{/each}
					</select>
				</label>
				<label class="tick">
					<input type="checkbox" name="website" value="1" checked={hasWebsite} /> Has a website
				</label>
				<label class="tick">
					<input type="checkbox" name="accounts" value="1" checked={hasAccounts} /> Has filed accounts
				</label>
				<label class="tick">
					<input type="checkbox" name="schools" value="1" checked={includeSchools} /> Include schools
					and PTAs
				</label>
				<button type="button" class="secondary" onclick={useLocation} disabled={locating}>
					{locating ? 'Finding your postcode…' : 'Use my location'}
				</button>
			</div>
		</details>
	</form>

	<div class="status" class:quiet={!canSave && !workspace.saved.length}>
		<p class="muted" aria-live="polite">
			{#if locateError}<span class="error">{locateError}</span>
			{:else if savedNote}
				{savedNote}
				{#if replaced}
					It replaced the {plural(replaced.length, 'charity', 'charities')} you had shortlisted.
					<button type="button" class="linkish" onclick={restoreShortlist}>Bring them back</button>
				{/if}
			{:else if workspace.searching}Searching the charity register…
			{:else if focus}
				Searching as <a href={focus.href} target="_blank" rel="noreferrer">{focus.name}</a>
				({focus.status === 'removed'
					? 'removed from the register'
					: `registered, ${
							focus.income === null
								? 'income not published'
								: `${money(focus.income)}${focus.accountsTo ? ` in the year to ${registerDay(focus.accountsTo)}` : ' a year'}`
						}`}). From {focus.registerName}, {registerDay(focus.asOf)}.
				{#if themes.length}Themes: {themes.join(', ')}.{/if}
			{:else if themes.length}Themes we matched on: {themes.join(', ')}
			{/if}
		</p>
		<div class="saved">
			{#if canSave}
				<button type="button" class="linkish" onclick={saveWorkspace}>Save workspace</button>
			{/if}
			{#if workspace.saved.length}
				<details class="saved-list">
					<summary>Saved ({workspace.saved.length})</summary>
					<ul class="card">
						{#each workspace.saved as item (item.id)}
							<li>
								<button type="button" class="linkish" onclick={() => openWorkspace(item)}>
									{item.name}
								</button>
								<span class="muted">{day(item.savedAt)}, {item.shortlist.length} shortlisted</span>
								<button
									type="button"
									aria-label="Delete {item.name}"
									onclick={() =>
										(workspace.saved = workspace.saved.filter((w) => w.id !== item.id))}
								>
									Delete
								</button>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		</div>
	</div>
	{#if focus?.description}
		<details class="more">
			<summary>What the register says {focus.name} does</summary>
			<p class="says">{focus.description}</p>
		</details>
	{/if}
	{#if workspace.storageFailed}
		<p class="notice" role="alert">
			This browser refused to store your changes. They will be lost when you close the page.
			<a href="/settings#copy">Save a copy</a> before you do.
		</p>
	{/if}
</section>

<style>
	.context {
		display: grid;
		gap: 0.6rem;
	}
	.main-fields {
		display: grid;
		grid-template-columns: minmax(12rem, 2fr) repeat(3, minmax(8rem, 1fr)) auto;
		gap: 0.7rem;
		align-items: end;
	}
	.more summary {
		cursor: pointer;
		width: fit-content;
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--ink-2);
	}
	.filters {
		margin-top: 0.6rem;
	}
	.says {
		max-width: 90ch;
		margin: 0.4rem 0 0;
		font-size: var(--text-sm);
	}
	.more-fields {
		display: flex;
		flex-wrap: wrap;
		gap: 0.7rem 1rem;
		align-items: end;
		padding-top: 0.6rem;
	}
	.tick {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding-bottom: 0.5rem;
		font-size: var(--text-sm);
	}
	.status {
		display: flex;
		justify-content: space-between;
		align-items: start;
		gap: 1rem;
		border-top: 1px solid var(--line);
		padding-top: 0.55rem;
	}
	.status.quiet {
		border: 0;
		padding: 0;
	}
	.status p {
		margin: 0;
		min-height: 1.3rem;
	}
	.status.quiet p {
		min-height: 0;
	}
	.saved {
		display: flex;
		gap: 1rem;
		font-size: var(--text-sm);
		flex-shrink: 0;
	}
	.saved-list {
		position: relative;
	}
	.saved-list summary {
		cursor: pointer;
		font-weight: 600;
	}
	.saved-list ul {
		position: absolute;
		right: 0;
		z-index: 600;
		width: min(24rem, 85vw);
		margin: 0.4rem 0 0;
		list-style: none;
		box-shadow: var(--shadow-card);
		display: grid;
		gap: 0.5rem;
	}
	.saved-list li {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		justify-items: start;
	}
	.saved-list li .muted {
		grid-row: 2;
	}
	.saved-list li button:last-child {
		grid-area: 1 / 2 / 3 / 3;
	}
	@media (max-width: 860px) {
		.main-fields {
			grid-template-columns: 1fr 1fr;
		}
		.issue {
			grid-column: 1 / -1;
		}
	}
	@media (max-width: 520px) {
		.status {
			flex-direction: column;
		}
	}
</style>
