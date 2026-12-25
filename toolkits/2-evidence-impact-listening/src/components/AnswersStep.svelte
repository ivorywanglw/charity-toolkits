<script lang="ts">
	import { app } from '../lib/app.svelte';
	import { charityNumberOf, REGISTERS } from '../lib/charity-number';
	import { ROUND_TO } from '../lib/figures';
	import { TEMPLATES, templateFromLines } from '../lib/templates';
	import AnswerEditor from './AnswerEditor.svelte';

	let { onnext }: { onnext: () => void } = $props();

	let chosen = $state(app.project.reports[0] ?? '');
	let formName = $state('');
	let formLines = $state('');

	const current = $derived(app.templates.find((t) => t.id === chosen) ?? app.templates[0]);
	const report = $derived(current && app.reports.get(current.id));
	const draft = $derived(templateFromLines(formName, formLines));
	const number = $derived(charityNumberOf(app.project));

	function addForm() {
		app.project.custom.push(draft);
		app.project.reports.push(draft.id);
		chosen = draft.id;
		formName = formLines = '';
	}

	function removeForm(id: string) {
		app.project.custom = app.project.custom.filter((t) => t.id !== id);
		app.project.reports = app.project.reports.filter((r) => r !== id);
	}
</script>

<div class="top">
	<section class="card stack">
		<h2>Which reports do you owe?</h2>
		<p>Questions that ask the same thing share one answer, so you write it once.</p>
		<fieldset>
			<legend class="visually-hidden">Reports</legend>
			{#each TEMPLATES as template (template.id)}
				<label class="choice">
					<input type="checkbox" bind:group={app.project.reports} value={template.id} />
					<span>
						<strong>{template.name}</strong><br />
						{template.about}
						{#if template.basis}
							<a href={template.basis.url} target="_blank" rel="noreferrer">
								Read the funder’s page<span class="visually-hidden"> for {template.name}</span>
							</a>
						{/if}
					</span>
				</label>
			{/each}
			{#each app.project.custom as template (template.id)}
				<div class="custom">
					<label class="choice">
						<input type="checkbox" bind:group={app.project.reports} value={template.id} />
						<span><strong>{template.name}</strong><br />{template.questions.length} questions</span>
					</label>
					<button class="link-button" onclick={() => removeForm(template.id)}>
						Remove<span class="visually-hidden"> {template.name}</span>
					</button>
				</div>
			{/each}
		</fieldset>
		<p class="muted">
			These are our summaries, checked on 25 December 2026. The funders have not approved them. Your
			own grant agreement comes first.
		</p>
		<p class="muted">
			Small numbers are withheld across all these reports together, because two reports side by side
			can give one away. A report you have downloaded counts as sent, so later reports work around
			it.
		</p>
		<details>
			<summary>Add another funder’s form</summary>
			<div class="stack form">
				<label>Name of the form <input bind:value={formName} maxlength="100" /></label>
				<label>
					Its questions, one on each line
					<textarea bind:value={formLines}></textarea>
				</label>
				<button
					class="button primary"
					onclick={addForm}
					disabled={!draft.name || draft.questions.length === 0}
				>
					Add form{draft.questions.length > 0
						? ` with ${draft.questions.length} ${draft.questions.length === 1 ? 'question' : 'questions'}`
						: ''}
				</button>
			</div>
		</details>
	</section>

	<section class="card stack">
		<h2>About your work</h2>
		<label>
			Organisation <input bind:value={app.project.organisation} autocomplete="organization" />
		</label>
		<div class="field">
			<label for="charity-number">Charity number (optional)</label>
			<span class="hint" id="charity-number-hint">
				Only the data file gives it, so that other tools know whose figures these are. Use the
				number on the charity register, not a company number.
			</span>
			<input
				id="charity-number"
				bind:value={app.project.charityNumber}
				autocomplete="off"
				aria-invalid={number.problem ? 'true' : undefined}
				aria-describedby="charity-number-hint charity-number-problem"
			/>
			{#if number.asksRegister}
				<label for="register">Which register is it from?</label>
				<select id="register" bind:value={app.project.register}>
					<option value="">Choose a register</option>
					{#each REGISTERS as { id, name } (id)}<option value={id}>{name}</option>{/each}
				</select>
			{/if}
			<span class="error" id="charity-number-problem" aria-live="polite">{number.problem}</span>
		</div>
		<label>Project <input bind:value={app.project.name} autocomplete="off" /></label>
		<label>
			Reporting period
			<input
				bind:value={app.project.period}
				placeholder="April 2025 to March 2026"
				autocomplete="off"
			/>
		</label>
		<label>
			Withhold counts of people below
			<select bind:value={app.project.minimum}>
				{#each [5, 6, 7, 8, 10] as n (n)}<option value={n}>{n}</option>{/each}
			</select>
		</label>
		<p class="muted">
			Some funders and health bodies ask for a higher number. It cannot go below 5. Reports also
			round numbers of people to the nearest {ROUND_TO}, and say so.
		</p>
	</section>
</div>

{#if current && report}
	<section class="card answers">
		{#if app.templates.length > 1}
			<div class="row switch" role="group" aria-label="Report to work on">
				{#each app.templates as template (template.id)}
					<button
						class="button"
						aria-pressed={template.id === current.id}
						onclick={() => (chosen = template.id)}
					>
						{template.name}
					</button>
				{/each}
			</div>
		{/if}
		<h2>{current.name}</h2>
		{#each current.questions as question, i (`${current.id}/${question.id}`)}
			<AnswerEditor template={current} {question} shown={report.answers[i]!} />
		{/each}
	</section>
	<p class="next">
		<button class="button primary" onclick={onnext}>Next: check and download</button>
	</p>
{/if}

<style>
	.top {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: 1.5rem;
		align-items: start;
	}

	.custom {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
	}

	summary {
		color: var(--accent);
		cursor: pointer;
	}

	.form {
		padding-top: 1rem;
	}

	.answers,
	.next {
		margin-top: 1.5rem;
	}

	.answers {
		padding-bottom: 0.5rem;
	}

	.answers h2 {
		margin-bottom: 1.25rem;
	}

	.switch {
		margin-bottom: 1.5rem;
	}

	.switch button[aria-pressed='true'] {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-ink);
	}

	@media (max-width: 900px) {
		.top {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
