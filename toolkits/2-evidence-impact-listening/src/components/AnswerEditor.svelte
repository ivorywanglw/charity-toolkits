<script lang="ts">
	import { tick } from 'svelte';
	import { app } from '../lib/app.svelte';
	import { answerFor, answerKey, type ShownAnswer } from '../lib/report';
	import { TOPICS, type Question, type Template } from '../lib/templates';
	import AnswerText from './AnswerText.svelte';

	interface Props {
		template: Template;
		question: Question;
		shown: ShownAnswer;
	}
	let { template, question, shown }: Props = $props();

	const key = $derived(answerKey(template, question));
	const answer = $derived(answerFor(app.project, template, question));
	const own = $derived(app.project.overrides[key] !== undefined);
	const shared = $derived(app.sharedWith(template, question));
	const inline = $derived(app.project.figures.filter((f) => f.kind !== 'breakdown'));
	const attachable = $derived(app.project.figures.filter((f) => !answer.figures.includes(f.id)));
	const isCustom = $derived(template.basis === null);

	let box = $state<HTMLTextAreaElement>();

	async function insert(label: string) {
		const at = box?.selectionStart ?? answer.text.length;
		const end = box?.selectionEnd ?? at;
		const token = `{${label}}`;
		app.edit(template, question, {
			text: answer.text.slice(0, at) + token + answer.text.slice(end)
		});
		await tick();
		box?.focus();
		box?.setSelectionRange(at + token.length, at + token.length);
	}

	const pick =
		(use: (value: string) => void) => (event: Event & { currentTarget: HTMLSelectElement }) => {
			const { value } = event.currentTarget;
			event.currentTarget.value = '';
			if (value) use(value);
		};
</script>

<section class="question" aria-labelledby={`${key}-prompt`}>
	<div class="write">
		<h3 id={`${key}-prompt`}>{question.prompt}</h3>
		{#if question.hint}<p class="muted">{question.hint}</p>{/if}
		{#if isCustom}
			<label class="reuse">
				Use the same answer as
				<select
					value={question.topic in TOPICS ? question.topic : ''}
					onchange={(event) => {
						question.topic = event.currentTarget.value || key;
					}}
				>
					<option value="">Nothing. This answer is for this form only</option>
					{#each Object.entries(TOPICS) as [id, name] (id)}<option value={id}>{name}</option>{/each}
				</select>
			</label>
		{/if}
		{#if own}
			<p class="shared">
				Only for this report.
				<button class="link-button" onclick={() => delete app.project.overrides[key]}>
					Go back to the shared answer
				</button>
			</p>
		{:else if shared.length > 0}
			<p class="shared">
				Also used in {shared.map((t) => t.name).join(' and ')}.
				<button
					class="link-button"
					onclick={() => (app.project.overrides[key] = $state.snapshot(answer))}
				>
					Write a different answer here
				</button>
			</p>
		{/if}
		<textarea
			bind:this={box}
			value={answer.text}
			oninput={(event) => app.edit(template, question, { text: event.currentTarget.value })}
			aria-labelledby={`${key}-prompt`}></textarea>
		<div class="row tools">
			<select
				aria-label="Put a figure in the text"
				onchange={pick(insert)}
				disabled={inline.length === 0}
			>
				<option value="">Put a figure in the text</option>
				{#each inline as figure (figure.id)}<option value={figure.label}>
						{figure.label}
					</option>{/each}
			</select>
			<select
				aria-label="Show a figure below the text"
				onchange={pick((id) => app.edit(template, question, { figures: [...answer.figures, id] }))}
				disabled={attachable.length === 0}
			>
				<option value="">Show a figure below the text</option>
				{#each attachable as figure (figure.id)}<option value={figure.id}>
						{figure.label}
					</option>{/each}
			</select>
		</div>
		{#if answer.figures.length > 0}
			<ul class="row attached">
				{#each answer.figures as id (id)}
					<li>
						{app.figure(id)?.label}
						<button
							class="link-button"
							aria-label={`Remove ${app.figure(id)?.label} from this answer`}
							onclick={() =>
								app.edit(template, question, { figures: answer.figures.filter((f) => f !== id) })}
						>
							Remove
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
	<div class="preview">
		<p class="muted count">
			What the funder sees
			{#if shown.plain}<span>{shown.plain.length.toLocaleString('en-GB')} characters</span>{/if}
		</p>
		{#if shown.plain}<AnswerText answer={shown} />{:else}<p class="muted">Nothing yet.</p>{/if}
	</div>
</section>

<style>
	.question {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 1rem 2.5rem;
		padding-block: 1.75rem;
		border-top: 1px solid var(--line);
	}

	.shared,
	.reuse {
		margin-top: 0.4rem;
	}

	.shared {
		font-size: 0.95rem;
	}

	.reuse {
		display: block;
		font-weight: 400;
	}

	.tools {
		margin-top: 0.5rem;
	}

	.tools select {
		flex: 1 1 12rem;
		margin: 0;
	}

	.attached {
		margin-top: 0.6rem;
	}

	.preview {
		padding-left: 1.25rem;
		border-left: 1px solid var(--line);
	}

	.count {
		display: flex;
		justify-content: space-between;
		margin-bottom: 0.4rem;
		font-size: 0.95rem;
	}

	@media (max-width: 900px) {
		.question {
			grid-template-columns: minmax(0, 1fr);
		}

		.preview {
			padding: 0.75rem 0 0;
			border-top: 1px dashed var(--line);
			border-left: 0;
		}
	}
</style>
