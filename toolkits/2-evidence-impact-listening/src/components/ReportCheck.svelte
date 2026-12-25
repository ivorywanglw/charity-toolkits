<script lang="ts">
	import { version } from '../../package.json';
	import { app, download, fileName } from '../lib/app.svelte';
	import { printable } from '../lib/document';
	import { buildExchange } from '../lib/exchange';
	import { personalDetailIn } from '../lib/identifiers';
	import { sha256, type Project } from '../lib/project';
	import { ROUNDED, withheldNote, type Report } from '../lib/report';
	import AnswerText from './AnswerText.svelte';

	let { report }: { report: Report } = $props();

	const content = $derived(JSON.stringify(report));
	let digest = $state('');
	$effect(() => {
		const current = content;
		sha256(current).then((value) => {
			if (current === content) digest = value;
		});
	});

	const approval = $derived(app.project.approvals[report.templateId]);
	const approved = $derived(approval !== undefined && approval.digest === digest);
	const stops = $derived(report.problems.filter((p) => p.level === 'stop'));
	const checks = $derived([
		...new Set(report.problems.filter((p) => p.level === 'check').map((p) => p.text))
	]);
	const withheld = $derived(app.withheldIn(report));

	let ticked = $state<string[]>([]);
	let role = $state('');
	let readIt = $state(false);
	const inRole = $derived(personalDetailIn(role));
	const ready = $derived(
		stops.length === 0 &&
			checks.every((text) => ticked.includes(text)) &&
			role.trim() !== '' &&
			!inRole &&
			readIt
	);

	async function approve() {
		app.project.approvals[report.templateId] = {
			role: role.trim(),
			at: new Date().toISOString(),
			digest: await sha256(content)
		};
	}

	let working = $state('');
	let failed = $state('');
	let copied = $state('');
	let hasData = $state(false);
	const name = $derived(fileName(report.project || report.organisation, report.title));

	async function make(kind: 'Word' | 'PDF') {
		if (!approval) return;
		working = kind;
		failed = '';
		try {
			const document = printable(report, approval);
			if (kind === 'Word') {
				const { makeWord } = await import('../lib/word');
				download(`${name}.docx`, await makeWord(document));
				app.markPublished(report);
			} else {
				const { cannotDraw, makePdf } = await import('../lib/pdf');
				const missing = cannotDraw(document);
				if (missing) {
					failed = `The PDF font has no letters for “${missing}”. Download the Word file instead.`;
					return;
				}
				download(`${name}.pdf`, await makePdf(document));
				app.markPublished(report);
			}
		} catch (error) {
			console.error(error);
			failed = `The ${kind} file could not be made. Try again, or use the other format.`;
		} finally {
			working = '';
		}
	}

	function exportData() {
		if (!approval) return;
		const work = $state.snapshot(app.project) as Project;
		const { file, exported } = buildExchange(work, report, app.withheld, version);
		download(`${name}.exchange.json`, JSON.stringify(file, null, '\t'));
		app.project.exported = exported;
		app.markPublished(report);
		hasData = true;
	}

	async function copy(key: string, text: string) {
		await navigator.clipboard.writeText(text);
		app.markPublished(report);
		copied = key;
	}
</script>

<section class="card report" aria-labelledby={`${report.templateId}-title`}>
	<div class="page">
		<h3 id={`${report.templateId}-title`}>{report.title}</h3>
		<p class="muted">
			{[report.organisation, report.project, report.period].filter(Boolean).join(' · ')}
		</p>
		{#if report.answers.some((answer) => answer.isRounded)}<p>{ROUNDED}</p>{/if}
		{#each report.answers as answer (answer.key)}
			<div class="answer">
				<h4>{answer.prompt}</h4>
				{#if answer.plain}
					<AnswerText {answer} />
					{#if approved}
						<button class="link-button copy" onclick={() => copy(answer.key, answer.plain)}>
							{copied === answer.key ? 'Copied' : 'Copy this answer'}
						</button>
					{/if}
				{:else}
					<p class="muted">No answer given.</p>
				{/if}
			</div>
		{/each}
		{#if report.anyWithheld}<p class="withheld-note">{withheldNote(report)}</p>{/if}
	</div>

	<div class="side stack">
		{#if withheld.length > 0}
			<div>
				<h4>Withheld to protect people</h4>
				<p class="muted">Only you see the numbers in this list.</p>
				<ul class="withheld">
					{#each withheld as item, i (i)}
						<li>
							<strong>{item.label}</strong>
							<strong class="number">{item.value?.toLocaleString('en-GB') ?? ''}</strong>
							<span>
								{item.reason.why === 'small'
									? `Gives away a count below ${report.minimum}.`
									: `A reader could use it to work out: ${item.reason.reveals}.`}
							</span>
						</li>
					{/each}
				</ul>
			</div>
		{/if}

		{#if stops.length > 0}
			<div class="notice bad">
				<h4>Fix before you download</h4>
				<ul>
					{#each stops as problem, i (i)}<li>{problem.text}</li>{/each}
				</ul>
			</div>
		{/if}

		{#if approved && approval}
			<div class="stack">
				<p class="done">Checked by {approval.role}</p>
				<button class="button primary" onclick={() => make('Word')} disabled={working !== ''}>
					{working === 'Word' ? 'Making the Word file' : 'Download Word'}
				</button>
				<button class="button" onclick={() => make('PDF')} disabled={working !== ''}>
					{working === 'PDF' ? 'Making the PDF' : 'Download PDF'}
				</button>
				<p class="muted">
					The first PDF loads an 11 MB file, so it can take a minute on a slow connection.
				</p>
				<button class="link-button" onclick={exportData}>Download the figures as data</button>
				<p class="muted">
					For other tools that read the pilos.exchange format. It leaves out everything this report
					withholds.
				</p>
				{#if hasData && app.hasWork()}
					<p class="notice" role="status">
						Now press “Save work” at the top. Your next data file can replace these figures only if
						you open that saved work first.
					</p>
				{/if}
				{#if failed}<p class="notice bad" role="alert">{failed}</p>{/if}
			</div>
		{:else}
			<form
				class="stack"
				onsubmit={(event) => {
					event.preventDefault();
					if (ready) approve();
				}}
			>
				{#if approval}
					<p class="notice">This report has changed since {approval.role} checked it.</p>
				{/if}
				{#if checks.length > 0}
					<fieldset>
						<legend class="label">Tick each one when you have looked at it</legend>
						{#each checks as text (text)}
							<label class="choice">
								<input type="checkbox" bind:group={ticked} value={text} />{text}
							</label>
						{/each}
					</fieldset>
				{/if}
				<label class="choice">
					<input type="checkbox" bind:checked={readIt} />
					I have read this report, and nothing in it could identify a person who did not agree to it.
				</label>
				<label>
					Your role
					<input
						bind:value={role}
						placeholder="Programme manager"
						autocomplete="organization-title"
					/>
				</label>
				<p class="muted">Your role is printed on the report. Do not put your name.</p>
				{#if inRole}<p class="problem">
						This looks like {inRole}. Enter a role, such as Treasurer.
					</p>{/if}
				<button class="button primary" disabled={!ready}>Mark as checked</button>
			</form>
		{/if}
	</div>
</section>

<style>
	.report {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 21rem;
		gap: 2.5rem;
		align-items: start;
	}

	.report + :global(.report) {
		margin-top: 1.5rem;
	}

	h3 {
		font-size: 1.4rem;
	}

	h4 {
		margin: 0;
		font-size: 1.05rem;
		line-height: 1.35;
	}

	.page {
		max-width: 44rem;
	}

	.answer {
		margin-top: 1.5rem;
	}

	.answer h4 {
		margin-bottom: 0.35rem;
	}

	.copy {
		margin-top: 0.4rem;
	}

	.withheld-note {
		margin-top: 1.75rem;
		padding: 0.75rem 1rem;
		border: 1px solid var(--line);
	}

	.side {
		position: sticky;
		top: 1rem;
		gap: 1.5rem;
	}

	.withheld li {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0 1rem;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--line);
	}

	.withheld span {
		grid-column: 1 / -1;
	}

	.done {
		color: var(--good);
		font-weight: 700;
	}

	.problem {
		color: var(--bad);
	}

	@media (max-width: 900px) {
		.report {
			grid-template-columns: minmax(0, 1fr);
		}

		.side {
			position: static;
		}
	}
</style>
