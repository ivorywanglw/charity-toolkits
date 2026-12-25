<script lang="ts">
	import { app, download, fileName, type Step } from './lib/app.svelte';
	import { FileProblem } from './lib/csv';
	import AnswersStep from './components/AnswersStep.svelte';
	import CheckStep from './components/CheckStep.svelte';
	import DataStep from './components/DataStep.svelte';
	import FiguresStep from './components/FiguresStep.svelte';
	import SourcePanel from './components/SourcePanel.svelte';
	import mark from 'toolkit-style/icons/highlight.svg';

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
			// Read it first, because someone can add a file in the meantime.
			const saved = await file.text();
			if (app.hasWork() && !confirmReplace()) return;
			app.open(saved);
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

<a class="skip-link" href="#main">Skip to the content</a>

<header>
	<div class="wrap top">
		<div>
			<h1 class="site-name"><img class="site-mark" src={mark} alt="" />Impact report helper</h1>
			<p>Your files stay on this computer. This page does not send them anywhere.</p>
		</div>
		<div class="row">
			<label class="button open">
				Open saved work
				<input
					class="visually-hidden"
					type="file"
					accept=".json,application/json"
					onchange={open}
				/>
			</label>
			<button class="button" onclick={save} disabled={app.project.sources.length === 0}>
				Save work
			</button>
			<toolkit-display></toolkit-display>
		</div>
	</div>
	<nav class="wrap" aria-label="Steps">
		<ol class="site-nav">
			{#each steps as step, i (step.id)}
				<li>
					<button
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
	{#if problem}<p class="notice bad" role="alert">{problem}</p>{/if}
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

	/* The Display menu opens under this row. */
	.top {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 2rem;
		align-items: center;
		justify-content: space-between;
		padding-block: 1rem 0.75rem;
	}

	.site-name {
		padding: 0;
		font-family: var(--font);
	}

	.open:focus-within {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}

	main {
		padding-block: 2rem 5rem;
	}

	main:focus {
		outline: none;
	}
</style>
