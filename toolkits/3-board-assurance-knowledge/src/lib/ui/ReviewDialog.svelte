<script lang="ts">
	import { charity } from '#lib/charity/store.svelte.js';
	import type { Item, ReviewRecord } from '#lib/charity/types.js';
	import { addMonths, formatDate, isDate } from '#lib/reviews/dates.js';

	const uid = $props.id();
	let dialog: HTMLDialogElement;
	let item = $state<Item | null>(null);
	let on = $state('');
	let outcome = $state<ReviewRecord['outcome']>('no-change');

	const error = $derived(
		!isDate(on)
			? 'Enter the day of the review.'
			: on > charity.today
				? 'The review cannot be in the future.'
				: null
	);

	export function open(reviewed: Item) {
		item = reviewed;
		on = charity.today;
		outcome = 'no-change';
		dialog.showModal();
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		if (error || !item) return;
		charity.recordReview(item.id, { on, outcome });
		dialog.close();
	}
</script>

<dialog bind:this={dialog} aria-labelledby="{uid}-heading">
	{#if item}
		<form class="stack" onsubmit={save} novalidate>
			<h2 id="{uid}-heading">Record a review of “{item.title}”</h2>
			<div class="field">
				<label for="{uid}-on">Reviewed on</label>
				<input
					id="{uid}-on"
					type="date"
					max={charity.today}
					bind:value={on}
					aria-invalid={error !== null}
					aria-describedby="{uid}-next"
				/>
				<p id="{uid}-next" class={error ? 'error' : 'hint'}>
					{#if error}
						{error}
					{:else if item.reviewEveryMonths !== null}
						The next review will be due by {formatDate(addMonths(on, item.reviewEveryMonths))}.
					{/if}
				</p>
			</div>
			<fieldset>
				<legend>What happened?</legend>
				<label class="check">
					<input type="radio" name="{uid}-outcome" value="no-change" bind:group={outcome} />
					It is still right
				</label>
				<label class="check">
					<input type="radio" name="{uid}-outcome" value="updated" bind:group={outcome} />
					We changed it
				</label>
			</fieldset>
			<div class="actions">
				<button class="button primary" type="submit">Record the review</button>
				<button class="button" type="button" onclick={() => dialog.close()}>Cancel</button>
			</div>
		</form>
	{/if}
</dialog>

<style>
	dialog {
		width: min(30rem, calc(100vw - 1.5rem));
		padding: 1.5rem;
		border: 0;
		border-radius: 10px;
		color: inherit;
		box-shadow: 0 1.5rem 4rem rgb(22 32 46 / 0.35);
	}

	dialog::backdrop {
		background: rgb(22 32 46 / 0.55);
	}

	fieldset {
		display: grid;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		border: 0;
	}
</style>
