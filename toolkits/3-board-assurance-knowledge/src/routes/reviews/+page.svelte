<script lang="ts">
	import { resolve } from '$app/paths';
	import { decodeCsv, readCsv, writeCsv } from '#lib/charity/csv.js';
	import { exampleCharity } from '#lib/charity/example.js';
	import { charity } from '#lib/charity/store.svelte.js';
	import { KIND_LABELS } from '#lib/charity/types.js';
	import { toCalendar } from '#lib/reviews/calendar.js';
	import { formatDate, formatMonth } from '#lib/reviews/dates.js';
	import { reviewBy, reviewStatus, type ReviewStatus } from '#lib/reviews/status.js';
	import { topicById } from '#lib/rules/topics.js';
	import { lowerFirst } from '#lib/ui/text.js';
	import { download } from '#lib/ui/download.js';
	import ConfirmDialog from '#lib/ui/ConfirmDialog.svelte';
	import ItemDialog from '#lib/ui/ItemDialog.svelte';
	import Location from '#lib/ui/Location.svelte';
	import ReviewDialog from '#lib/ui/ReviewDialog.svelte';
	import StatusTag from '#lib/ui/StatusTag.svelte';
	import YearPlan from './YearPlan.svelte';

	const { data } = $props();

	const URGENCY: ReviewStatus[] = ['overdue', 'never-reviewed', 'due-soon', 'in-date', 'no-review'];

	let itemDialog: ItemDialog;
	let reviewDialog: ReviewDialog;
	let confirm: ConfirmDialog;
	let csvInput: HTMLInputElement;
	let importReport = $state<{ added: number; notes: string[] } | null>(null);

	const rows = $derived(
		charity.data.items
			.map((item) => ({
				item,
				status: reviewStatus(item, charity.today),
				due: reviewBy(item)
			}))
			.sort(
				(a, b) =>
					URGENCY.indexOf(a.status) - URGENCY.indexOf(b.status) ||
					(a.due ?? '').localeCompare(b.due ?? '') ||
					a.item.title.localeCompare(b.item.title)
			)
	);
	const late = $derived(rows.filter((row) => row.status === 'overdue').length);
	const undated = $derived(rows.filter((row) => row.status === 'never-reviewed').length);
	const soon = $derived(rows.filter((row) => row.status === 'due-soon').length);

	/** Documents last reviewed before the Commission updated a page quoted on their topic. */
	const outpaced = $derived(
		charity.data.items.filter(({ topicId, lastReviewedOn }) => {
			const changed = topicId ? data.guidanceDates[topicId] : undefined;
			return changed !== undefined && lastReviewedOn !== null && lastReviewedOn < changed;
		})
	);
	const lastChange = $derived(
		outpaced
			.map((item) => data.guidanceDates[item.topicId!]!)
			.sort()
			.at(-1)
	);

	function showExample() {
		const show = () => charity.replace(exampleCharity(charity.today));
		if (!charity.hasContent) return show();
		confirm.ask(
			{
				title: 'Replace what is here with the example?',
				text: 'Everything recorded in this browser will be lost, unless you have saved a copy.',
				action: 'Replace it'
			},
			show
		);
	}

	async function importCsv() {
		const file = csvInput.files?.[0];
		if (!file) return;
		const { items, notes } = readCsv(
			decodeCsv(await file.arrayBuffer()),
			charity.data.items,
			charity.today
		);
		charity.addItems(items);
		importReport = { added: items.length, notes };
		// The same file can then be chosen again after a correction.
		csvInput.value = '';
	}
</script>

<svelte:head><title>Reviews – Board toolkit</title></svelte:head>

<div class="stack intro">
	<h1>Which of our own rules need a look?</h1>
	<p class="lead">
		Keep one list of the charity’s documents and decisions, and when each was last reviewed.
	</p>
	{#if rows.length > 0}
		<p class="counts">
			<strong>{late}</strong> overdue, <strong>{undated}</strong> with no review date recorded,
			<strong>{soon}</strong> due in the next 60 days.
		</p>
	{/if}
	{#if lastChange}
		<p class="hint">
			The Charity Commission has updated pages that we quote on {outpaced.length} of these since you last
			reviewed {outpaced.length === 1 ? 'it' : 'them'}, most recently on {formatDate(lastChange)}.
			The change may not affect your document. Its topic page shows what the guidance says.
		</p>
	{/if}
	{#if rows.length > 0}
		<p class="notice warn no-print">
			This list is kept in this browser. Some browsers delete saved work after about a week without
			a visit, so <a href="{resolve('/charity')}#your-copy">save a copy</a> before you leave.
		</p>
	{/if}
	<div class="actions no-print">
		<button class="button primary" disabled={!charity.ready} onclick={() => itemDialog.add()}>
			Add a document
		</button>
		<label class="button file">
			Import a spreadsheet (CSV)
			<input
				class="visually-hidden"
				type="file"
				accept=".csv,text/csv"
				disabled={!charity.ready}
				bind:this={csvInput}
				onchange={importCsv}
			/>
		</label>
		{#if rows.length > 0}
			<button
				class="button"
				onclick={() =>
					download('board-documents.csv', 'text/csv', `\uFEFF${writeCsv(charity.data.items)}`)}
			>
				Download the list
			</button>
			<button
				class="button"
				onclick={() =>
					download('review-dates.ics', 'text/calendar', toCalendar(charity.data.items, new Date()))}
			>
				Download calendar reminders
			</button>
		{/if}
	</div>
	<div role="status">
		{#if importReport}
			<div class="notice {importReport.notes.length > 0 ? 'warn' : ''} stack">
				<p>
					<strong>
						{importReport.added === 1
							? '1 document was added.'
							: `${importReport.added} documents were added.`}
					</strong>
				</p>
				{#if importReport.notes.length > 0}
					<ul>
						{#each importReport.notes as note, index (index)}<li>{note}</li>{/each}
					</ul>
				{/if}
			</div>
		{/if}
	</div>
</div>

{#if !charity.ready}
	<p>Loading your list…</p>
{:else if rows.length === 0}
	<div class="card stack empty">
		<h2>Nothing on the list yet</h2>
		<p>
			Start with the governing document, then the policy you are least sure about. Four or five
			entries are enough to begin. A spreadsheet needs one column called “Title”; “Last reviewed”
			and “Owner role” help.
		</p>
		<p>
			If you had a list here before, the browser may have deleted it.
			<a href="{resolve('/charity')}#your-copy">Restore your copy</a>.
		</p>
		<div class="actions">
			<button class="button" onclick={showExample}> Show me an example charity </button>
		</div>
	</div>
{:else}
	<div class="register" role="table" aria-label="Documents and decisions, most urgent first">
		<div class="row head" role="row">
			<span role="columnheader">Document</span>
			<span role="columnheader">Review</span>
			<span role="columnheader">Who keeps it</span>
			<span role="columnheader" class="no-print"><span class="visually-hidden">Actions</span></span>
		</div>
		{#each rows as { item, status, due } (item.id)}
			{const topic = $derived(item.topicId ? topicById.get(item.topicId) : undefined)}
			<div class="row" role="row">
				<div role="cell">
					<p class="title">{item.title}</p>
					<p class="hint">
						{KIND_LABELS[item.kind]}{#if topic}, <a
								href={resolve('/rules/[topic]', { topic: topic.id })}
							>
								{lowerFirst(topic.title)}
							</a>{/if}
					</p>
				</div>
				<div role="cell">
					<StatusTag {status} />
					{#if due}<p>By {formatDate(due)}</p>{/if}
					{#if item.plannedMonth}<p class="hint">
							Planned for {formatMonth(item.plannedMonth)}
						</p>{/if}
				</div>
				<div role="cell">
					<p>{item.ownerRole || 'Nobody named'}</p>
					<p class="hint"><Location location={item.location} /></p>
				</div>
				<div role="cell" class="actions no-print">
					{#if status !== 'no-review'}
						<button class="button small" onclick={() => reviewDialog.open(item)}>
							Record a review<span class="visually-hidden"> of {item.title}</span>
						</button>
					{/if}
					<button class="button small" onclick={() => itemDialog.edit(item)}>
						Change<span class="visually-hidden"> {item.title}</span>
					</button>
				</div>
			</div>
		{/each}
	</div>
	<YearPlan />
{/if}

<ItemDialog bind:this={itemDialog} />
<ConfirmDialog bind:this={confirm} />
<ReviewDialog bind:this={reviewDialog} />

<style>
	.intro {
		margin-bottom: 1.75rem;
	}

	.file:focus-within {
		outline: 3px solid var(--accent);
		outline-offset: 2px;
	}

	.empty {
		max-width: 44rem;
	}

	.register {
		border-radius: var(--radius-card);
		background: var(--surface);
		box-shadow: var(--shadow-card);
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1.5fr) minmax(0, 1.2fr) minmax(0, 1fr) auto;
		gap: 0.5rem 1.25rem;
		padding: 0.9rem 1.1rem;
		border-top: 1px solid var(--line);
	}

	.head {
		padding-block: 0.6rem;
		border-top: 0;
		color: var(--ink-2);
		font-size: 0.9375rem;
		font-weight: 600;
	}

	/* The action column has no visible heading, so give it the width of its buttons. */
	.row > :last-child {
		width: 15.5rem;
		justify-content: flex-end;
		align-content: flex-start;
	}

	.title {
		font-size: 1.125rem;
		font-weight: 600;
		line-height: 1.3;
	}

	@media (max-width: 56rem) {
		.head {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		.row {
			grid-template-columns: minmax(0, 1fr);
		}

		.row > :last-child {
			width: auto;
			justify-content: flex-start;
		}
	}

	@media print {
		.row {
			grid-template-columns: 1.5fr 1.2fr 1fr;
			break-inside: avoid;
		}
	}
</style>
