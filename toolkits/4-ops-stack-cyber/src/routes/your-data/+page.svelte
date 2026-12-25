<script lang="ts">
	import { today } from '#lib/dates.ts';
	import { download } from '#lib/download.ts';
	import { buildExchange } from '#lib/exchange.ts';
	import { plural } from '#lib/format.ts';
	import { LIMITS, parseState, StateError } from '#lib/state.ts';
	import { store } from '#lib/store.svelte.ts';

	let message = $state('');
	let error = $state('');
	let role = $state('');

	const counts = $derived(
		`${plural(store.data.suppliers.length, 'supplier')} and ${plural(store.data.tools.length, 'tool')}`,
	);
	const empty = $derived(!store.data.suppliers.length && !store.data.tools.length);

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
			if (empty || window.confirm(`Replace what is here now (${counts}) with this backup?`)) {
				store.replace(state);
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
		if (!window.confirm(`Delete ${counts} from this browser? You can’t undo this.`)) return;
		store.clear();
		message = 'Everything has been deleted from this browser.';
	}

	function exportRecords() {
		const { file, exported } = buildExchange($state.snapshot(store.data), role, new Date());
		download(
			`it-check-up-records-${today()}.json`,
			JSON.stringify(file, null, 2),
			'application/json',
		);
		store.data.exported = exported;
	}
</script>

<svelte:head><title>Your data · IT check-up</title></svelte:head>

<h1>Your data</h1>
<p class="lead">
	Everything you type is kept in this browser, on this device. We have no copy and can’t recover it.
</p>
<p>
	Clearing your browser’s history can delete it, and anyone who uses this browser can see it.
	Download a backup after each session, and keep it where your charity keeps its private files.
</p>

{#if store.ready}
	<div aria-live="polite">
		{#if message}<p><strong>{message}</strong></p>{/if}
		{#if error}<p class="error">{error}</p>{/if}
	</div>

	<h2>Back up</h2>
	<p>You have {counts} saved here.</p>
	<button class="btn" onclick={backUp} disabled={empty}>Download a backup</button>

	<h2>Restore a backup</h2>
	<label for="restore">Backup file</label>
	<span class="hint" id="restore-hint">This replaces what is here now.</span>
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
	<label for="role">Your role, if you have checked these records (optional)</label>
	<span class="hint" id="role-hint">
		For example, Treasurer. Don’t enter your name. Without a role, records are marked as unchecked.
	</span>
	<input
		id="role"
		class="role"
		bind:value={role}
		maxlength={LIMITS.name}
		aria-describedby="role-hint"
	/>
	<p class="export">
		<button class="btn quiet" onclick={exportRecords} disabled={empty}>Export records</button>
	</p>

	<h2>Delete everything</h2>
	<button class="btn danger" onclick={clear} disabled={empty}>
		Delete my data from this browser
	</button>
{/if}

<style>
	.role {
		max-width: 360px;
	}
	.export {
		margin-top: 14px;
	}
	button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
</style>
