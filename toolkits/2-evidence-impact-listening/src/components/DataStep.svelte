<script lang="ts">
	import { app } from '../lib/app.svelte';
	import { FileProblem } from '../lib/csv';
	import { exampleProject } from '../lib/example';
	import { explainRates } from '../lib/figures';
	import type { FileFinding } from '../lib/identifiers';
	import { openCsv, type OpenedFile } from '../lib/project';
	import { checkFile } from '../data/check';
	import { range, heading } from '../lib/table';
	import SheetView from './SheetView.svelte';
	import art from 'toolkit-style/art/evidence.svg';
	import upload from 'toolkit-style/icons/upload.svg';

	let { onnext, onexample }: { onnext: () => void; onexample: () => void } = $props();

	let problems = $state<{ file: string; text: string; findings?: FileFinding[] }[]>([]);
	interface Waiting {
		opened: OpenedFile;
		/** The file it is a newer version of, if any. */
		replaces?: string;
	}
	/** Files with something to look at before they are used. */
	let waiting = $state.raw<Waiting[]>([]);
	let done = $state('');
	let over = $state(false);

	async function add(files: Iterable<File>, replaces?: string) {
		problems = [];
		done = '';
		for (const file of files) {
			try {
				const opened = await openCsv(file.name, new Uint8Array(await file.arrayBuffer()));
				if (opened.findings.some((finding) => finding.level === 'stop')) {
					problems.push({
						file: file.name,
						text: 'This file seems to hold details about individual people, so it was not added. Make a version with totals only, then add that.',
						findings: opened.findings
					});
					continue;
				}
				const older = replaces ?? app.project.sources.find((s) => s.name === file.name)?.id;
				if (opened.findings.length > 0 || older) {
					waiting = [...waiting, { opened, ...(older ? { replaces: older } : {}) }];
				} else {
					app.project.sources.push(opened.source);
				}
			} catch (error) {
				if (!(error instanceof FileProblem)) throw error;
				problems.push({ file: file.name, text: error.message });
			}
		}
	}

	const leave = (file: Waiting) => (waiting = waiting.filter((other) => other !== file));

	function accept(file: Waiting) {
		app.project.sources.push(file.opened.source);
		leave(file);
	}

	function replace(file: Waiting, sourceId: string) {
		const { lost, added } = app.planReplacement(sourceId, file.opened.source);
		app.replaceSource(sourceId, file.opened.source);
		leave(file);
		done = `Replaced ${file.opened.source.name}.`;
		if (lost.length > 0) done += ` Removed ${names(lost.map((f) => f.label))}.`;
		if (added.length > 0) done += ` New rows that no figure uses yet: ${names(added)}.`;
		for (const figure of app.figuresFrom(file.opened.source.id)) {
			if (figure.kind !== 'value') continue;
			const rates = explainRates(figure, file.opened.source);
			done += ` Check that the rate still fits: “${figure.label}” is ${rates}.`;
		}
	}

	const names = (all: string[]) => all.map((name) => `“${name}”`).join(', ');

	const list = (findings: FileFinding[]) =>
		findings
			.map(({ what, where, count }) =>
				count === 1 ? `${what} in ${where}` : `${what} in ${count} cells, first in ${where}`
			)
			.join('; ');

	async function tryExample() {
		const lose = 'The example replaces what is on the page. Save your work first if you need it.';
		const example = await exampleProject();
		if (app.hasWork() && !confirm(lose)) return;
		app.replace(example);
		onexample();
	}
</script>

<div class={['intro', { hero: app.project.sources.length === 0 }]}>
	<div>
		<h2 id="data">Add the totals you already keep</h2>
		<p class="lead">
			Use summary tables saved as CSV, such as people by age group or spending by budget line. Do
			not use lists where each row is a person.
		</p>
	</div>
	{#if app.project.sources.length === 0}
		<img class="hero-art" src={art} alt="" width="360" height="260" />
	{/if}
</div>

<p class="notice">
	<strong>Hiding small numbers has limits.</strong> This page hides and rounds small numbers of people,
	but a reader can sometimes still work one out. Step 4 lists the cases we know of. Read them before you
	send a report.
</p>

<label
	class={['drop', { over }]}
	ondragover={(event) => {
		event.preventDefault();
		over = true;
	}}
	ondragleave={() => (over = false)}
	ondrop={(event) => {
		event.preventDefault();
		over = false;
		add(event.dataTransfer?.files ?? []);
	}}
>
	<img class="icon-tile" src={upload} alt="" />
	<strong>Choose CSV files</strong>
	<span>or drop them here</span>
	<input
		class="visually-hidden"
		type="file"
		accept=".csv,text/csv,.tsv,.txt"
		multiple
		onchange={(event) => {
			const input = event.currentTarget;
			add([...(input.files ?? [])]);
			input.value = '';
		}}
	/>
</label>

{#if app.project.sources.length === 0}
	<p class="example">
		No file to hand?
		<button class="link-button" onclick={tryExample}>
			See an example report with invented data
		</button>
	</p>
{/if}

<div aria-live="polite" class="stack messages">
	{#each problems as problem, i (i)}
		<div class="notice bad">
			<p><strong>{problem.file}</strong>: {problem.text}</p>
			{#if problem.findings}<p>Found: {list(problem.findings)}.</p>{/if}
		</div>
	{/each}
	{#if done}<p>{done}</p>{/if}
	{#each waiting as file (file.opened.source.id)}
		{const opened = $derived(file.opened)}
		{const older = $derived(app.project.sources.find((s) => s.id === file.replaces))}
		{const lost = $derived(older ? app.planReplacement(older.id, opened.source).lost : [])}
		<div class="notice">
			{#if opened.findings.length > 0}
				<p>
					<strong>{opened.source.name}</strong> has {list(opened.findings)}. Add it only if that is
					not about a person. Names and postcodes of clubs or venues are fine. Those of people are
					not.
				</p>
			{/if}
			{#if older}
				<p>
					{#if older.name === opened.source.name}
						You already have a file called <strong>{older.name}</strong>. This one can replace it.
					{:else}
						<strong>{opened.source.name}</strong> can replace {older.name}.
					{/if} Your figures move to the same row and column names in the new file.
					{#if lost.length > 0}
						Under those names, it has no usable number for {lost.length === 1
							? 'this figure'
							: 'these figures'}, which would be removed:
						{names(lost.map((f) => f.label))}.
					{/if}
				</p>
			{/if}
			<p class="row">
				{#if older}
					<button class="button primary" onclick={() => replace(file, older.id)}>
						Replace the older file
					</button>
					<button class="button" onclick={() => accept(file)}>Keep both</button>
				{:else}
					<button class="button primary" onclick={() => accept(file)}>
						It is not about a person, so add the file
					</button>
				{/if}
				<button class="button" onclick={() => leave(file)}>Leave it out</button>
			</p>
		</div>
	{/each}
</div>

{#each app.project.sources as source (source.id)}
	{const found = $derived(checkFile(source))}
	{const notes = $derived(found.filter((problem) => problem.level === 'note'))}
	{const used = $derived(app.figuresFrom(source.id).length)}
	<section class="card stack file" aria-label={source.name}>
		<div class="row between">
			<h3>{source.name}</h3>
			<label class="replace">
				Replace with a newer version
				<input
					class="visually-hidden"
					type="file"
					accept=".csv,text/csv,.tsv,.txt"
					onchange={(event) => {
						const input = event.currentTarget;
						add([...(input.files ?? [])], source.id);
						input.value = '';
					}}
				/>
			</label>
			<button class="link-button" onclick={() => app.removeSource(source.id)}>
				Remove file{used ? ` and its ${used} ${used === 1 ? 'figure' : 'figures'}` : ''}
			</button>
		</div>
		<div class="row settings">
			<label>
				Headings are in row
				<select bind:value={source.headingRow}>
					{#each range(0, Math.min(20, source.rows.length)) as row (row)}
						<option value={row}>{row + 1}</option>
					{/each}
				</select>
			</label>
			<label>
				Row names are in column
				<select bind:value={source.labelCol}>
					{#each range(0, source.rows[source.headingRow]?.length ?? 1) as col (col)}
						<option value={col}>{heading(source, col)}</option>
					{/each}
				</select>
			</label>
		</div>
		{#each found.filter((problem) => problem.level !== 'note') as problem, i (i)}
			<p class={['notice', { bad: problem.level === 'stop' }]}>{problem.message}</p>
		{/each}
		{#if notes.length > 0}
			<details>
				<summary>
					{notes.length === 1 ? 'One more thing to know' : `${notes.length} more things to know`}
				</summary>
				<ul>
					{#each notes as problem, i (i)}<li>{problem.message}</li>{/each}
				</ul>
			</details>
		{/if}
		<SheetView {source} marked={[]} caption={`Contents of ${source.name}`} />
	</section>
{/each}

{#if app.project.sources.length > 0}
	<p class="next"><button class="button primary" onclick={onnext}>Next: choose figures</button></p>
{/if}

<style>
	.replace {
		color: var(--accent);
		font-weight: 400;
		text-decoration: underline;
		cursor: pointer;
	}

	.replace:focus-within {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}

	.intro {
		margin-bottom: 1.5rem;
	}

	.intro p {
		margin-top: 0.4rem;
	}

	.drop {
		display: grid;
		margin-top: 1rem;
		justify-items: center;
		padding: 2.25rem 1rem;
		border: 2px dashed var(--line-strong);
		border-radius: var(--radius-card);
		background: var(--surface);
		font-weight: 400;
		cursor: pointer;
	}

	.drop .icon-tile {
		margin-bottom: 0.6rem;
	}

	.drop strong {
		color: var(--accent);
		font-size: 1.15rem;
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}

	.drop:hover,
	.drop.over {
		border-color: var(--accent);
		background: var(--surface-2);
	}

	.drop:focus-within {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}

	.example,
	.messages:not(:empty),
	.file,
	.next {
		margin-top: 1.25rem;
	}

	.notice .row {
		margin-top: 0.6rem;
	}

	.between {
		justify-content: space-between;
	}

	.settings label {
		font-weight: 400;
		color: var(--ink-2);
	}

	.settings select {
		min-width: 9rem;
		color: var(--ink);
	}
</style>
