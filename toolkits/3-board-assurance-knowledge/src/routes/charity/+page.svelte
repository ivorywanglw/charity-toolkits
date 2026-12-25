<script lang="ts">
	import { resolve } from '$app/paths';
	import { parseOrgId } from 'identifiers';
	import { personalDataIn } from 'record-helpers';
	import { version } from '../../../package.json';
	import { exampleCharity } from '#lib/charity/example.js';
	import { allChanged, buildExchange, canExport } from '#lib/charity/exchange.js';
	import { cleanItem } from '#lib/charity/clean.js';
	import { parseCharityJson, toJson } from '#lib/charity/parse.js';
	import { charity } from '#lib/charity/store.svelte.js';
	import {
		INCOME_LABELS,
		LIMITS,
		STRUCTURE_LABELS,
		type IncomeBand,
		type Structure
	} from '#lib/charity/types.js';
	import ConfirmDialog from '#lib/ui/ConfirmDialog.svelte';
	import { download } from '#lib/ui/download.js';

	const uid = $props.id();
	let confirm: ConfirmDialog;
	let fileInput: HTMLInputElement;
	let message = $state<{ text: string; bad: boolean; notes?: string[] } | null>(null);
	let confirmedBy = $state('');

	const profile = $derived(charity.data.profile);
	const numberError = $derived(
		profile.number && parseOrgId(`GB-CHC-${profile.number}`).status !== 'ok'
			? 'This is not a Charity Commission number. They have six or seven digits.'
			: null
	);
	const inPurposes = $derived(personalDataIn(profile.purposes));
	const roleProblem = $derived(personalDataIn(confirmedBy));
	/** Entries whose text looks like it holds personal details, so that nobody exports them by accident. */
	const suspects = $derived(
		charity.data.items.flatMap((item) => {
			const found = personalDataIn(`${item.title}\n${item.says}\n${item.ownerRole}`);
			return found ? [`${item.title} (${found})`] : [];
		})
	);

	function set<K extends keyof typeof profile>(key: K, value: (typeof profile)[K]) {
		charity.setProfile({ ...profile, [key]: value });
	}

	const saveCopy = () =>
		download(
			`board-toolkit-${charity.today}.json`,
			'application/json',
			toJson($state.snapshot(charity.data))
		);

	async function restore() {
		const file = fileInput.files?.[0];
		if (!file) return;
		const text = await file.text();
		const result = parseCharityJson(text);
		fileInput.value = '';
		if (!result.ok) {
			message = { text: `${result.error} Nothing was changed.`, bad: true };
			return;
		}
		const cleaned = result.data.items.map((item) => cleanItem(item, charity.today));
		const notes = [
			...result.notes,
			...cleaned.flatMap(({ item, notes }) => notes.map((note) => `“${item.title}”: ${note}`))
		];
		replaceAfterAsking('Replace what is here with the file?', 'Replace it', () => {
			const data = { ...result.data, items: cleaned.map(({ item }) => item) };
			// If we had to change the file, its records may differ from what was exported.
			const exportLog = toJson(data) === text ? data.exportLog : allChanged(data.exportLog);
			charity.replace({ ...data, exportLog });
			message = { text: 'The file has been restored.', bad: false, notes };
		});
	}

	function replaceAfterAsking(title: string, action: string, then: () => void) {
		if (charity.hasContent) ask(title, action, then);
		else then();
	}

	function ask(title: string, action: string, then: () => void) {
		confirm.ask(
			{
				title,
				text: 'Everything recorded in this browser will be lost, unless you have saved a copy.',
				action
			},
			then
		);
	}

	function exportRecords() {
		const { file, log } = buildExchange(charity.data, charity.data.exportLog, {
			now: new Date(),
			version,
			confirmedBy: confirmedBy.trim() || null
		});
		charity.setExportLog(log);
		download(
			`board-records-${charity.today}.json`,
			'application/json',
			JSON.stringify(file, null, 2)
		);
	}
</script>

<svelte:head><title>Your charity – Board toolkit</title></svelte:head>

<div class="stack page">
	<div class="stack">
		<h1>Your charity</h1>
		<p class="lead">
			Your entries stay in this browser. There is no account and we receive nothing. Some browsers
			delete saved work after about a week without a visit, so
			<a href="#your-copy">save a copy</a> before you leave.
		</p>
	</div>

	<!-- A change made before the page has started would be lost. -->
	<fieldset class="sections" disabled={!charity.ready}>
		<section class="card stack" aria-labelledby="{uid}-about">
			<h2 id="{uid}-about">About the charity</h2>
			<p class="hint">
				All optional. Structure, registration and income decide which rules apply to you.
			</p>
			<div class="grid">
				<div class="field">
					<label for="{uid}-name">Name</label>
					<input
						id="{uid}-name"
						value={profile.name}
						maxlength={LIMITS.name}
						autocomplete="organization"
						oninput={(event) => set('name', event.currentTarget.value)}
					/>
				</div>
				<div class="field">
					<label for="{uid}-structure">Structure</label>
					<select
						id="{uid}-structure"
						value={profile.structure ?? ''}
						onchange={(event) =>
							set('structure', (event.currentTarget.value || null) as Structure | null)}
					>
						<option value="">Not said</option>
						{#each Object.entries(STRUCTURE_LABELS) as [id, label] (id)}
							<option value={id}>{label}</option>
						{/each}
					</select>
				</div>
				<div class="field">
					<label for="{uid}-registered">Registered with the Charity Commission?</label>
					<select
						id="{uid}-registered"
						value={profile.registered === null ? '' : String(profile.registered)}
						onchange={(event) =>
							set(
								'registered',
								event.currentTarget.value === '' ? null : event.currentTarget.value === 'true'
							)}
					>
						<option value="">Not said</option>
						<option value="true">Yes</option>
						<option value="false">No</option>
					</select>
				</div>
				<div class="field">
					<label for="{uid}-number">Charity number</label>
					<input
						id="{uid}-number"
						inputmode="numeric"
						maxlength="8"
						value={profile.number}
						oninput={(event) => set('number', event.currentTarget.value.replace(/\D/g, ''))}
						aria-invalid={numberError !== null}
						aria-describedby={numberError ? `${uid}-number-error` : undefined}
					/>
					{#if numberError}<p class="error" id="{uid}-number-error">{numberError}</p>{/if}
				</div>
				<div class="field">
					<label for="{uid}-income">Income in the last financial year</label>
					<select
						id="{uid}-income"
						value={profile.incomeBand ?? ''}
						onchange={(event) =>
							set('incomeBand', (event.currentTarget.value || null) as IncomeBand | null)}
					>
						<option value="">Not said</option>
						{#each Object.entries(INCOME_LABELS) as [id, label] (id)}
							<option value={id}>{label}</option>
						{/each}
					</select>
				</div>
			</div>
			<div class="field">
				<label for="{uid}-purposes">Purposes, in one sentence</label>
				<textarea
					id="{uid}-purposes"
					rows="2"
					maxlength={LIMITS.purposes}
					value={profile.purposes}
					oninput={(event) => set('purposes', event.currentTarget.value)}
					aria-describedby="{uid}-purposes-hint"></textarea>
				<p class="hint" id="{uid}-purposes-hint">It appears at the top of the induction page.</p>
				{#if inPurposes}
					<p class="error">This looks like it holds {inPurposes}. Take it out before you print.</p>
				{/if}
			</div>
		</section>

		<section class="card stack" id="your-copy" aria-labelledby="{uid}-copy">
			<h2 id="{uid}-copy">Your copy</h2>
			<p>
				The saved file opens here again, on this computer or somebody else’s. Keep it where the
				charity keeps its other records. Clearing this browser’s data deletes your entries too.
			</p>
			<div class="actions">
				<button class="button primary" disabled={!charity.hasContent} onclick={saveCopy}>
					Save a copy
				</button>
				<label class="button file">
					Restore a copy
					<input
						class="visually-hidden"
						type="file"
						accept=".json,application/json"
						bind:this={fileInput}
						onchange={restore}
					/>
				</label>
				<button
					class="button"
					onclick={() =>
						replaceAfterAsking('Replace what is here with the example?', 'Replace it', () =>
							charity.replace(exampleCharity(charity.today))
						)}
				>
					Load an example charity
				</button>
				{#if charity.hasContent || charity.unreadable !== null}
					<button
						class="button danger"
						onclick={() =>
							ask('Delete everything recorded here?', 'Delete it', () => {
								charity.clear();
								message = { text: 'Your entries have been deleted from this browser.', bad: false };
							})}
					>
						Delete everything
					</button>
				{/if}
			</div>
			<div role="status">
				{#if message}
					<p class={message.bad ? 'error' : ''}>{message.text}</p>
					{#if message.notes?.length}
						<ul class="notice warn notes">
							{#each message.notes as note, index (index)}<li>{note}</li>{/each}
						</ul>
					{/if}
				{/if}
			</div>
			{#if charity.unreadable !== null}
				<div class="notice bad stack">
					<p>
						An earlier copy in this browser could not be read. We kept it, in case somebody can
						repair it.
					</p>
					<div class="actions">
						<button
							class="button"
							onclick={() =>
								download('board-toolkit-unreadable.txt', 'text/plain', charity.unreadable ?? '')}
						>
							Download the unreadable copy
						</button>
						<button class="button" onclick={() => charity.discardUnreadable()}>Discard it</button>
					</div>
				</div>
			{/if}
		</section>

		<section class="card stack" aria-labelledby="{uid}-share">
			<h2 id="{uid}-share">Use these records in another tool</h2>
			<p>
				This makes a file in <code>pilos.exchange</code>, the format that the toolkits in this set
				share. It holds each document’s title, type, summary, owner role and review dates. The file
				downloads to your computer and is sent nowhere. If you remove a document that you have
				already exported, the next file withdraws its records and repeats nothing from them. A
				review that you exported as done stays, with its date but not the document’s title.
			</p>
			{#if !canExport(charity.data)}
				<p class="notice">
					First give the charity’s name above and <a href={resolve('/reviews')}>
						add at least one document
					</a>.
				</p>
			{:else}
				{#if suspects.length > 0}
					<p class="notice warn">
						These entries may hold personal details: {suspects.join('; ')}. Take them out before you
						share the file.
					</p>
				{/if}
				<div class="field role">
					<label for="{uid}-by">Role of the person who has checked the records (optional)</label>
					<input
						id="{uid}-by"
						bind:value={confirmedBy}
						maxlength={LIMITS.ownerRole}
						autocomplete="off"
						placeholder="Secretary"
						aria-invalid={roleProblem !== null}
						aria-describedby="{uid}-by-hint"
					/>
					<p class={roleProblem ? 'error' : 'hint'} id="{uid}-by-hint">
						{#if roleProblem}
							This looks like {roleProblem}. Use a role.
						{:else}
							A role, not a name. If you leave it blank, the records are marked as unconfirmed.
						{/if}
					</p>
				</div>
				<div class="actions">
					<button
						class="button"
						disabled={roleProblem !== null || suspects.length > 0}
						onclick={exportRecords}
					>
						Download the records
					</button>
				</div>
			{/if}
		</section>
	</fieldset>
</div>

<ConfirmDialog bind:this={confirm} />

<style>
	.page {
		gap: 1.75rem;
		max-width: 52rem;
	}

	.sections {
		gap: 1.75rem;
		min-width: 0;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
		gap: 1rem 1.5rem;
	}

	.file:focus-within {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}

	.notes {
		margin-top: 0.6rem;
		padding-left: 2rem;
	}

	.role {
		max-width: 30rem;
	}
</style>
