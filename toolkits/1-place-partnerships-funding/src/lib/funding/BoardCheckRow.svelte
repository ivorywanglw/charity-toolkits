<script lang="ts">
	/** One thing to confirm with the funder, and what someone at the charity found. */
	import { day } from '#lib/format.js';
	import { workspace } from '#lib/workspace/workspace.svelte.js';
	import {
		answerCheck,
		BOARD_CHECKS,
		needsRecheck,
		type Answer,
		type BoardCheckKey,
		type BoardItem
	} from './board.ts';

	let {
		item,
		check: key,
		notesAreOld
	}: { item: BoardItem; check: BoardCheckKey; notesAreOld: boolean } = $props();
	const check = $derived(item.checks[key]);
	const old = $derived(check.answer !== 'unknown' && needsRecheck(check, new Date()));

	let editing = $state(false);
	let answer = $state<Answer>('unknown');
	let quote = $state('');
	let url = $state('');

	function edit() {
		answer = check.answer;
		quote = check.quote;
		url = check.url || item.url;
		editing = true;
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		workspace.updateBoard(answerCheck(item, key, { answer, quote, url }, new Date()));
		editing = false;
	}
</script>

<li class={check.answer} class:old>
	<span class="mark" aria-hidden="true">
		{check.answer === 'yes' ? '✓' : check.answer === 'no' ? '✕' : '?'}
	</span>
	<div>
		<strong>{BOARD_CHECKS[key]}</strong>
		{#if !editing}
			{#if check.answer !== 'unknown' && check.checkedAt}
				<p>
					{check.answer === 'yes' ? 'Yes' : 'No'}, checked {day(check.checkedAt)}{old
						? '. Check again: funders change their terms'
						: ''}
				</p>
				{#if check.quote}<p class="muted">“{check.quote}”</p>{/if}
			{:else}
				<p class="muted">
					Verification still needed{item.hints[key]
						? `. Our ${notesAreOld ? 'old notes said' : 'notes say'}: ${item.hints[key]}`
						: ''}
				</p>
			{/if}
		{:else}
			<form onsubmit={save}>
				<fieldset>
					<legend class="sr-only">Answer</legend>
					<label><input type="radio" bind:group={answer} value="yes" /> Yes</label>
					<label><input type="radio" bind:group={answer} value="no" /> No</label>
					<label><input type="radio" bind:group={answer} value="unknown" /> Not checked</label>
				</fieldset>
				{#if answer !== 'unknown'}
					<label class="field">
						What the funder says, in their words
						<textarea rows="2" maxlength="2000" bind:value={quote}></textarea>
					</label>
					<label class="field">
						Where you read it
						<input type="url" maxlength="2000" pattern="https?://.+" bind:value={url} />
					</label>
				{/if}
				<div class="actions">
					<button type="submit" class="accent">Save</button>
					<button type="button" onclick={() => (editing = false)}>Cancel</button>
				</div>
			</form>
		{/if}
	</div>
	{#if !editing}
		<button type="button" class="linkish" onclick={edit}>
			{check.checkedAt ? 'Change' : 'Record answer'}<span class="sr-only">
				: {BOARD_CHECKS[key]}
			</span>
		</button>
	{/if}
</li>

<style>
	li {
		display: grid;
		grid-template-columns: 1.4rem 1fr auto;
		gap: 0.6rem;
		align-items: start;
		font-size: var(--text-sm);
	}
	p {
		margin: 0.1rem 0 0;
	}
	.mark {
		display: grid;
		place-items: center;
		width: 1.4rem;
		height: 1.4rem;
		border: 1px solid var(--line-strong);
		border-radius: 50%;
		font-size: var(--text-sm);
		font-weight: 700;
	}
	.yes .mark {
		background: var(--accent-soft);
		border-color: var(--accent-line);
		color: var(--ink);
	}
	.no .mark {
		color: var(--bad);
		border-color: currentColor;
	}
	.old .mark {
		background: var(--warn-soft);
		border-color: var(--warn);
		color: var(--warn);
	}
	form {
		display: grid;
		gap: 0.6rem;
		margin-top: 0.5rem;
	}
	fieldset {
		display: flex;
		gap: 1rem;
		border: 0;
		margin: 0;
		padding: 0;
	}
	fieldset label {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
	}
	.linkish {
		font-size: var(--text-sm);
	}
</style>
