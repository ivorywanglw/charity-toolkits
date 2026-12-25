<script lang="ts">
	import { resolve } from '$app/paths';
	import OfferDetails from '#lib/components/OfferDetails.svelte';
	import ScrollTable from '#lib/components/ScrollTable.svelte';
	import ToolForm from '#lib/components/ToolForm.svelte';
	import { CsvError, decodeCsv, readSoftwareCsv, templateCsv, type CsvResult } from '#lib/csv.ts';
	import { formatDate, today } from '#lib/dates.ts';
	import { download } from '#lib/download.ts';
	import { money, plural } from '#lib/format.ts';
	import {
		alsoCovers,
		findDeadlines,
		findOddities,
		findOffers,
		findOverlaps,
		findSpareSeats,
		findSupportEnds,
		jobOf,
		totalSpend,
	} from '#lib/software.ts';
	import { forget, LIMITS, type Tool } from '#lib/state.ts';
	import { store } from '#lib/store.svelte.ts';
	import { describeDeadline, describeOverlap, describeSupportEnd } from '#lib/summary.ts';
	import { functionLabel, supportDates, type FunctionId } from '#lib/tech-library.ts';

	let editing = $state<string | null>(null);
	let pending = $state<CsvResult | null>(null);
	let fileError = $state('');

	const tools = $derived(store.data.tools);
	const overlaps = $derived(findOverlaps(tools));
	const deadlines = $derived(findDeadlines(tools, today()));
	const spare = $derived(findSpareSeats(tools));
	const offers = $derived(findOffers(tools));
	const unsupported = $derived(findSupportEnds(tools, today()));
	const odd = $derived(
		tools.flatMap((tool) => findOddities(tool).map((problem) => `${tool.name}: ${problem}`)),
	);
	const spend = $derived(totalSpend(tools));
	const compared = $derived(tools.filter((tool) => overlaps.some((o) => role(tool, o.job))));

	function role(tool: Tool, job: FunctionId): string {
		if (jobOf(tool) === job) return 'Main job';
		return alsoCovers(tool).includes(job) ? 'Usually included' : '';
	}

	function jobLabel(tool: Tool): string {
		const job = jobOf(tool);
		return job ? functionLabel(job) : 'No job chosen';
	}

	const tooMany = `That would take your list over ${LIMITS.tools} tools.`;

	/** A longer list could not be read back, so nothing may add to it past the limit. */
	function fits(extra: number): boolean {
		return store.data.tools.length + extra <= LIMITS.tools;
	}

	async function readFile(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		pending = null;
		fileError = '';
		if (!file) return;
		try {
			if (file.size > 1_000_000)
				throw new CsvError('That file is over 1 MB. A software list should be much smaller.');
			pending = readSoftwareCsv(
				decodeCsv(await file.arrayBuffer()),
				tools.map((tool) => tool.name),
			);
			if (!fits(pending.tools.length)) {
				pending = null;
				throw new CsvError(tooMany);
			}
		} catch (error) {
			fileError =
				error instanceof CsvError
					? error.message
					: 'We could not read that file. Save it as CSV and try again.';
		}
		input.value = '';
	}

	function addPending() {
		if (!pending) return;
		// The list may have grown since the file was read.
		if (fits(pending.tools.length)) store.data.tools.push(...pending.tools);
		else fileError = tooMany;
		pending = null;
	}

	function remove(tool: Tool) {
		if (!window.confirm(`Delete ${tool.name} from your list?`)) return;
		forget(store.data, tool.id);
	}
</script>

<svelte:head><title>Software · IT check-up</title></svelte:head>

<h1>Your software</h1>
<p class="lead">
	List what you pay for. We’ll show what renews soon and which tools may do the same job.
</p>

{#if store.ready}
	{#if tools.length}
		<p>
			<strong>{plural(tools.length, 'tool')}, {money(spend.total)} a year.</strong>
			{#if spend.unknown}
				{plural(spend.unknown, 'tool')} with no cost entered {spend.unknown === 1 ? 'is' : 'are'} not
				in that total.
			{/if}
		</p>

		{#if odd.length}
			<h2>Check these entries</h2>
			<ul>
				{#each odd as problem, index (index)}<li>{problem}</li>{/each}
			</ul>
		{/if}

		<h2>Security updates</h2>
		{#if unsupported.length}
			<ul>
				{#each unsupported as end, index (index)}
					<li>
						{describeSupportEnd(end)}
						{end.product.note ?? ''}
						<a href={end.product.url} rel="noreferrer">Maker’s page</a>
					</li>
				{/each}
			</ul>
		{/if}
		<p class="muted small">
			We hold dates for only {supportDates.length} products, mostly Windows and Microsoft Office, and
			we need the version, such as Office 2021. No warning does not mean the rest still get updates, so
			ask your IT supplier.
		</p>

		{#if deadlines.length}
			<h2>Dates coming up</h2>
			<ul>
				{#each deadlines as deadline (deadline.tool.id)}
					<li>
						{describeDeadline(deadline)}
						{#if deadline.kind === 'renew' && deadline.days >= 0}
							Check your contract for the last date to cancel.
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		{#if overlaps.length}
			<h2>Tools that may do the same job</h2>
			<ul>
				{#each overlaps as overlap (overlap.job)}<li>{describeOverlap(overlap)}</li>{/each}
			</ul>
			<ScrollTable label="Which tool does which job">
				<thead>
					<tr>
						<th scope="col">Job</th>
						{#each compared as tool (tool.id)}<th scope="col">{tool.name}</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each overlaps as { job } (job)}
						<tr>
							<th scope="row">{functionLabel(job)}</th>
							{#each compared as tool (tool.id)}<td>{role(tool, job) || '–'}</td>{/each}
						</tr>
					{/each}
				</tbody>
			</ScrollTable>
			<p class="muted small">
				“Usually included” comes from our Tech Library and depends on your plan. Two tools for one
				job can be the right choice.
			</p>
		{/if}

		{#if spare.length}
			<h2>Seats nobody uses</h2>
			<ul>
				{#each spare as { tool, spare: seats, yearlyCost } (tool.id)}
					<li>
						{tool.name}: {seats} of {tool.seatsPaid} seats{yearlyCost
							? `, about ${money(yearlyCost)} a year if every seat costs the same`
							: ''}.
					</li>
				{/each}
			</ul>
		{/if}

		{#if offers.length}
			<h2>Charity prices you may qualify for</h2>
			<ul>
				{#each offers as { tool, offer } (tool.id)}
					<li>
						<strong>{tool.name}.</strong>
						<OfferDetails {offer} />
					</li>
				{/each}
			</ul>
			<p class="muted small">
				You may already have these. Also look at the
				<a
					href="https://charitydigital.org.uk/topics/how-to-use-the-charity-digital-exchange-11089"
					rel="noreferrer"
				>
					Charity Digital Exchange
				</a>, where each product has its own rules on who can apply.
			</p>
		{/if}

		<h2>Your list</h2>
		{#each tools as tool, index (tool.id)}
			{#if editing === tool.id}
				<div class="card">
					<ToolForm
						{tool}
						onsave={(changed) => {
							store.data.tools[index] = changed;
							editing = null;
						}}
						oncancel={() => (editing = null)}
					/>
				</div>
			{:else}
				<div class="tool">
					<div>
						<strong>{tool.name}</strong>
						<span class="muted">
							{jobLabel(tool)} · {tool.annualCost === null
								? 'cost not entered'
								: `${money(tool.annualCost)} a year`}{tool.renews
								? ` · renews ${formatDate(tool.renews)}`
								: ''}
						</span>
					</div>
					<div class="row">
						<button class="link-button" onclick={() => (editing = tool.id)}>
							Change<span class="visually-hidden"> {tool.name}</span>
						</button>
						<button class="link-button" onclick={() => remove(tool)}>
							Delete<span class="visually-hidden"> {tool.name}</span>
						</button>
					</div>
				</div>
			{/if}
		{/each}
	{/if}

	<h2>{tools.length ? 'Add another tool' : 'Add your first tool'}</h2>
	{#if fits(1)}
		<div class="card">
			{#key tools.length}
				<ToolForm onsave={(tool) => store.data.tools.push(tool)} />
			{/key}
		</div>
	{:else}
		<p>
			Your list has {LIMITS.tools} tools, which is the most it can hold. Delete one to add another.
		</p>
	{/if}

	<h2>Or bring a spreadsheet</h2>
	<p>
		Save it as CSV with one tool on each row and a Name column. The file is read in this browser and
		not sent anywhere.
		<button
			class="link-button"
			onclick={() => download('software-list.csv', templateCsv(), 'text/csv')}
		>
			Get a template
		</button>
	</p>
	<label for="csv">Software list (CSV)</label>
	<input id="csv" type="file" accept=".csv,.txt,text/csv,text/plain" onchange={readFile} />
	<div aria-live="polite">
		{#if fileError}<p class="error">{fileError}</p>{/if}
		{#if pending}
			<div class="card preview">
				<h3>We found {plural(pending.tools.length, 'tool')}</h3>
				{#if pending.tools.length}
					<p>{pending.tools.map((tool) => tool.name).join(', ')}</p>
				{/if}
				{#if pending.warnings.length}
					<p><strong>Please check:</strong></p>
					<ul>
						{#each pending.warnings as warning, index (index)}<li>{warning}</li>{/each}
					</ul>
				{/if}
				<div class="row">
					{#if pending.tools.length}
						<button class="button primary" onclick={addPending}>
							Add {plural(pending.tools.length, 'tool')}
						</button>
					{/if}
					<button class="button" onclick={() => (pending = null)}>Cancel</button>
				</div>
			</div>
		{/if}
	</div>
{/if}

<p class="library">
	<a href={resolve('/library')}>See every tool in the Tech Library</a>
</p>

<style>
	li {
		margin-bottom: 6px;
		max-width: 70ch;
	}
	.tool {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 6px 20px;
		padding: 12px 0;
		border-bottom: 1px solid var(--line);
	}
	.tool .muted {
		display: block;
	}
	.preview {
		margin-top: 16px;
	}
	.library {
		margin-top: 40px;
	}
</style>
