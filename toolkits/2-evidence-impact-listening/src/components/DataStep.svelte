<script lang="ts">
	import { app } from '../lib/app.svelte';
	import { FileProblem } from '../lib/csv';
	import { exampleProject } from '../lib/example';
	import type { FileFinding } from '../lib/identifiers';
	import { openCsv, type OpenedFile } from '../lib/project';
	import { checkFile } from '../data/check';
	import { range, heading } from '../lib/table';
	import SheetView from './SheetView.svelte';

	let { onnext, onexample }: { onnext: () => void; onexample: () => void } = $props();

	let problems = $state<{ file: string; text: string; findings?: FileFinding[] }[]>([]);
	/** Files with something to look at before they are used. */
	let waiting = $state.raw<OpenedFile[]>([]);
	let over = $state(false);

	async function add(files: Iterable<File>) {
		problems = [];
		for (const file of files) {
			try {
				const opened = await openCsv(file.name, new Uint8Array(await file.arrayBuffer()));
				if (opened.findings.some((finding) => finding.level === 'stop')) {
					problems.push({
						file: file.name,
						text: 'This file seems to hold details about individual people, so it was not added. Make a version with totals only, then add that.',
						findings: opened.findings
					});
				} else if (opened.findings.length > 0) {
					waiting = [...waiting, opened];
				} else {
					app.project.sources.push(opened.source);
				}
			} catch (error) {
				if (!(error instanceof FileProblem)) throw error;
				problems.push({ file: file.name, text: error.message });
			}
		}
	}

	function accept(opened: OpenedFile) {
		app.project.sources.push(opened.source);
		waiting = waiting.filter((file) => file !== opened);
	}

	const list = (findings: FileFinding[]) =>
		findings
			.map(({ what, where, count }) =>
				count === 1 ? `${what} in ${where}` : `${what} in ${count} cells, first in ${where}`
			)
			.join('; ');

	async function tryExample() {
		app.replace(await exampleProject());
		onexample();
	}
</script>

<div class="intro">
	<h2 id="data">Add the totals you already keep</h2>
	<p>
		Use summary tables saved as CSV, such as people by age group or spending by budget line. Do not
		use lists where each row is a person.
	</p>
</div>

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
	<strong>Choose CSV files</strong>
	<span>or drop them here</span>
	<input
		class="sr-only"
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
		<button class="link" onclick={tryExample}>See an example report with invented data</button>
	</p>
{/if}

<div aria-live="polite" class="stack messages">
	{#each problems as problem, i (i)}
		<div class="notice stop">
			<p><strong>{problem.file}</strong>: {problem.text}</p>
			{#if problem.findings}<p>Found: {list(problem.findings)}.</p>{/if}
		</div>
	{/each}
	{#each waiting as opened (opened.source.id)}
		<div class="notice">
			<p>
				<strong>{opened.source.name}</strong> has {list(opened.findings)}. A venue’s postcode is
				fine. Somebody’s home is not.
			</p>
			<p class="row">
				<button onclick={() => accept(opened)}>It is not about a person, so add the file</button>
				<button class="quiet" onclick={() => (waiting = waiting.filter((f) => f !== opened))}>
					Leave it out
				</button>
			</p>
		</div>
	{/each}
</div>

{#each app.project.sources as source (source.id)}
	{const found = $derived(checkFile(source))}
	{const notes = $derived(found.filter((problem) => problem.level === 'note'))}
	{const used = $derived(app.figuresFrom(source.id).length)}
	<section class="sheet stack file" aria-label={source.name}>
		<div class="row between">
			<h3>{source.name}</h3>
			<button class="link" onclick={() => app.removeSource(source.id)}>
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
		{#each found.filter((problem) => problem.level !== 'note') as problem (problem.message)}
			<p class={['notice', { stop: problem.level === 'stop' }]}>{problem.message}</p>
		{/each}
		{#if notes.length > 0}
			<details>
				<summary>
					{notes.length === 1 ? 'One more thing to know' : `${notes.length} more things to know`}
				</summary>
				<ul>
					{#each notes as problem (problem.message)}<li>{problem.message}</li>{/each}
				</ul>
			</details>
		{/if}
		<SheetView {source} marked={[]} caption={`Contents of ${source.name}`} />
	</section>
{/each}

{#if app.project.sources.length > 0}
	<p class="next"><button onclick={onnext}>Next: choose figures</button></p>
{/if}

<style>
	.intro {
		max-width: 42rem;
		margin-bottom: 1.5rem;
	}

	.intro p {
		margin-top: 0.4rem;
	}

	.drop {
		display: grid;
		justify-items: center;
		padding: 2.25rem 1rem;
		border: 2px dashed var(--line-strong);
		border-radius: var(--radius);
		background: var(--paper);
		font-weight: 400;
		cursor: pointer;
	}

	.drop strong {
		color: var(--link);
		font-size: 1.15rem;
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}

	.drop:hover,
	.drop.over {
		border-color: var(--link);
		background: #f6fafc;
	}

	.drop:focus-within {
		outline: 3px solid var(--link);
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
		color: var(--ink-soft);
	}

	.settings select {
		min-width: 9rem;
		color: var(--ink);
	}
</style>
