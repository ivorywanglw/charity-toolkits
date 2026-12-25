<script lang="ts">
	import { app } from '../lib/app.svelte';
	import { answerCover, doTheyFit, isCovered, type CoverQuestion } from '../lib/covers';
	import { noNumber } from '../lib/figures';

	let { question }: { question: CoverQuestion } = $props();

	let ticked = $state<number[]>([]);
	let none = $state(false);

	const chosen = $derived(question.rows.filter((_, i) => ticked.includes(i)));
	const names = $derived(
		question.rows
			.filter((row) => question.answer && isCovered(question.answer, row))
			.map(({ label }) => label)
			.join(', ')
	);
	const isWrong = $derived(!none && chosen.length > 0 && !doTheyFit(app.project, question, chosen));

	function save() {
		app.project.covers = answerCover(app.project.covers, question, none ? [] : chosen);
	}

	function change() {
		app.project.covers = answerCover(app.project.covers, question, null);
	}
</script>

{#if question.answer}
	<p>
		{#if names}
			“{question.part.figure.label}” counts the people in these rows of “{question.whole.label}”:
			<strong>{names}</strong>.
		{:else}
			“{question.part.figure.label}” does not split up whole rows of “{question.whole.label}”.
		{/if}
		<button class="link-button" onclick={change}>
			Change<span class="visually-hidden">
				the answer about {question.part.figure.label} and {question.whole.label}
			</span>
		</button>
	</p>
{:else}
	<fieldset>
		<legend>
			Which rows of “{question.whole.label}” does “{question.part.figure.label}” count again, split
			up another way?
		</legend>
		{#each question.rows as row, i (i)}
			<label class="choice">
				<input type="checkbox" disabled={none} bind:group={ticked} value={i} />
				<span>
					{row.label}
					<span class="muted">
						{row.reading.kind === 'number'
							? row.reading.value.toLocaleString('en-GB')
							: noNumber(row)}
					</span>
				</span>
			</label>
		{/each}
		<label class="choice">
			<input type="checkbox" bind:checked={none} />
			<span>None of these. It counts other people, or only some of the people in a row.</span>
		</label>
		<p class="error" aria-live="polite">
			{#if isWrong}
				These rows do not add up to “{question.part.figure.label}”. Choose others, or say none of
				these.
			{/if}
		</p>
		<button class="button" disabled={isWrong || (!none && chosen.length === 0)} onclick={save}>
			Save answer
		</button>
	</fieldset>
{/if}
