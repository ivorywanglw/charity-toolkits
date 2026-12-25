<script lang="ts">
	import { app } from '../lib/app.svelte';
	import { breakdownRows, type Figure } from '../lib/figures';
	import { WITHHELD, basisText, cellsOf, exactText, valueText } from '../lib/report';
	import { rowKey } from '../lib/withholding';
	import { range, type CellRef, type Source } from '../lib/table';
	import SheetView from './SheetView.svelte';

	let dialog = $state<HTMLDialogElement>();
	const figure = $derived(app.tracing ? app.figure(app.tracing) : undefined);

	$effect(() => {
		if (figure && dialog && !dialog.open) dialog.showModal();
	});

	/** The headings, the cells used and one row either side. */
	function extract(source: Source, cells: CellRef[]): number[] {
		const rows = new Set([source.headingRow]);
		for (const { row } of cells) for (const near of [row - 1, row, row + 1]) rows.add(near);
		return range(0, source.rows.length).filter((row) => rows.has(row));
	}

	function hiddenCount(shown: Figure): number {
		if (shown.kind !== 'breakdown') return app.withheld.has(shown.id) ? 1 : 0;
		return breakdownRows(shown, app.source(shown.sourceId)).filter((row) =>
			app.withheld.has(rowKey(shown, row.cells))
		).length;
	}
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="source-title"
	onclose={() => (app.tracing = null)}
	onclick={(event) => {
		if (event.target === dialog) dialog?.close();
	}}
>
	{#if figure}
		<div class="stack body">
			<div class="top">
				<h2 id="source-title">{figure.label}</h2>
				<button class="button" onclick={() => dialog?.close()}>Close</button>
			</div>
			{#if figure.kind !== 'breakdown'}
				{const printed = $derived(valueText(app.project, figure, app.withheld))}
				<p class="value number">
					<svelte:element this={figure.kind === 'value' ? 'span' : 'mark'}>
						{exactText(app.project, figure)}
					</svelte:element>
				</p>
				{#if printed !== exactText(app.project, figure)}<p>Reports show {printed}.</p>{/if}
			{/if}
			<p>{basisText(app.project, figure)}.</p>
			{#if hiddenCount(figure) > 0}
				<p class="notice">
					Reports show {WITHHELD}
					{figure.kind === 'breakdown' ? `for ${hiddenCount(figure)} of these rows` : 'here'}. The
					table below is your own copy.
				</p>
			{/if}
			{#each cellsOf(figure, app.project) as part, i (i)}
				{const source = $derived(app.source(part.sourceId))}
				<div>
					<p class="muted">{source.name}</p>
					<SheetView
						{source}
						marked={part.cells}
						rows={extract(source, part.cells)}
						caption={`Where “${figure.label}” comes from in ${source.name}`}
					/>
				</div>
			{/each}
		</div>
	{/if}
</dialog>

<style>
	dialog {
		width: min(46rem, calc(100vw - 2rem));
		max-height: calc(100dvh - 2rem);
		padding: 0;
		border: 0;
		border-radius: var(--radius);
		color: inherit;
	}

	dialog::backdrop {
		background: rgb(22 36 46 / 45%);
	}

	.body {
		padding: 1.5rem;
	}

	.top {
		display: flex;
		gap: 1rem;
		align-items: start;
		justify-content: space-between;
	}

	.value {
		font-size: 2.2rem;
		font-weight: 700;
		line-height: 1.1;
	}
</style>
