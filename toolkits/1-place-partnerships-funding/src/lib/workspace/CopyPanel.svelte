<script lang="ts">
	/** Saves everything this browser holds for the toolkit as a file, and puts it back. */
	import { downloadFile } from '#lib/client/download.js';
	import { day } from '#lib/format.js';
	import { describeWork, readCopy, writeCopy, type Copy } from './copy.js';
	import { workspace } from './workspace.svelte.js';

	let found = $state.raw<Copy | null>(null);
	let message = $state('');
	let problem = $state('');

	function save() {
		const now = new Date();
		const name = `funding-toolkit-copy-${now.toISOString().slice(0, 10)}.json`;
		downloadFile(name, 'application/json', writeCopy(workspace.work, now));
		problem = '';
		message = `Your browser has downloaded ${name}.`;
	}

	async function open(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		found = null;
		message = problem = '';
		if (!file) return;
		try {
			found = readCopy(await file.text());
		} catch (error) {
			problem = `${(error as Error).message} Nothing has changed.`;
		}
		// Choosing the same file again must count as a new choice.
		input.value = '';
	}

	function restore() {
		if (!found) return;
		if (workspace.restore(found.work)) message = `The copy from ${day(found.savedOn)} is back.`;
		else problem = 'This browser has no room for the copy. Nothing has changed.';
		found = null;
	}
</script>

<section class="card" id="copy" aria-labelledby="copy-title">
	<h2 id="copy-title">Keep a copy</h2>
	<p>
		Some browsers delete saved work after about a week without a visit. Save a copy when you finish,
		and keep it where your charity keeps its private files.
	</p>
	<p>
		It holds your board, shortlist, project details, saved workspaces and settings. It also holds
		what the next file of confirmed facts needs to correct an earlier one.
	</p>
	<button type="button" class="accent" onclick={save}>Save a copy</button>
	<label class="field">
		Restore a copy
		<input type="file" accept=".json,application/json" onchange={open} />
	</label>
	<div aria-live="polite">
		{#if found}
			<p>
				The copy from {day(found.savedOn)} has {describeWork(found.work)}. It replaces everything
				here now, including your settings and project details: {describeWork(workspace.work)}.
			</p>
			<p>
				If you saved a file of confirmed facts after this copy, and did so on another computer or
				before this browser lost or replaced your work, later files will not follow on from it.
			</p>
			{#if found.edited}
				<p>
					Somebody changed this file, or an earlier version of the toolkit saved it. Check the
					answers on the board before you save the next file of confirmed facts, because it replaces
					the earlier ones.
				</p>
			{/if}
			<div class="actions">
				<button type="button" onclick={restore}>Replace with this copy</button>
				<button type="button" onclick={() => (found = null)}>Keep what is here</button>
			</div>
		{/if}
		{#if message}<p>{message}</p>{/if}
		{#if problem}<p class="error">{problem}</p>{/if}
	</div>
</section>

<style>
	section,
	section > div {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
	}
	section > div:empty {
		display: none;
	}
	h2 {
		font-size: 1.2rem;
	}
	p {
		margin: 0;
		font-size: var(--text-sm);
	}
	input {
		width: 100%;
	}
	section > button {
		justify-self: start;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
</style>
