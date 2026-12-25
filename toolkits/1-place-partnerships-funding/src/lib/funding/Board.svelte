<script lang="ts">
	/** The funding verification board: what the charity has confirmed with each funder. */
	import { downloadFile } from '#lib/client/download.js';
	import { day, plural } from '#lib/format.js';
	import KeepCopy from '#lib/workspace/KeepCopy.svelte';
	import { workspace } from '#lib/workspace/workspace.svelte.js';
	import {
		BOARD_CHECK_KEYS,
		byDeadline,
		isWebUrl,
		itemStage,
		newBoardItem,
		notesProblem,
		setDeadline,
		type BoardItem,
		type Stage
	} from './board.ts';
	import {
		boardExchange,
		EXPORT_ROLES,
		exchangeOwner,
		exportableChecks,
		withdrawnChecks
	} from './board-exchange.ts';
	import BoardCheckRow from './BoardCheckRow.svelte';
	import { deadlinesCalendar } from './deadlines-ics.ts';
	import type { Opportunity } from './opportunities.ts';

	let { programmes }: { programmes: Opportunity[] } = $props();

	const STAGES: { id: Stage; title: string; hint: string }[] = [
		{
			id: 'verify',
			title: 'Still to verify',
			hint: 'At least one answer is missing or more than 30 days old.'
		},
		{ id: 'ready', title: 'Verified', hint: 'You have confirmed every point in the last 30 days.' },
		{ id: 'past', title: 'Deadline passed', hint: '' },
		{ id: 'ruled-out', title: 'Ruled out', hint: 'You recorded at least one “no”.' }
	];
	const now = new Date();
	const board = $derived([...workspace.board].sort(byDeadline));
	const stages = $derived(
		STAGES.map((stage) => ({
			...stage,
			items: board.filter((i) => itemStage(i, now) === stage.id)
		}))
	);
	const dated = $derived(board.filter((i) => i.deadline && itemStage(i, now) !== 'ruled-out'));
	const facts = $derived(exportableChecks(board));
	/** Answers an earlier file carried that no longer stand. */
	const withdrawn = $derived(withdrawnChecks([...board, ...workspace.withdrawn]));

	let title = $state('');
	let funder = $state('');
	let url = $state('');
	let deadline = $state('');
	let removed = $state.raw<BoardItem | null>(null);
	const focus = $derived(workspace.result?.focus ?? null);
	let owner = $derived(exchangeOwner(workspace.settings, focus).name);
	let role = $state('');

	function add(event: SubmitEvent) {
		event.preventDefault();
		if (!title.trim() || !isWebUrl(url)) return;
		workspace.addToBoard(
			newBoardItem(
				{
					id: `own:${crypto.randomUUID()}`,
					title: title.trim(),
					funder: funder.trim(),
					url,
					deadline: deadline || null
				},
				new Date()
			)
		);
		title = funder = url = deadline = '';
	}

	function remove(item: BoardItem) {
		removed = item;
		workspace.removeFromBoard(item);
	}

	function undo() {
		if (removed) workspace.putBack(removed);
		removed = null;
	}

	const saveCalendar = () =>
		downloadFile('funding-deadlines.ics', 'text/calendar', deadlinesCalendar(dated, new Date()));

	function saveFacts(event: SubmitEvent) {
		event.preventDefault();
		const file = boardExchange(
			[...board, ...workspace.withdrawn],
			exchangeOwner(workspace.settings, focus, owner),
			role,
			new Date()
		);
		downloadFile('confirmed-funder-facts.json', 'application/json', JSON.stringify(file, null, 2));
		workspace.boardExported(role);
		removed = null;
	}
</script>

<section aria-labelledby="board-title">
	<div class="top">
		<div>
			<h2 id="board-title">Your verification board</h2>
			<p class="muted">
				Only what you check yourself counts here. Our list and the web give you a head start, never
				an answer.
			</p>
			{#if board.length}
				<p class="muted">Your board is kept in this browser only. <KeepCopy /></p>
			{/if}
		</div>
		<button type="button" class="secondary" onclick={saveCalendar} disabled={!dated.length}>
			Add deadlines to a calendar
		</button>
	</div>
	<div aria-live="polite">
		{#if removed}
			<p class="notice">
				Removed {removed.title}. <button type="button" class="linkish" onclick={undo}>Undo</button>
			</p>
		{/if}
	</div>

	{#if !board.length}
		<p class="card">
			Nothing here yet. Add a programme from the Programmes tab, or type one in below.
		</p>
	{/if}

	{#each stages as stage (stage.id)}
		{#if stage.items.length}
			<h3>{stage.title} <span class="muted">({stage.items.length})</span></h3>
			{#if stage.hint}<p class="muted">{stage.hint}</p>{/if}
			{#each stage.items as item (item.id)}
				{@const problem = notesProblem(item, programmes, now)}
				<article class="card">
					<header>
						<div>
							<h4><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a></h4>
							<p class="muted">{[item.funder, item.amount].filter(Boolean).join(' · ')}</p>
							{#if problem}
								<p>
									<span class="tag warn">Needs a fresh check</span>
									{problem.kind === 'old'
										? `We last read these rules on ${day(problem.readOn)}.`
										: 'This programme is no longer in our list.'}
								</p>
							{/if}
						</div>
						<label class="field">
							Deadline
							<input
								type="date"
								value={item.deadline ?? ''}
								onchange={(e) =>
									workspace.updateBoard(
										setDeadline(item, e.currentTarget.value || null, new Date())
									)}
							/>
						</label>
					</header>
					<details open={stage.id === 'verify'}>
						<summary>
							{BOARD_CHECK_KEYS.filter((k) => item.checks[k].answer !== 'unknown').length} of
							{BOARD_CHECK_KEYS.length} checked
						</summary>
						<ul>
							{#each BOARD_CHECK_KEYS as key (key)}<BoardCheckRow
									{item}
									check={key}
									notesAreOld={problem !== null}
								/>{/each}
						</ul>
					</details>
					<footer class="muted">
						Added {day(item.addedAt)}
						<button type="button" onclick={() => remove(item)}>
							Remove<span class="sr-only"> {item.title}</span>
						</button>
					</footer>
				</article>
			{/each}
		{/if}
	{/each}

	<details class="card">
		<summary>Add a programme you found yourself</summary>
		<form onsubmit={add}>
			<label class="field">Programme <input required maxlength="300" bind:value={title} /></label>
			<label class="field">Funder <input maxlength="300" bind:value={funder} /></label>
			<label class="field">
				Web page <input
					type="url"
					required
					maxlength="2000"
					pattern="https?://.+"
					bind:value={url}
					placeholder="https://"
				/>
			</label>
			<label class="field">Deadline, if known <input type="date" bind:value={deadline} /></label>
			<button type="submit">Add to board</button>
		</form>
	</details>

	{#if board.length || withdrawn.length}
		<details class="card">
			<summary>Save confirmed facts as a file</summary>
			<p class="muted">
				This file holds only answers that you recorded with the funder’s own words:
				{plural(facts.length, 'fact')} so far.{withdrawn.length
					? ` It also withdraws ${plural(withdrawn.length, 'answer')} that you saved in an earlier file and have since changed or removed.`
					: ''} It says which role checked them, never who, and an answer keeps the role that its first
				file named. The other toolkits cannot open this file yet.
			</p>
			<form onsubmit={saveFacts}>
				<label class="field">
					Your organisation <input required maxlength="200" bind:value={owner} />
				</label>
				<label class="field">
					Role of whoever checked them
					<select required bind:value={role}>
						<option value="">Choose a role</option>
						{#each EXPORT_ROLES as name}<option>{name}</option>{/each}
					</select>
				</label>
				<button type="submit" class="secondary" disabled={!facts.length && !withdrawn.length}>
					Download file
				</button>
			</form>
		</details>
	{/if}
</section>

<style>
	section,
	article {
		display: grid;
		gap: 0.75rem;
	}
	.top,
	header {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 1.5rem;
		justify-content: space-between;
		align-items: start;
	}
	h2 {
		font-size: 1.5rem;
	}
	h3 {
		font-size: 1.2rem;
		margin-top: 0.5rem;
	}
	h4 {
		margin: 0;
		font-size: 1rem;
	}
	p {
		margin: 0;
		font-size: var(--text-sm);
	}
	h3 + p {
		margin-top: -0.5rem;
	}
	ul {
		list-style: none;
		margin: 0.7rem 0 0;
		padding: 0;
		display: grid;
		gap: 0.8rem;
	}
	summary {
		cursor: pointer;
		font-size: var(--text-sm);
		font-weight: 600;
		width: fit-content;
	}
	form {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr));
		gap: 0.7rem;
		align-items: end;
		margin-top: 0.7rem;
	}
	form button {
		justify-self: start;
	}
	footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: var(--text-sm);
	}
	button:disabled {
		cursor: default;
	}
</style>
