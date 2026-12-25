<script lang="ts">
	import { app } from '../lib/app.svelte';
	import {
		explainRates,
		formatPounds,
		isRate,
		valueOf,
		type PricedHours,
		type TotalFigure
	} from '../lib/figures';
	import { findInText } from '../lib/identifiers';
	import { read } from '../lib/table';
	import {
		atFunderRate,
		atLivingWage,
		mightNotBeHours,
		problemWithHours
	} from '../lib/volunteering';
	import { wageYearsSoFar, yearName } from '../data/reference/rates';

	interface Props {
		/** Totals of hours, any of which could be given a value. */
		hours: TotalFigure[];
	}
	let { hours }: Props = $props();

	const wageYears = wageYearsSoFar(new Date().toISOString().slice(0, 10));

	let picked = $state('');
	const figure = $derived(
		hours.find(({ id }) => id === picked) ?? (hours.length === 1 ? hours[0] : undefined)
	);
	const source = $derived(figure && app.source(figure.sourceId));
	const problem = $derived(figure && source ? problemWithHours(figure, source) : null);
	const unsure = $derived(figure && source ? mightNotBeHours(figure, source) : false);
	let areHours = $state(false);

	/** A rate that the funder gives comes first. */
	let rateBy = $state<'funder' | 'law'>('funder');
	let rateText = $state('');
	let rateFrom = $state('');
	const rate = $derived(read(rateText));
	const pounds = $derived(
		rate.kind === 'number' && rate.unit !== '%' && isRate(rate.value) ? rate.value : null
	);
	/** Names are fine here, because many funders are named after a person. */
	const personal = $derived(findInText(rateFrom)[0]?.what);

	/** The year of each cell that the file does not date, by the day it began. */
	let answers = $state.raw<ReadonlyMap<string, string>>(new Map());
	let apart = $state(false);
	const pricing = $derived(figure && source ? atLivingWage(figure, source, answers) : null);
	const asked = $derived(pricing?.asked ?? []);

	const rates = $derived.by((): PricedHours[] | null => {
		if (!figure || problem || (unsure && !areHours)) return null;
		if (rateBy === 'funder') {
			if (pounds === null || !rateFrom.trim() || personal) return null;
			return [atFunderRate(figure.cells, pounds, rateFrom)];
		}
		const isReady = !pricing?.problem && asked.every(({ cell }) => answers.has(cell));
		return isReady ? pricing!.rates : null;
	});

	function answer(from: string, cells = asked.map(({ cell }) => cell)) {
		answers = new Map([...answers, ...cells.map((cell) => [cell, from] as const)]);
	}

	function restart() {
		answers = new Map();
		apart = false;
		areHours = false;
		added = '';
	}

	let added = $state('');

	function add() {
		if (!figure || !rates) return;
		const base = 'Value of volunteer time';
		let label = base;
		for (let n = 2; app.labelProblem(label); n += 1) label = `${base} ${n}`;
		app.project.figures.push({
			id: crypto.randomUUID(),
			label,
			kind: 'value',
			measure: 'hours',
			sourceId: figure.sourceId,
			cells: $state.snapshot(figure.cells),
			rates: $state.snapshot(rates)
		});
		restart();
		picked = '';
		added = `Added “${label}”.`;
	}
</script>

{#snippet years()}
	<option value="" disabled>Choose one</option>
	{#each wageYears as year (year.from)}
		<option value={year.from}>
			{yearName(year)}, {formatPounds(year.hourly)} an hour
		</option>
	{/each}
{/snippet}

<details>
	<summary>Show what volunteer time was worth</summary>
	<div class="stack">
		<p class="muted">
			Only if a funder asks. It is an estimate, and it is not money you received, spent or saved.
		</p>
		{#if hours.length > 1}
			<label>
				Which hours did volunteers give?
				<select
					value={figure?.id ?? ''}
					onchange={(event) => {
						restart();
						picked = event.currentTarget.value;
					}}
				>
					<option value="" disabled>Choose a figure</option>
					{#each hours as { id, label } (id)}<option value={id}>{label}</option>{/each}
				</select>
			</label>
		{/if}
		{#if problem}
			<p class="notice">{problem}</p>
		{:else if figure && source}
			{#if unsure}
				<label class="choice">
					<input type="checkbox" bind:checked={areHours} />
					“{figure.label}” is in hours, not days or minutes
				</label>
			{/if}
			<fieldset>
				<legend class="label">Which hourly rate?</legend>
				<label class="choice">
					<input type="radio" bind:group={rateBy} value="funder" /> One the funder gives
				</label>
				<label class="choice">
					<input type="radio" bind:group={rateBy} value="law" /> The National Living Wage, if the funder
					gives none
				</label>
			</fieldset>
			{#if rateBy === 'funder'}
				<label>
					Pounds an hour
					<input class="number" bind:value={rateText} inputmode="decimal" maxlength="10" />
				</label>
				{#if rateText.trim() && pounds === null}
					<p class="problem">Write the rate in pounds, such as 15 or 12.50.</p>
				{/if}
				<label>
					Where the rate comes from, and its dates
					<input
						bind:value={rateFrom}
						maxlength="120"
						placeholder="Elm Fund guidance, April 2026 to March 2027"
					/>
				</label>
				{#if personal}
					<p class="problem">
						This seems to contain {personal}. Name the organisation or document instead.
					</p>
				{/if}
			{:else if pricing?.problem}
				<p class="notice">{pricing.problem}</p>
			{:else if asked.length > 0}
				<label>
					When were {asked.length === 1 ? `the hours in “${asked[0]!.name}”` : 'these hours'} given?
					<span class="muted why">
						The file does not say which side of 1 April they fall on, and the rate goes up that day.
						If they fall on both sides, choose the earlier year, so that the value is not too high.
					</span>
					<select
						value={apart ? 'apart' : (answers.get(asked[0]!.cell) ?? '')}
						onchange={(event) => {
							apart = event.currentTarget.value === 'apart';
							if (!apart) answer(event.currentTarget.value);
						}}
					>
						{@render years()}
						{#if asked.length > 1}
							<option value="apart">Some in one year, some in another</option>
						{/if}
					</select>
				</label>
				{#if apart}
					{#each asked as { cell, name } (cell)}
						<label>
							{name}
							<select
								value={answers.get(cell) ?? ''}
								onchange={(event) => answer(event.currentTarget.value, [cell])}
							>
								{@render years()}
							</select>
						</label>
					{/each}
				{/if}
			{/if}
			{#if rates}
				<div>
					<p class="value number">
						{formatPounds(valueOf({ rates }, source))}
					</p>
					<p class="muted">An estimate: {explainRates({ rates }, source)}.</p>
				</div>
			{/if}
			<p><button class="button" onclick={add} disabled={!rates}>Add this value</button></p>
		{/if}
		<p role="status" class="added">{added}</p>
	</div>
</details>

<style>
	details {
		padding-top: 1rem;
		border-top: 1px solid var(--line);
	}

	.stack {
		max-width: 32rem;
		margin-top: 0.75rem;
	}

	.why {
		display: block;
		font-weight: 400;
	}

	.value {
		font-size: 1.6rem;
		font-weight: 700;
		line-height: 1.2;
	}

	.problem {
		color: var(--bad);
	}

	.added {
		color: var(--good);
		font-weight: 600;
	}

	.added:empty {
		display: none;
	}
</style>
