<script lang="ts">
	import { DATE_PROBLEM, isIsoDate, today } from '#lib/dates.ts';
	import type { Question } from '#lib/questions.ts';
	import {
		emptyAnswer,
		isStarted,
		LIMITS,
		type Answer,
		type Supplier,
		type Verdict,
	} from '#lib/state.ts';

	interface Props {
		question: Question;
		supplier: Supplier;
	}
	let { question, supplier }: Props = $props();

	const answer = $derived(supplier.answers[question.key] ?? emptyAnswer());
	const id = $derived(`q-${question.key}`);

	const verdicts: { value: Verdict; label: string }[] = [
		{ value: 'good', label: 'Looks good' },
		{ value: 'unsure', label: 'Not sure' },
		{ value: 'concern', label: 'Concern' },
	];

	const promiseHint = $derived(
		answer.verdict === 'good'
			? 'You marked this as good, so the trustee summary no longer chases it.'
			: answer.verdict === 'unsure'
				? 'That is a fair answer. Ask them to explain, or to show you.'
				: 'Agree what they will do about it, and by when.',
	);

	let dueProblem = $state(false);

	/** Typing 2027 passes through the years 0002, 0020 and 0202, so complain only on leaving. */
	function changeDue(input: HTMLInputElement, leaving: boolean) {
		const usable = !input.validity.badInput && (input.value === '' || isIsoDate(input.value));
		if (usable && input.value !== answer.promiseDue) change({ promiseDue: input.value });
		dueProblem = !usable && (leaving || dueProblem);
	}

	function change(part: Partial<Answer>) {
		const next = { ...answer, ...part, updated: today() };
		if (isStarted(next)) supplier.answers[question.key] = next;
		else delete supplier.answers[question.key];
	}
</script>

<section class="card" aria-labelledby={id}>
	<div class="row">
		<span class="tag">{question.topic}</span>
		{#if question.control}
			<span class="muted small">Cyber Essentials: {question.control.toLowerCase()}</span>
		{/if}
	</div>
	<h3 {id}>{question.text}</h3>
	<p class="muted">{question.why}</p>

	<div class="guide">
		<div>
			<h4 class="good">A good answer</h4>
			<p>{question.good}</p>
		</div>
		<div>
			<h4 class="concern">Red flags</h4>
			<p>{question.red}</p>
		</div>
	</div>

	<label for="{id}-reply">What did they say?</label>
	<span class="hint" id="{id}-reply-hint">Use their words. Leave out people’s names.</span>
	<textarea
		id="{id}-reply"
		rows="3"
		maxlength={LIMITS.text}
		aria-describedby="{id}-reply-hint"
		value={answer.reply}
		oninput={(event) => change({ reply: event.currentTarget.value })}></textarea>

	<fieldset>
		<legend>How does that sound?</legend>
		<div class="row">
			{#each verdicts as { value, label } (value)}
				<label class="choice {value}">
					<input
						type="radio"
						name="{id}-verdict"
						{value}
						checked={answer.verdict === value}
						onchange={() => change({ verdict: value })}
					/>
					{label}
				</label>
			{/each}
			{#if answer.verdict}
				<button class="link-button" type="button" onclick={() => change({ verdict: null })}>
					Clear<span class="visually-hidden"> the choice for: {question.text}</span>
				</button>
			{/if}
		</div>
	</fieldset>

	{#if answer.verdict === 'unsure' || answer.verdict === 'concern' || answer.promise || answer.promiseDue}
		<div class="promise">
			<p class="muted">
				{promiseHint}
			</p>
			<div class="promise-fields">
				<div>
					<label for="{id}-promise">What have they agreed to do?</label>
					<input
						id="{id}-promise"
						maxlength={LIMITS.text}
						value={answer.promise}
						oninput={(event) => change({ promise: event.currentTarget.value })}
					/>
				</div>
				<div>
					<label for="{id}-due">By when?</label>
					<input
						id="{id}-due"
						type="date"
						value={answer.promiseDue}
						onchange={(event) => changeDue(event.currentTarget, false)}
						onblur={(event) => changeDue(event.currentTarget, true)}
						aria-invalid={dueProblem}
						aria-describedby={dueProblem ? `${id}-due-error` : undefined}
					/>
					{#if dueProblem}
						<span class="error" id="{id}-due-error">{DATE_PROBLEM} This date is not saved.</span>
					{/if}
				</div>
			</div>
		</div>
	{/if}
</section>

<style>
	h3 {
		margin: 12px 0 6px;
		font-size: 1.2rem;
	}
	h4 {
		margin: 0 0 4px;
		font-size: 1rem;
	}
	h4.good {
		color: var(--good);
	}
	h4.concern {
		color: var(--concern);
	}
	.guide {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
		gap: 12px 28px;
		margin: 16px 0;
		padding: 14px 16px;
		border-radius: 6px;
		background: var(--bg);
	}
	.guide p {
		margin: 0;
	}
	fieldset {
		margin-top: 16px;
	}
	.choice {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		margin: 0;
		padding: 8px 14px;
		border: 1px solid var(--field);
		border-radius: 6px;
		cursor: pointer;
	}
	.choice input {
		width: 20px;
		height: 20px;
		margin: 0;
		accent-color: var(--brand);
	}
	.choice.good:has(:checked) {
		border-color: var(--good);
		background: var(--good-bg);
	}
	.choice.unsure:has(:checked) {
		border-color: var(--unsure);
		background: var(--unsure-bg);
	}
	.choice.concern:has(:checked) {
		border-color: var(--concern);
		background: var(--concern-bg);
	}
	.promise {
		margin-top: 16px;
	}
	.promise-fields {
		display: grid;
		grid-template-columns: 1fr minmax(160px, auto);
		gap: 12px;
	}
	@media (max-width: 560px) {
		.promise-fields {
			grid-template-columns: 1fr;
		}
	}
</style>
