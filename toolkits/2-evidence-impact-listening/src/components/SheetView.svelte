<script lang="ts">
	import { isTotalCol, readTables } from '../data/check';
	import {
		columnCount,
		columnLetter,
		heading,
		range,
		readAt,
		rowLabel,
		type CellRef,
		type Source
	} from '../lib/table';

	interface Props {
		source: Source;
		/** Cells shown with the highlighter. */
		marked: CellRef[];
		/** When set, people can choose cells. */
		onchoose?: (cells: CellRef[]) => void;
		/** Only these rows, for a short extract. */
		rows?: number[];
		caption: string;
	}
	let { source, marked, onchoose, rows, caption }: Props = $props();

	const columns = $derived(range(0, columnCount(source)));
	const shownRows = $derived(rows ?? range(0, source.rows.length));
	const marks = $derived(new Set(marked.map((c) => `${c.row}:${c.col}`)));
	const isNumber = (ref: CellRef) =>
		ref.row !== source.headingRow && readAt(source, ref).kind === 'number';

	let table = $state<HTMLTableElement>();
	let active = $state<CellRef>({ row: 0, col: 0 });
	let anchor: CellRef | null = null;
	let dragging = false;
	let byTouch = false;

	function choose(from: CellRef, to: CellRef) {
		const cells: CellRef[] = [];
		for (const row of range(Math.min(from.row, to.row), Math.max(from.row, to.row) + 1)) {
			for (const col of range(Math.min(from.col, to.col), Math.max(from.col, to.col) + 1)) {
				if (row !== source.headingRow) cells.push({ row, col });
			}
		}
		onchoose?.(cells);
	}

	function press(event: PointerEvent, ref: CellRef) {
		byTouch = event.pointerType === 'touch';
		if (!onchoose || event.button !== 0 || byTouch) return;
		active = ref;
		if (event.ctrlKey || event.metaKey) return toggle(ref);
		if (!event.shiftKey || !anchor) anchor = ref;
		dragging = true;
		choose(anchor, ref);
	}

	/** Adds one cell to the choice, or takes it out. */
	function toggle(ref: CellRef) {
		if (ref.row === source.headingRow) return;
		const others = marked.filter((c) => c.row !== ref.row || c.col !== ref.col);
		onchoose?.(others.length < marked.length ? others : [...marked, ref]);
	}

	const steps: Record<string, [number, number]> = {
		ArrowUp: [-1, 0],
		ArrowDown: [1, 0],
		ArrowLeft: [0, -1],
		ArrowRight: [0, 1]
	};

	function key(event: KeyboardEvent) {
		if (!onchoose || !(event.target as HTMLElement).matches('td')) return;
		const step = steps[event.key];
		if (step) {
			event.preventDefault();
			const last = { row: source.rows.length - 1, col: columns.length - 1 };
			active = {
				row: Math.min(last.row, Math.max(0, active.row + step[0])),
				col: Math.min(last.col, Math.max(0, active.col + step[1]))
			};
			table?.querySelector<HTMLElement>(`[data-cell="${active.row}:${active.col}"]`)?.focus();
			if (event.shiftKey) {
				anchor ??= active;
				choose(anchor, active);
			}
		} else if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			if (!event.shiftKey || !anchor) anchor = active;
			choose(anchor, active);
		}
	}

	/** The rows of data that a column belongs to, without headings, totals and blank lines. */
	const dataRows = (chosen: number) =>
		readTables(source).tables.flatMap(({ rows, totals, numbers }) =>
			rows.filter(
				(row) => !totals.has(row) && [...numbers, chosen].some((col) => filled({ row, col }))
			)
		);
	const filled = ({ row, col }: CellRef) => (source.rows[row]?.[col]?.value.trim() ?? '') !== '';

	/**
	 * A whole row or column leaves out totals, which would count everything twice. It keeps cells
	 * that cannot be read as numbers, such as “1 022”, so that the person is told about them.
	 */
	const chooseColumn = (col: number) => onchoose?.(dataRows(col).map((row) => ({ row, col })));
	const chooseRow = (row: number) =>
		onchoose?.(
			columns
				.map((col) => ({ row, col }))
				.filter((ref) => filled(ref) && !isTotalCol(source, ref.col))
		);
</script>

<svelte:window onpointerup={() => (dragging = false)} />

<!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrolling region has to be reachable) -->
<div class="scroll" role="region" aria-label={caption} tabindex={onchoose ? undefined : 0}>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions (the cells take focus) -->
	<table bind:this={table} role={onchoose ? 'grid' : undefined} onkeydown={key}>
		<caption class="visually-hidden">{caption}</caption>
		<thead>
			<tr>
				<th class="corner"><span class="visually-hidden">Row</span></th>
				{#each columns as col (col)}
					<th scope="col">
						{#if onchoose}
							<button
								onclick={() => chooseColumn(col)}
								aria-label={`Choose the numbers in column ${columnLetter(col)}, ${heading(source, col)}`}
							>
								{columnLetter(col)}
							</button>
						{:else}
							{columnLetter(col)}
						{/if}
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each shownRows as row, i (row)}
				<tr
					class={{
						headings: row === source.headingRow,
						gap: i > 0 && row !== shownRows[i - 1]! + 1
					}}
				>
					<th scope="row">
						{#if onchoose && row > source.headingRow}
							<button
								onclick={() => chooseRow(row)}
								aria-label={`Choose the numbers in row ${row + 1}, ${rowLabel(source, row)}`}
							>
								{row + 1}
							</button>
						{:else}
							{row + 1}
						{/if}
					</th>
					{#each columns as col (col)}
						{const ref = $derived({ row, col })}
						{const chosen = $derived(marks.has(`${row}:${col}`))}
						<td
							data-cell={`${row}:${col}`}
							class={{ number: isNumber(ref), chosen, choosable: onchoose }}
							tabindex={onchoose ? (active.row === row && active.col === col ? 0 : -1) : undefined}
							aria-selected={onchoose ? chosen : undefined}
							onpointerdown={(event) => press(event, ref)}
							onclick={() => {
								// Dragging scrolls on a touch screen, so each tap adds a cell instead.
								if (byTouch && onchoose) toggle(ref);
							}}
							onpointerenter={() => {
								if (dragging && anchor) choose(anchor, ref);
							}}
							onfocus={() => (active = ref)}
						>
							{source.rows[row]?.[col]?.value ?? ''}
							{#if chosen && !onchoose}<span class="visually-hidden">
									(used for this figure)
								</span>{/if}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.scroll {
		width: fit-content;
		max-width: 100%;
		overflow: auto;
		max-height: 70vh;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
	}

	table {
		border-collapse: separate;
		border-spacing: 0;
		font-size: 0.95rem;
	}

	th,
	td {
		border-right: 1px solid var(--line);
		border-bottom: 1px solid var(--line);
		/* The sheet scrolls in its own box, so its words stay whole. */
		overflow-wrap: break-word;
	}

	th {
		padding: 0.15rem 0.5rem;
		background: var(--ground);
		color: var(--ink-2);
		font-weight: 400;
		font-size: 0.85rem;
	}

	thead th {
		position: sticky;
		top: 0;
		z-index: 1;
	}

	th:has(button) {
		padding: 0;
	}

	th button {
		width: 100%;
		min-width: 2.2rem;
		min-height: 1.9rem;
		padding: 0.1rem 0.5rem;
		border: 0;
		border-radius: 0;
		background: none;
		color: inherit;
		font-weight: 400;
	}

	th button:hover:not(:disabled) {
		background: var(--surface);
		color: var(--ink);
	}

	th button:focus-visible,
	td:focus-visible {
		outline-offset: -3px;
	}

	td {
		min-width: 4rem;
		max-width: 26rem;
		padding: 0.35rem 0.65rem;
	}

	td.number {
		text-align: right;
	}

	td.choosable {
		user-select: none;
		cursor: cell;
	}

	td.choosable.number:hover {
		background: color-mix(in srgb, var(--source) 45%, transparent);
	}

	.headings td {
		font-weight: 600;
	}

	.gap :is(th, td) {
		border-top: 3px double var(--line-strong);
	}

	td.chosen {
		background: var(--source);
		box-shadow: inset 0 0 0 1px var(--source-strong);
	}
</style>
