<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDate } from '#lib/reviews/dates.js';
	import { GOVERNANCE_CODE } from '#lib/rules/topics.js';
	import LayerTag from '#lib/ui/LayerTag.svelte';

	const { data } = $props();
	const definitions = resolve('/guidance/[source]/[anchor]', { source: 'cc3', anchor: 's1-1' });
</script>

<svelte:head><title>Sources and how we label rules – Board toolkit</title></svelte:head>

<div class="stack page">
	<h1>Sources and how we label rules</h1>

	<section class="stack">
		<h2>What the three labels mean</h2>
		<dl>
			<div>
				<dt><LayerTag layer="law" /></dt>
				<dd>
					The Charity Commission’s text says “must”. Its main guidance for trustees, CC3, <a
						href={definitions}
					>
						defines that word
					</a> as a legal or regulatory requirement. Its shorter guides do not define it, so a rule that
					rests on one of them carries a note.
				</dd>
			</div>
			<div>
				<dt><LayerTag layer="good-practice" /></dt>
				<dd>
					The text says “should”. CC3 defines that as good practice the Commission expects. A board
					may do it differently, but it has to be able to explain why.
				</dd>
			</div>
			<div>
				<dt><LayerTag layer="charity" /></dt>
				<dd>
					What the charity set for itself. The governing document belongs here because it is the
					charity’s own, but the trustees must follow it by law and can only change it by the
					correct procedure. Policies and decisions are the board’s to change.
				</dd>
			</div>
		</dl>
		<p>
			The short sentence on each rule is ours. The quotation under it is the Commission’s, and the
			site cannot be built if a quotation differs from the guidance we hold.
		</p>
	</section>

	<section class="stack">
		<h2>What this does not do</h2>
		<ul>
			<li>It covers charities in England and Wales. Scotland and Northern Ireland differ.</li>
			<li>
				It is not legal advice, and it does not cover every rule. It has little on charitable
				companies, land, tax or employment.
			</li>
			<li>
				It does not say whether your accounts need an independent examination or an audit. Those
				limits changed for financial years ending on or after 30 September 2026, so
				<a
					href="https://www.gov.uk/government/publications/charity-accounts/threshold-changes-at-a-glance"
				>
					check them on GOV.UK
				</a>.
			</li>
			<li>
				Suggested review intervals are ours, except the yearly ones for conflicts, money, risk and
				safeguarding.
			</li>
		</ul>
	</section>

	<section class="stack">
		<h2>Guidance we quote</h2>
		<p>
			Copied on {formatDate(data.fetchedOn)} from GOV.UK. It may have changed since, so follow the link
			before an important decision.
		</p>
		<ul class="sources">
			{#each data.sources as source (source.url)}
				<li>
					<a href={source.url}>{source.title}</a>
					<span class="hint">Last updated {formatDate(source.updatedOn)}</span>
				</li>
			{/each}
		</ul>
		<p>
			Contains public sector information licensed under the
			<a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">
				Open Government Licence v3.0
			</a>. The Charity Commission has not endorsed this site.
		</p>
		<p>
			The <a href={GOVERNANCE_CODE.url}>{GOVERNANCE_CODE.title}</a> is a separate, voluntary code. Its
			text may not be reused, so we only point to the principle that fits each topic. That matching is
			ours.
		</p>
		<p>
			The licences of the software and typeface in this site are in
			<a href={resolve('/licences.txt')}>one text file</a>.
		</p>
	</section>

	<section class="stack">
		<h2>Your information</h2>
		<p>
			What you type stays in your browser. The site has no login, no tracking and no server that
			receives it. Do not enter names, casework or criminal record details: nothing here needs them.
		</p>
	</section>
</div>

<style>
	.page {
		gap: 2.25rem;
		max-width: 46rem;
	}

	dl {
		display: grid;
		gap: 0.9rem;
	}

	dl > div {
		display: grid;
		grid-template-columns: 6.5rem minmax(0, 1fr);
		gap: 0.75rem;
	}

	dd {
		margin: 0;
	}

	li + li {
		margin-top: 0.4rem;
	}

	.sources .hint {
		display: block;
	}
</style>
