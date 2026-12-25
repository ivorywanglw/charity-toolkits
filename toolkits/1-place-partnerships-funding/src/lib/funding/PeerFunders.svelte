<script lang="ts">
	/** Funders that have given to similar charities. A record of the past, not an open door. */
	import { money, plural } from '#lib/format.js';
	import type { PeerAwards } from './peer-awards.ts';

	let { awards }: { awards: PeerAwards } = $props();
	let all = $state(false);
	const shown = $derived(all ? awards.funders : awards.funders.slice(0, 6));
</script>

<section aria-labelledby="peer-title">
	<h2 id="peer-title">Who has funded similar charities</h2>
	<p class="muted">
		Awards in the last five years to charities like yours, from 360Giving. A past award does not
		show that a funder is open now, or that you would be eligible.
	</p>
	{#if awards.funders.length}
		<p class="muted">
			{awards.peersWithAwards} of the {plural(awards.peersChecked, 'charity', 'charities')} we checked
			{awards.peersWithAwards === 1 ? 'has' : 'have'} a published award. Our copy covers the UK, but only
			funders that publish.
		</p>
		<ul class="card">
			{#each shown as funder (funder.funderId)}
				<li>
					<details>
						<summary>
							<strong>{funder.funderName}</strong>
							<span class="muted">
								{plural(funder.peerCount, 'similar charity', 'similar charities')},
								{plural(funder.grants, 'grant')}, last in {funder.lastYear}
							</span>
							{#if funder.fundedYou}<span class="tag accent">Has funded you</span>{/if}
							{#if funder.caution}<span class="tag warn">Check first</span>{/if}
						</summary>
						{#if funder.caution}<p class="caution">{funder.caution}</p>{/if}
						<ul>
							{#each funder.evidence as award}
								<li>
									{award.recipientName}: {plural(award.grants, 'grant')} worth {money(
										award.amountGbp
									)}, last in {award.lastYear}
								</li>
							{/each}
						</ul>
					</details>
				</li>
			{/each}
		</ul>
		{#if awards.funders.length > 6}
			<button type="button" class="linkish" onclick={() => (all = !all)}>
				{all ? 'Show fewer' : `Show all ${awards.funders.length} funders`}
			</button>
		{/if}
	{:else if awards.peersChecked}
		<p>
			We hold no published award for the {plural(awards.peersChecked, 'charity', 'charities')} we checked.
			Many funders do not publish, so this does not mean they were never funded.
		</p>
	{:else}
		<p>We can only look up past awards for charities with a registered number.</p>
	{/if}
	{#if awards.failed}
		<p class="muted">
			Records for {plural(awards.failed, 'charity', 'charities')} could not be read.
		</p>
	{/if}
</section>

<style>
	section {
		display: grid;
		gap: 0.5rem;
	}
	h2 {
		font-size: 1.3rem;
	}
	p {
		margin: 0;
		font-size: var(--text-sm);
	}
	.card {
		list-style: none;
		margin: 0;
		padding: 0.3rem 1.1rem;
	}
	.card > li + li {
		border-top: 1px solid var(--line);
	}
	summary {
		cursor: pointer;
		padding: 0.6rem 0;
		font-size: var(--text-sm);
	}
	.caution {
		margin-bottom: 0.4rem;
	}
	details ul {
		margin: 0 0 0.7rem;
		font-size: var(--text-sm);
	}
	.linkish {
		justify-self: start;
	}
</style>
