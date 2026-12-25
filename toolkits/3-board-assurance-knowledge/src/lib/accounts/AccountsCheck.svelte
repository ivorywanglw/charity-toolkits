<script lang="ts">
	import { charity } from '#lib/charity/store.svelte.js';
	import { isDate } from '#lib/reviews/dates.js';
	import { EARLIEST_YEAR_END, incomeBands, outcomeFor, type Outcome } from './check.js';

	const { guidanceHref }: { guidanceHref: string } = $props();

	const EXAMINATION = 'https://www.legislation.gov.uk/ukpga/2011/25/section/145';
	const CC31 =
		'https://www.gov.uk/government/publications/independent-examination-of-charity-accounts-trustees-cc31';
	const AUDIT = 'https://www.legislation.gov.uk/ukpga/2011/25/section/144';
	const INDEPENDENT =
		'The examiner must be independent. That rules out a trustee, an employee, your book-keeper and anyone close to a trustee.';
	const ANSWERS: Record<Outcome, { heading: string; text: string; law: string }> = {
		none: {
			heading: 'Charity law does not ask for an examination or an audit.',
			text: 'You still have to prepare accounts and give a copy to anyone who asks. Registered charities with income over £25,000, and every CIO, must also send them to the Commission.',
			law: EXAMINATION
		},
		examination: {
			heading: 'You must have the accounts independently examined.',
			text: `${INDEPENDENT} You must have good reason to think that they have the ability and experience. The law does not ask for a qualification at this income. You may choose an audit instead.`,
			law: EXAMINATION
		},
		'listed-examiner': {
			heading: 'You must have the accounts independently examined, by a qualified examiner.',
			text: `${INDEPENDENT} They must also be a member of a body that the law lists, or a Fellow of the Association of Charity Independent Examiners, and that body’s rules must allow them to do this work. You may choose an audit instead.`,
			law: EXAMINATION
		},
		audit: {
			heading: 'You must have the accounts audited.',
			text: 'A registered auditor has to do it. An independent examination is not enough.',
			law: AUDIT
		}
	};

	const uid = $props.id();
	let yearEnd = $state('');
	let bandIndex = $state('');
	let assets = $state('');

	const pounds = (amount: number) => `£${amount.toLocaleString('en-GB')}`;

	const tooEarly = $derived(isDate(yearEnd) && yearEnd < EARLIEST_YEAR_END);
	const bands = $derived(isDate(yearEnd) && !tooEarly ? incomeBands(yearEnd) : []);
	const band = $derived(bandIndex === '' ? undefined : bands[Number(bandIndex)]);
	const outcome = $derived.by(() => {
		if (!band || (band.assetsOver !== null && assets === '')) return null;
		return outcomeFor({
			yearEnd,
			income: band.over + 1,
			assets: assets === 'yes' ? Infinity : 0
		});
	});
	const answer = $derived(outcome && ANSWERS[outcome]);

	/** A band stands for other incomes once the limits change, so ask again. */
	function forget() {
		bandIndex = '';
		assets = '';
	}
</script>

<section class="card stack accounts" aria-labelledby="{uid}-heading">
	<h2 id="{uid}-heading">Do this year’s accounts need an examination or an audit?</h2>
	<div class="questions">
		<div class="field">
			<label for="{uid}-end">Last day of the financial year</label>
			<input
				id="{uid}-end"
				type="date"
				disabled={!charity.ready}
				bind:value={yearEnd}
				onchange={forget}
				aria-describedby={tooEarly ? `${uid}-early` : undefined}
			/>
			{#if tooEarly}
				<p class="error" id="{uid}-early">
					This covers years that ended on or after 31 March 2015. Earlier ones had other limits.
				</p>
			{/if}
		</div>
		{#if bands.length > 0}
			<div class="field">
				<label for="{uid}-income">Total income in that year</label>
				<select id="{uid}-income" bind:value={bandIndex} onchange={() => (assets = '')}>
					<option value="">Choose one</option>
					{#each bands as { over, upTo }, index (over)}
						<option value={String(index)}>
							{over === 0
								? `${pounds(upTo!)} or less`
								: upTo === null
									? `Over ${pounds(over)}`
									: `Over ${pounds(over)}, up to ${pounds(upTo)}`}
						</option>
					{/each}
				</select>
			</div>
		{/if}
		{#if band && band.assetsOver !== null}
			<div class="field">
				<label for="{uid}-assets">
					Were total assets, before debts, over {pounds(band.assetsOver)}?
				</label>
				<select id="{uid}-assets" bind:value={assets}>
					<option value="">Choose one</option>
					<option value="yes">Yes</option>
					<option value="no">No</option>
				</select>
			</div>
		{/if}
	</div>
	<div role="status">
		{#if answer}
			<div class="notice stack">
				<h3>{answer.heading}</h3>
				<p>{answer.text}</p>
				<p>
					<strong>Something else may ask for more.</strong> Check your governing document and what your
					funders agreed with you. Some charitable companies need an audit under company law. A charity
					with subsidiaries may have to prepare group accounts, which have limits of their own.
				</p>
				{#if outcome !== 'audit'}
					<p>
						If your governing document is from before March 1992 and says “audit”, an independent
						examination may be enough, unless it names a qualified auditor or accountant.
					</p>
				{/if}
				<p class="hint">
					From the <a href={answer.law}>Charities Act 2011</a> and the Commission’s
					<a href={guidanceHref}>table of limits</a> and
					<a href={CC31}>guide to independent examination</a>{#if yearEnd >= '2026-09-30'}, as
						<a href="https://www.legislation.gov.uk/uksi/2026/427/made">
							changed for years ending on or after 30 September 2026
						</a>. The guide still shows the old limits{:else}, as they stood for years ending before
						30 September 2026{/if}. Not for exempt or NHS charities, or charities also registered in
					Scotland or Northern Ireland.
				</p>
			</div>
		{/if}
	</div>
</section>

<style>
	.accounts {
		margin-top: 1.5rem;
	}

	.questions {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 1rem 1.5rem;
		align-items: start;
	}
</style>
