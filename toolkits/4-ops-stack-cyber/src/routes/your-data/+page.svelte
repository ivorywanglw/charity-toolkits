<script lang="ts">
	import { readCharityNumber, registers } from '#lib/charity-number.ts';
	import { today } from '#lib/dates.ts';
	import { download } from '#lib/download.ts';
	import { buildExchange, exportProblems, followOn, personalDetailsIn } from '#lib/exchange.ts';
	import { plural } from '#lib/format.ts';
	import { isEmpty, LIMITS, parseState, StateError } from '#lib/state.ts';
	import { store } from '#lib/store.svelte.ts';

	let message = $state('');
	let error = $state('');
	let role = $state('');

	const counts = $derived(
		`${plural(store.data.suppliers.length, 'supplier')} and ${plural(store.data.tools.length, 'tool')}`,
	);
	const nothing = $derived(isEmpty(store.data) && store.problem !== 'unreadable');
	// With an empty list there can still be earlier records to withdraw.
	const noRecords = $derived(
		!store.data.suppliers.length &&
			!store.data.tools.length &&
			!Object.keys(store.data.exported).length,
	);
	const replaceQuestion = $derived(
		store.problem === 'unreadable'
			? 'This browser has saved data that we could not read. Delete it and use this backup? To keep it, cancel and download it first.'
			: `Replace what is here now (${counts}) with this backup?`,
	);

	function backUp() {
		download(
			`it-check-up-${today()}.json`,
			JSON.stringify(store.data, null, 2),
			'application/json',
		);
	}

	async function restore(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		message = error = '';
		if (!file) return;
		try {
			const state = parseState(JSON.parse(await file.text()));
			if (nothing || window.confirm(replaceQuestion)) {
				store.replace(followOn(state, $state.snapshot(store.data)));
				message = `Restored. You now have ${counts}.`;
			}
		} catch (problem) {
			error =
				problem instanceof StateError
					? `${problem.message} Nothing has changed.`
					: 'We could not read that file. Nothing has changed.';
		}
		input.value = '';
	}

	function clear() {
		if (
			!window.confirm(`Delete everything saved in this browser (${counts})? You can’t undo this.`)
		)
			return;
		store.clear();
		message = 'Everything has been deleted from this browser.';
	}

	let charityInput = $state<HTMLInputElement>();
	let numberInput = $state<HTMLInputElement>();
	let registerInput = $state<HTMLSelectElement>();
	let roleInput = $state<HTMLInputElement>();
	let triedToExport = $state(false);
	const problems = $derived(triedToExport ? exportProblems(store.data, role) : {});
	const number = $derived(readCharityNumber(store.data.charityNumber, store.data.register));
	const details = $derived(personalDetailsIn(store.data));

	function exportRecords() {
		triedToExport = true;
		const wrong =
			(problems.charity && charityInput) ||
			(problems.number && numberInput) ||
			(problems.register && registerInput) ||
			(problems.role && roleInput);
		if (wrong) {
			wrong.focus();
			return;
		}
		triedToExport = false;
		const { file, exported } = buildExchange($state.snapshot(store.data), role, new Date());
		download(
			`it-check-up-records-${today()}.json`,
			JSON.stringify(file, null, 2),
			'application/json',
		);
		store.data.exported = exported;
		store.data.exportedAt = file.exported_at;
	}
</script>

<svelte:head><title>Your data · IT check-up</title></svelte:head>

<h1>Your data</h1>
<p class="lead">
	Everything you type is kept in this browser, on this device. We have no copy and can’t recover it.
</p>
<p>
	<strong>Some browsers delete saved work after about a week without a visit.</strong> Clearing your browser’s
	history can delete it too, and anyone who uses this browser can see it. Download a backup after each
	session, and keep it where your charity keeps its private files.
</p>

{#if store.ready}
	<div aria-live="polite">
		{#if message}<p><strong>{message}</strong></p>{/if}
		{#if error}<p class="error">{error}</p>{/if}
	</div>

	<h2>Back up</h2>
	<p>You have {counts} saved here.</p>
	<button class="button primary" onclick={backUp} disabled={isEmpty(store.data)}>
		Download a backup
	</button>

	<h2>Restore a backup</h2>
	<label for="restore">Backup file</label>
	<span class="hint" id="restore-hint">
		This replaces what is here now. If you have exported records in another browser since you made
		that backup, later exports won’t follow on from them.
	</span>
	<input
		id="restore"
		type="file"
		accept=".json,application/json"
		aria-describedby="restore-hint"
		onchange={restore}
	/>

	<h2>Export records for another system</h2>
	<p>
		This makes a file in the open <code>pilos.exchange/0.1</code> format, which the other charity toolkits
		also use. It holds your verdicts, what suppliers agreed to do and your software list. It quotes the
		replies you typed, so read them first and take out any names of people.
	</p>
	<p>
		If you delete or clear something after an export, the next file marks it as withdrawn and does
		not repeat what it said. Give that file to anyone who has the earlier one.
	</p>
	{#if details.length}
		<div class="notice warn">
			<p>
				<strong>Check: these may hold someone’s details, and the file would repeat them.</strong>
			</p>
			<ul>
				{#each details as detail, index (index)}<li>{detail}</li>{/each}
			</ul>
		</div>
	{/if}
	<p>
		<label for="charity">Your charity’s name</label>
		<input
			id="charity"
			class="short"
			bind:this={charityInput}
			bind:value={store.data.charity}
			maxlength={LIMITS.name}
			aria-invalid={problems.charity ? 'true' : undefined}
			aria-describedby="charity-error"
		/>
		<span class="error" id="charity-error">{problems.charity}</span>
	</p>
	<p>
		<label for="number">Your charity’s number (optional)</label>
		<span class="hint" id="number-hint">
			It shows anyone who holds files from several toolkits that they come from the same charity.
			Use the number on the charity register, not a company number.
		</span>
		<input
			id="number"
			class="short"
			bind:this={numberInput}
			bind:value={store.data.charityNumber}
			maxlength={LIMITS.name}
			autocomplete="off"
			aria-invalid={problems.number ? 'true' : undefined}
			aria-describedby="number-error number-hint"
		/>
		<span class="error" id="number-error">{problems.number}</span>
	</p>
	{#if number.askRegister}
		<p>
			<label for="register">Which register is it from?</label>
			<select
				id="register"
				class="short"
				bind:this={registerInput}
				bind:value={store.data.register}
				aria-invalid={problems.register ? 'true' : undefined}
				aria-describedby="register-error"
			>
				<option value="">Choose a register</option>
				{#each registers as { id, name } (id)}<option value={id}>{name}</option>{/each}
			</select>
			<span class="error" id="register-error">{problems.register}</span>
		</p>
	{/if}
	<label for="role">Your role, if you have checked these records (optional)</label>
	<span class="hint" id="role-hint">
		For example, Treasurer. Don’t enter your name. Without a role, records are marked as unchecked.
	</span>
	<input
		id="role"
		class="short"
		bind:this={roleInput}
		bind:value={role}
		maxlength={LIMITS.name}
		aria-invalid={problems.role ? 'true' : undefined}
		aria-describedby="role-error role-hint"
	/>
	<span class="error" id="role-error">{problems.role}</span>
	<p class="export">
		<button class="button" onclick={exportRecords} disabled={noRecords}> Export records </button>
	</p>

	<h2>Delete everything</h2>
	{#if Object.keys(store.data.exported).length}
		<p>
			This also deletes the note of what you exported, so a later file can’t mark those records as
			withdrawn. Tell anyone who has one of your files.
		</p>
	{/if}
	<button class="button danger" onclick={clear} disabled={nothing}>
		Delete my data from this browser
	</button>
{/if}

<style>
	.short {
		max-width: 360px;
	}
	.error {
		display: block;
	}
	.notice {
		margin: 0 0 16px;
	}
	.notice ul {
		margin: 0;
	}
	.export {
		margin-top: 14px;
	}
</style>
