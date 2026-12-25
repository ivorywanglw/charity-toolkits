<script lang="ts">
	import { app, download, fileName, type Step } from './lib/app.svelte';
	import { FileProblem } from './lib/csv';
	import AnswersStep from './components/AnswersStep.svelte';
	import CheckStep from './components/CheckStep.svelte';
	import DataStep from './components/DataStep.svelte';
	import FiguresStep from './components/FiguresStep.svelte';
	import SourcePanel from './components/SourcePanel.svelte';

	const steps: { id: Step; name: string }[] = [
		{ id: 'data', name: 'Add your data' },
		{ id: 'figures', name: 'Choose figures' },
		{ id: 'answers', name: 'Write answers' },
		{ id: 'check', name: 'Check and download' }
	];

	let heading = $state<HTMLElement>();
	let problem = $state('');

	function go(step: Step) {
		app.step = step;
		scrollTo({ top: 0 });
		heading?.focus({ preventScroll: true });
	}

	function save() {
		download(`${fileName(app.project.name || 'impact-report')}.impact.json`, app.save());
	}

	async function open(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		problem = '';
		try {
			if (app.hasWork() && !confirmReplace()) return;
			app.open(await file.text());
			go('answers');
		} catch (error) {
			if (!(error instanceof FileProblem)) throw error;
			problem = error.message;
		} finally {
			input.value = '';
		}
	}

	const confirmReplace = () =>
		confirm('Opening this file replaces what is on the page. Save your work first if you need it.');
</script>

<svelte:window
	onbeforeunload={(event) => {
		if (app.hasWork()) event.preventDefault();
	}}
/>

<a class="skip" href="#main">Skip to the content</a>

<header>
	<div class="wrap top">
		<div>
			<h1>Impact report helper</h1>
			<p>Your files stay on this computer. This page does not send them anywhere.</p>
		</div>
		<div class="row">
			<label class="open">
				Open saved work
				<input class="sr-only" type="file" accept=".json,application/json" onchange={open} />
			</label>
			<button class="quiet" onclick={save} disabled={app.project.sources.length === 0}>
				Save work
			</button>
		</div>
	</div>
	<nav class="wrap" aria-label="Steps">
		<ol>
			{#each steps as step, i (step.id)}
				<li>
					<button
						class="step"
						aria-current={app.step === step.id ? 'step' : undefined}
						onclick={() => go(step.id)}
					>
						<span aria-hidden="true">{i + 1}</span>
						{step.name}
					</button>
				</li>
			{/each}
		</ol>
	</nav>
</header>

<main id="main" class="wrap" tabindex="-1" bind:this={heading}>
	{#if problem}<p class="notice stop" role="alert">{problem}</p>{/if}
	{#if app.step === 'data'}
		<DataStep onnext={() => go('figures')} onexample={() => go('answers')} />
	{:else if app.step === 'figures'}
		<FiguresStep onback={() => go('data')} onnext={() => go('answers')} />
	{:else if app.step === 'answers'}
		<AnswersStep onnext={() => go('check')} />
	{:else}
		<CheckStep onedit={() => go('answers')} />
	{/if}
</main>

<SourcePanel />

<style>
	.wrap {
		width: min(100%, 84rem);
		margin-inline: auto;
		padding-inline: clamp(1rem, 3vw, 2rem);
	}

	.skip {
		position: absolute;
		z-index: 1;
		left: 1rem;
		top: -4rem;
		padding: 0.5rem 1rem;
		background: var(--paper);
	}

	.skip:focus {
		top: 0.5rem;
	}

	header {
		border-bottom: 1px solid var(--line);
		background: var(--paper);
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 2rem;
		align-items: center;
		justify-content: space-between;
		padding-block: 1rem 0.75rem;
	}

	h1 {
		font-size: 1.3rem;
	}

	.open {
		display: inline-flex;
		align-items: center;
		min-height: 2.6rem;
		padding: 0.4rem 1rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius);
		color: var(--brand);
		cursor: pointer;
	}

	.open:hover {
		background: var(--desk);
	}

	.open:focus-within {
		outline: 3px solid var(--link);
		outline-offset: 2px;
	}

	nav ol {
		display: flex;
		gap: 0.25rem 1.75rem;
		flex-wrap: wrap;
	}

	.step {
		gap: 0.5rem;
		padding: 0.4rem 0;
		border: 0;
		border-bottom: 4px solid transparent;
		border-radius: 0;
		background: none;
		color: var(--ink-soft);
	}

	.step:hover:not(:disabled) {
		background: none;
		color: var(--ink);
		border-color: var(--line);
	}

	.step[aria-current],
	.step[aria-current]:hover {
		color: var(--ink);
		border-color: var(--brand);
	}

	main {
		padding-block: 2rem 5rem;
	}

	main:focus {
		outline: none;
	}
</style>
