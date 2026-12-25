<script lang="ts">
	import { day } from '../format.ts';
	import type { FunderHistory } from '../funding/peer-awards.ts';
	import type { Opportunity } from '../funding/opportunities.ts';
	import type { Country } from '../funding/programme-conditions.ts';
	import { fundingTogether, type PairMember } from './funding.ts';

	let {
		programmes,
		now,
		country,
		you,
		partners,
		history
	}: {
		programmes: Opportunity[];
		now: Date;
		country: Country;
		you: PairMember;
		partners: (PairMember & { id: string })[];
		history: FunderHistory[];
	} = $props();

	let partnerId = $state('');
	let youLead = $state(true);
	let all = $state(false);
	const partner = $derived(partners.find((p) => p.id === partnerId) ?? partners[0]);
	const result = $derived(
		fundingTogether(programmes, youLead ? you : partner, youLead ? partner : you, now, country)
	);
	const known = $derived(
		history
			.map((funder) => ({
				funder,
				partner: funder.evidence.some((e) => e.recipientId === partner.id)
			}))
			.filter((row) => row.partner || row.funder.fundedYou)
	);
	const shown = $derived(all ? result.eligible : result.eligible.slice(0, 5));
	const MARK = { pass: '✓', fail: '✕', unknown: '?' } as const;
	const SAY = { pass: 'Fits', fail: 'Does not fit', unknown: 'To check' } as const;
	const LEVEL = { 0: 'none', 0.5: 'some', 1: 'strong' } as const;
</script>

<section aria-labelledby="together-title">
	<h2 id="together-title">Applying with a partner</h2>
	<p class="muted">
		Income limits usually apply to the lead applicant, so who leads can change what you can apply
		for.
	</p>
	<div class="pair">
		<label class="field">
			Partner from your shortlist
			<select value={partner.id} onchange={(e) => (partnerId = e.currentTarget.value)}>
				{#each partners as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
			</select>
		</label>
		<fieldset>
			<legend>Who leads</legend>
			<label><input type="radio" bind:group={youLead} value={true} /> {you.name}</label>
			<label><input type="radio" bind:group={youLead} value={false} /> {partner.name}</label>
		</fieldset>
	</div>

	{#if known.length}
		<ul class="known">
			{#each known as row (row.funder.funderId)}
				<li>
					<strong>{row.funder.funderName}</strong> has funded
					{row.partner && row.funder.fundedYou
						? 'both of you'
						: row.partner
							? partner.name
							: you.name}
					before.
				</li>
			{/each}
		</ul>
	{/if}

	{#if !result.eligible.length}<p>
			None of the programmes in our list would fit with this lead.
		</p>{/if}
	<ul class="programmes">
		{#each shown as row (row.programme.id)}
			<li class="card">
				<a href={row.programme.sourceUrl} target="_blank" rel="noreferrer">{row.programme.title}</a>
				<p class="muted">
					{row.programme.funderName ?? row.programme.funderId} · {row.programme.amount}
				</p>
				<ul class="gate">
					{#each row.gate as check}
						<li class={check.status}>
							<span aria-hidden="true">{MARK[check.status]}</span>
							<span class="sr-only">{SAY[check.status]}:</span>
							<span><strong>{check.label}.</strong> {check.detail}</span>
						</li>
					{/each}
				</ul>
				<p class="muted">
					Overlap between the programme text and both charities’ descriptions:
					{row.align.parts.map((p) => `${p.label.toLowerCase()} ${LEVEL[p.value]}`).join(', ')}.
				</p>
			</li>
		{/each}
	</ul>
	{#if result.eligible.length > 5}
		<button type="button" class="linkish" onclick={() => (all = !all)}>
			{all ? 'Show five' : `Show all ${result.eligible.length}`}
		</button>
	{/if}
	{#if result.excluded.length}
		<details>
			<summary>{result.excluded.length} ruled out</summary>
			<ul>
				{#each result.excluded as row (row.programme.id)}
					<li>
						<a href={row.programme.sourceUrl} target="_blank" rel="noreferrer">
							{row.programme.title}
						</a>
						(rules last read {day(row.programme.reviewedAt)}):
						{row.gate
							.filter((g) => g.status === 'fail')
							.map((g) => g.detail)
							.join(' ')}
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</section>

<style>
	section {
		display: grid;
		gap: 0.7rem;
	}
	h2 {
		font-size: 1.3rem;
	}
	p {
		margin: 0;
		font-size: var(--text-sm);
	}
	.pair {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem 1.5rem;
	}
	.pair .field {
		min-width: min(18rem, 100%);
	}
	fieldset {
		border: 0;
		margin: 0;
		padding: 0;
		font-size: var(--text-sm);
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem 1rem;
		align-items: center;
	}
	legend {
		font-size: var(--text-sm);
		font-weight: 500;
		color: var(--ink-2);
	}
	.known,
	.programmes,
	.gate {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.6rem;
	}
	.known {
		gap: 0.2rem;
		font-size: var(--text-sm);
	}
	.programmes > li {
		display: grid;
		gap: 0.4rem;
	}
	.programmes a {
		font-weight: 600;
	}
	.gate {
		gap: 0.2rem;
		font-size: var(--text-sm);
	}
	.gate li {
		display: grid;
		grid-template-columns: 1.1rem 1fr;
	}
	.gate .pass > :first-child {
		color: var(--ink);
	}
	details {
		font-size: var(--text-sm);
	}
	summary {
		cursor: pointer;
		font-weight: 600;
	}
	.linkish {
		justify-self: start;
	}
</style>
