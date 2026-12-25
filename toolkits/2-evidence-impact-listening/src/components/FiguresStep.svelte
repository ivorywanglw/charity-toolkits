<script lang="ts">
	import { app } from '../lib/app.svelte';
	import {
		MEASURES,
		breakdownRows,
		format,
		formatPounds,
		isProtected,
		noNumber,
		problemWith,
		rowCells,
		totalOf,
		valueOf,
		type BreakdownFigure,
		type Figure,
		type Measure,
		type TotalFigure
	} from '../lib/figures';
	import { groupRows, groupedBy, readGroups } from '../lib/grouping';
	import { basisText, exactText, valueText } from '../lib/report';
	import { checkAdding, isTotalRow, namesPeople } from '../data/check';
	import { heading, rangeName, readAt, rowLabel, type CellRef } from '../lib/table';
	import { MOST_NUMBERS, countNumbers } from '../lib/withholding';
	import FunderGroups from './FunderGroups.svelte';
	import SheetView from './SheetView.svelte';
	import VolunteerValue from './VolunteerValue.svelte';

	let { onback, onnext }: { onback: () => void; onnext: () => void } = $props();

	let sourceId = $state(app.project.sources[0]?.id ?? '');
	let cells = $state<CellRef[]>([]);
	let kind = $state<'total' | 'breakdown'>('total');
	let measure = $state<Measure | ''>('');
	let overlap = $state<'no' | 'yes' | ''>('');
	let label = $state('');
	let labelEdited = $state(false);
	let added = $state('');

	const source = $derived(app.project.sources.find((s) => s.id === sourceId));
	const numbers = $derived(
		source ? cells.filter((ref) => readAt(source, ref).kind === 'number') : []
	);
	const several = $derived(numbers.length > 0 && cells.length > 1);

	let forFunder = $state(false);
	let funderGroups = $state('');
	let placed = $state.raw<ReadonlyMap<number, string>>(new Map());
	/** What a funder’s groups could be made from, such as ages. */
	const groupable = $derived(
		source && several && kind === 'breakdown' ? groupedBy(cells, source) : null
	);
	const grouping = $derived.by(() => {
		const { wanted } = readGroups(funderGroups);
		if (!source || !groupable || !forFunder || wanted.length === 0) return null;
		return groupRows(cells, source, measure || 'other', wanted, placed);
	});
	const isGrouped = $derived(groupable === null || !forFunder || grouping !== null);

	const draft = $derived({
		kind: several ? kind : ('total' as const),
		measure: measure || 'other',
		cells,
		...(grouping ? { groups: grouping.groups } : {})
	});
	const tooMany = $derived.by(() => {
		const figure = { ...draft, id: '', label: '', sourceId } as Figure;
		const held = countNumbers(app.project.figures);
		if (held + countNumbers([figure]) <= MOST_NUMBERS) return null;
		const most = MOST_NUMBERS.toLocaleString('en-GB');
		return `Your figures can hold up to ${most} numbers of people, and they have ${held.toLocaleString('en-GB')} now. Choose fewer rows, or remove a figure you do not need.`;
	});
	const problem = $derived(
		source && cells.length > 0 ? (problemWith(draft, source) ?? tooMany) : null
	);
	/** Whether these cells can be added, such as people who might be in two of them. */
	const adding = $derived(
		source && several && kind === 'total' && measure && !problem
			? checkAdding(source, cells, measure)
			: null
	);
	/** Problems that repeat the question above the answer. */
	const IS_THE_QUESTION = ['people_counted_twice', 'maybe_different_things'];
	const canAdd = $derived(
		adding === null || adding.verdict === 'yes' || (adding.verdict === 'ask' && overlap === 'no')
	);
	const mixesTotal = $derived(
		source !== undefined &&
			kind === 'breakdown' &&
			several &&
			numbers.some((ref) => isTotalRow(source, ref.row)) &&
			numbers.some((ref) => !isTotalRow(source, ref.row))
	);
	const labelProblem = $derived(app.labelProblem(label));
	const ready = $derived(
		numbers.length > 0 &&
			!problem &&
			!labelProblem &&
			measure !== '' &&
			!mixesTotal &&
			canAdd &&
			isGrouped &&
			!grouping?.problem &&
			!grouping?.asked.some(({ answer }) => answer === null)
	);

	function choose(next: CellRef[]) {
		// Dragging across a table often catches the names beside the numbers.
		const before = new Set(cells.map(({ row, col }) => `${row}:${col}`));
		cells = next.filter((ref) => ref.col !== source?.labelCol);
		// The last answer may be wrong for other cells, and would leave small numbers unprotected.
		if (!cells.some(({ row, col }) => before.has(`${row}:${col}`))) measure = '';
		overlap = '';
		placed = new Map();
		added = '';
		if (!labelEdited) label = suggestLabel(cells);
	}

	function suggestLabel(chosen: CellRef[]): string {
		const first = chosen[0];
		if (!source || !first) return '';
		const column = heading(source, first.col);
		const base =
			chosen.length === 1 && !isTotalRow(source, first.row)
				? /^(number|value|count|amount|total)$/i.test(column)
					? rowLabel(source, first.row)
					: `${column}, ${rowLabel(source, first.row)}`
				: column;
		const clean = base.replace(/[{}]/g, '');
		let name = clean;
		for (let n = 2; app.project.figures.some((f) => f.label === name); n += 1)
			name = `${clean} ${n}`;
		return name;
	}

	function add() {
		if (!source || !ready || !measure) return;
		const figure: TotalFigure | BreakdownFigure = {
			id: crypto.randomUUID(),
			label: label.trim(),
			kind: draft.kind,
			measure,
			sourceId: source.id,
			cells: $state.snapshot(cells),
			...(grouping ? { groups: $state.snapshot(grouping.groups) } : {})
		};
		app.project.figures.push(figure);
		added = `Added “${figure.label}”.`;
		cells = [];
		label = '';
		labelEdited = false;
		overlap = '';
		measure = '';
	}

	// Two figures compared
	let compare = $state<'share' | 'difference'>('share');
	let partId = $state('');
	let wholeId = $state('');
	const totals = $derived(app.project.figures.filter((f) => f.kind === 'total'));
	const hours = $derived(totals.filter((f) => f.measure === 'hours'));
	const pairProblem = $derived.by(() => {
		const part = totals.find((f) => f.id === partId);
		const whole = totals.find((f) => f.id === wholeId);
		if (!part || !whole) return null;
		if (part.id === whole.id) return 'Choose two different figures.';
		if (part.measure !== whole.measure) return 'Both figures need to count the same kind of thing.';
		if (compare === 'share' && totalOf(whole, app.source(whole.sourceId)).value <= 0)
			return 'The second figure is zero.';
		return null;
	});

	function addPair() {
		const part = totals.find((f) => f.id === partId);
		const whole = totals.find((f) => f.id === wholeId);
		if (!part || !whole || pairProblem) return;
		const base =
			compare === 'share'
				? `${part.label} as % of ${whole.label}`
				: `${part.label} minus ${whole.label}`;
		let name = base;
		for (let n = 2; app.labelProblem(name); n += 1) name = `${base} ${n}`;
		app.project.figures.push({
			id: crypto.randomUUID(),
			label: name,
			kind: compare,
			partId,
			wholeId
		});
		partId = wholeId = '';
	}

	function summary(figure: Figure): string {
		if (figure.kind === 'breakdown') return `${rowCells(figure).length} rows`;
		// The words beside it say that this is an estimate, and how it was made.
		if (figure.kind === 'value') return formatPounds(valueOf(figure, app.source(figure.sourceId)));
		const [exact, printed] = [
			exactText(app.project, figure),
			valueText(app.project, figure, new Map())
		];
		return exact === printed ? exact : `${exact}, printed as ${printed}`;
	}

	const rows = $derived(
		source && draft.kind === 'breakdown'
			? breakdownRows({ ...draft, kind: 'breakdown', id: '', label: '', sourceId }, source)
			: []
	);

	/** Shown while choosing, before anything is withheld. */
	const small = $derived.by(() => {
		if (!source || problem || !measure || !isProtected({ ...draft, id: '', label: '', sourceId }))
			return false;
		const values =
			draft.kind === 'total'
				? [totalOf(draft, source).value]
				: rows.flatMap(({ reading }) => (reading.kind === 'number' ? [reading.value] : []));
		return values.some((value) => value < app.project.minimum);
	});
</script>

{#snippet preview()}
	<ul class={['preview', { long: !grouping }]}>
		{#each rows as row, i (i)}
			{const note = $derived(grouping?.groups[i]?.note)}
			<li>
				<span>
					{row.label}
					{#if note}<span class="muted note">{note}</span>{/if}
				</span>
				{#if row.reading.kind === 'number'}
					<mark class="number">{format(row.reading, draft.measure)}</mark>
				{:else}
					<span class="muted">{noNumber(row)}</span>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<div class="intro">
	<h2>Choose the figures your funders ask for</h2>
	<p>
		Click a cell, drag over several, or click a column letter to take the whole column. On a touch
		screen, tap each cell you want. Each figure keeps its link to these cells.
	</p>
</div>

{#if !source}
	<p class="notice">
		Add a file first. <button class="link-button" onclick={onback}>Go to step 1</button>
	</p>
{:else}
	<div class="columns">
		<div class="stack">
			{#if app.project.sources.length > 1}
				<label class="file">
					File
					<select
						bind:value={sourceId}
						onchange={() => {
							cells = [];
							if (!labelEdited) label = '';
						}}
					>
						{#each app.project.sources as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
					</select>
				</label>
			{:else}
				<p class="label">{source.name}</p>
			{/if}
			{#key source.id}
				<SheetView
					{source}
					marked={cells}
					onchoose={choose}
					caption={`Choose cells in ${source.name}`}
				/>
			{/key}
		</div>

		<section class="card stack" aria-label="New figure">
			{#if numbers.length === 0}
				<h3>New figure</h3>
				<p class="muted">
					{cells.length > 0 ? problem : 'Choose a number in the table to begin.'}
				</p>
			{:else}
				<div>
					<h3 class="muted">{rangeName(numbers)}</h3>
					{#if problem}
						<p class="notice bad">{problem}</p>
					{:else if draft.kind === 'total' && canAdd}
						<p class="value number">
							<mark>
								{format(totalOf(draft, source), draft.measure)}
							</mark>
						</p>
					{:else if draft.kind === 'breakdown' && !(groupable && forFunder)}
						{@render preview()}
					{/if}
				</div>
				{#if several}
					<fieldset>
						<legend class="label">Show these as</legend>
						<label class="choice">
							<input type="radio" bind:group={kind} value="total" /> One total
						</label>
						<label class="choice">
							<input type="radio" bind:group={kind} value="breakdown" /> A breakdown, group by group
						</label>
					</fieldset>
				{/if}
				{#if groupable && !mixesTotal}
					<fieldset>
						<legend class="label">Which groups?</legend>
						<label class="choice">
							<input type="radio" bind:group={forFunder} value={false} /> The ones in the file
						</label>
						<label class="choice">
							<input type="radio" bind:group={forFunder} value={true} /> The ones a funder asks for
						</label>
					</fieldset>
					{#if forFunder}
						<FunderGroups by={groupable} bind:text={funderGroups} bind:placed {grouping} />
						{#if grouping && !problem}{@render preview()}{/if}
					{/if}
				{/if}
				{#if mixesTotal}
					<p class="notice">
						Your choice includes a total and the rows it already covers. Leave one of them out.
					</p>
				{/if}
				<label>
					What does it count?
					<select bind:value={measure}>
						<option value="" disabled>Choose one</option>
						{#each Object.entries(MEASURES) as [id, { name }] (id)}<option value={id}>
								{name}
							</option>{/each}
					</select>
				</label>
				{#if measure && namesPeople(source, cells, measure)}
					<p class="notice">
						This looks like a count of people. Small numbers are withheld only for people,
						attendances and groups of volunteers.
					</p>
				{/if}
				{#if adding?.verdict === 'ask'}
					<fieldset>
						<legend class="label">{adding.question}</legend>
						<label class="choice">
							<input type="radio" bind:group={overlap} value="no" /> No
						</label>
						<label class="choice">
							<input type="radio" bind:group={overlap} value="yes" /> Yes, or I am not sure
						</label>
					</fieldset>
				{/if}
				{#if adding}
					{#each adding.problems.filter(({ code }) => overlap === 'yes' || !IS_THE_QUESTION.includes(code)) as { message }, i (i)}
						<p class="notice">{message}</p>
					{/each}
				{/if}
				{#if adding && (adding.verdict !== 'ask' || overlap === 'yes')}
					{#if adding.verdict !== 'yes'}
						<button class="link-button" onclick={() => (kind = 'breakdown')}>
							Show them as a breakdown instead
						</button>
					{/if}
				{/if}
				{#if small}
					<p class="notice">
						This includes a count of fewer than {app.project.minimum} people, or none, so reports will
						withhold it.
					</p>
				{/if}
				<label>
					Name
					<input
						bind:value={label}
						oninput={() => (labelEdited = label !== '')}
						aria-describedby="label-problem"
						maxlength="80"
					/>
				</label>
				{#if labelProblem}<p id="label-problem" class="problem">{labelProblem}</p>{/if}
				<button class="button primary" onclick={add} disabled={!ready}>Add figure</button>
			{/if}
			<p role="status" class="added">{added}</p>
		</section>
	</div>

	{#if app.project.figures.length > 0}
		<section class="card stack chosen">
			<h3>Your figures</h3>
			<ul class="figures">
				{#each app.project.figures as figure (figure.id)}
					<li>
						<input
							value={figure.label}
							aria-label={`Name of ${figure.label}`}
							maxlength="80"
							onchange={(event) => {
								const next = event.currentTarget.value.trim();
								if (app.labelProblem(next, figure.id)) event.currentTarget.value = figure.label;
								else app.renameFigure(figure.id, next);
							}}
						/>
						<button class="link-button figure number" onclick={() => (app.tracing = figure.id)}>
							<!-- Only a number from the spreadsheet is highlighted. -->
							<svelte:element this={figure.kind === 'value' ? 'span' : 'mark'}>
								{summary(figure)}
							</svelte:element>
						</button>
						<span class="muted basis">{basisText(app.project, figure)}</span>
						<button
							class="link-button"
							aria-label={`Remove ${figure.label}`}
							onclick={() => app.removeFigure(figure.id)}
						>
							Remove
						</button>
					</li>
				{/each}
			</ul>
			{#if totals.length > 1}
				<div class="share">
					<p class="label">Compare two figures</p>
					<div class="row">
						<select bind:value={partId} aria-label="First figure">
							<option value="" disabled>Choose a figure</option>
							{#each totals as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
						</select>
						<select bind:value={compare} aria-label="How to compare them">
							<option value="share">as a percentage of</option>
							<option value="difference">minus</option>
						</select>
						<select bind:value={wholeId} aria-label="Second figure">
							<option value="" disabled>Choose a figure</option>
							{#each totals as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
						</select>
						<button
							class="button"
							onclick={addPair}
							disabled={!partId || !wholeId || pairProblem !== null}
						>
							Add comparison
						</button>
					</div>
					{#if pairProblem}<p class="problem">{pairProblem}</p>{/if}
				</div>
			{/if}
			{#if hours.length > 0}
				<!-- An answer given for one set of hours must not be kept for another. -->
				{#key hours.map(({ id }) => id).join()}<VolunteerValue {hours} />{/key}
			{/if}
		</section>
		<p class="next"><button class="button primary" onclick={onnext}>Next: write answers</button></p>
	{/if}
{/if}

<style>
	.intro {
		max-width: 42rem;
		margin-bottom: 1.5rem;
	}

	.intro p {
		margin-top: 0.4rem;
	}

	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 22rem;
		gap: 1.5rem;
		align-items: start;
	}

	.columns > section {
		position: sticky;
		top: 1rem;
	}

	.file select {
		max-width: 24rem;
	}

	.value {
		font-size: 2.2rem;
		font-weight: 700;
		line-height: 1.2;
	}

	.preview {
		margin-top: 0.4rem;
	}

	.preview.long {
		max-height: 14rem;
		overflow: auto;
	}

	.preview li {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.15rem 0;
	}

	.preview li > :last-child {
		flex: none;
	}

	.note {
		display: block;
		font-size: 0.9rem;
	}

	.problem {
		color: var(--bad);
	}

	.added:empty {
		display: none;
	}

	.added {
		color: var(--good);
		font-weight: 600;
	}

	.chosen,
	.next {
		margin-top: 1.5rem;
	}

	.figures li {
		display: grid;
		grid-template-columns: minmax(10rem, 18rem) 7rem minmax(0, 1fr) auto;
		gap: 0.25rem 1rem;
		align-items: center;
		padding: 0.5rem 0;
		border-top: 1px solid var(--line);
	}

	/* The hidden edge sits outside the column, so that the name lines up with the text around it. */
	.figures input {
		width: calc(100% + 0.7rem + 1px);
		margin: 0 0 0 calc(-0.7rem - 1px);
		border-color: transparent;
		font-weight: 600;
	}

	.figures input:hover,
	.figures input:focus {
		border-color: var(--line-strong);
	}

	.figure {
		justify-content: flex-end;
		font-size: 1.1rem;
		text-decoration: none;
	}

	.basis {
		overflow-wrap: anywhere;
	}

	.share {
		padding-top: 1rem;
		border-top: 1px solid var(--line);
	}

	.share select {
		width: auto;
		max-width: 16rem;
		margin: 0;
	}

	@media (max-width: 900px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
		}

		.columns > section {
			position: static;
		}

		.figures li {
			grid-template-columns: minmax(0, 1fr) auto;
		}

		.basis {
			grid-column: 1 / -1;
			grid-row: 2;
		}

		.figures li > :last-child {
			justify-self: start;
		}
	}
</style>
