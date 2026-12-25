<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountsCheck from '#lib/accounts/AccountsCheck.svelte';
	import { charity } from '#lib/charity/store.svelte.js';
	import { KIND_LABELS } from '#lib/charity/types.js';
	import { CONDITION_TEXT, reach } from '#lib/rules/applies.js';
	import { DUTIES, GOVERNANCE_CODE, topicById } from '#lib/rules/topics.js';
	import type { PublishedRule } from '#lib/rules/types.js';
	import { formatDate } from '#lib/reviews/dates.js';
	import { reviewBy, reviewStatus } from '#lib/reviews/status.js';
	import ItemDialog from '#lib/ui/ItemDialog.svelte';
	import { LAYERS } from '#lib/ui/layers.js';
	import { lowerFirst } from '#lib/ui/text.js';
	import Location from '#lib/ui/Location.svelte';
	import StatusTag from '#lib/ui/StatusTag.svelte';

	const { data } = $props();

	let dialog: ItemDialog;

	const topic = $derived(topicById.get(data.topicId)!);
	const duty = $derived(DUTIES.find((duty) => duty.number === topic.duty)!);
	const own = $derived(
		charity.data.items.filter((item) => item.topicId === topic.id && item.kind !== 'resource')
	);
	const principles = $derived(
		topic.codePrinciples
			.map((number) => `principle ${number} (${GOVERNANCE_CODE.principles[number - 1]})`)
			.join(' and ')
	);
	/** Shows where we cut a sentence, so that a part is not read as the whole. */
	function quoted(rule: PublishedRule): string {
		const [lead, item] = rule.quote;
		if (item !== undefined) return `${lead} … ${item}`;
		const start = /^[a-z]/.test(lead) ? '… ' : '';
		return `${start}${lead}${/[.:]$/.test(lead) ? '' : ' …'}`;
	}
</script>

<svelte:head><title>{topic.title} – Board toolkit</title></svelte:head>

{#snippet ruleList(layer: 'law' | 'good-practice')}
	<section class="layer {layer}" aria-labelledby="{layer}-heading">
		<h2 id="{layer}-heading">{LAYERS[layer].heading}</h2>
		<ul class="rules">
			{#each topic.rules.filter((rule) => rule.layer === layer) as rule (rule.id)}
				{const citation = $derived(data.citations[rule.section]!)}
				{const applies = $derived(reach(rule.condition, charity.data.profile))}
				<li class={{ off: applies === 'does-not-apply' }}>
					<p class="plain">{rule.plain}</p>
					{#if rule.condition}
						<p class="condition">
							{CONDITION_TEXT[rule.condition]}.
							{#if applies === 'does-not-apply'}
								<strong>From what you told us, this is not your charity.</strong>
							{:else if applies === 'depends'}
								<a class="no-print" href={resolve('/charity')}>
									Tell us about your charity to check
								</a>
							{/if}
						</p>
					{/if}
					{#if rule.caution}<p class="caution">{rule.caution}</p>{/if}
					<figure>
						<blockquote>{quoted(rule)}</blockquote>
						<figcaption>
							{citation.sourceTitle},
							<a
								href={resolve('/guidance/[source]/[anchor]', {
									source: citation.source,
									anchor: citation.anchor
								})}
							>
								{citation.heading}
							</a>
						</figcaption>
					</figure>
				</li>
			{/each}
		</ul>
		{#if layer === 'good-practice' && topic.codePrinciples.length > 0}
			<p class="code">
				The voluntary <a href={GOVERNANCE_CODE.url}>{GOVERNANCE_CODE.title}</a> also covers this,
				under
				{principles}. It asks charities to apply each principle or explain why not.
			</p>
		{/if}
	</section>
{/snippet}

<div class="head stack">
	<p class="no-print"><a href={resolve('/')}>All topics</a></p>
	<h1>{topic.title}</h1>
	<p class="hint">Part of duty {duty.number}: {lowerFirst(duty.title)}.</p>
</div>

<div class="columns">
	{@render ruleList('law')}
	{@render ruleList('good-practice')}

	<section class="layer charity" aria-labelledby="charity-heading">
		<h2 id="charity-heading">{LAYERS.charity.heading}</h2>
		<div>
			<h3>Left to the board</h3>
			<ul class="choices">
				{#each topic.boardDecides as choice (choice)}<li>{choice}</li>{/each}
			</ul>
		</div>
		<div class="stack">
			<h3>What your charity has set</h3>
			{#each own as item (item.id)}
				{const due = $derived(reviewBy(item))}
				<article>
					<p class="plain">{item.title}</p>
					{#if item.says}<p>{item.says}</p>{/if}
					<p class="hint">
						{KIND_LABELS[item.kind]}{item.kind === 'governing-document'
							? ': by law, the trustees must follow it.'
							: ': the board can change it.'}
						{#if item.ownerRole}Kept by: {item.ownerRole}.{/if}
						<Location location={item.location} />
					</p>
					<p>
						<StatusTag status={reviewStatus(item, charity.today)} />
						{#if due}<span class="hint">Review by {formatDate(due)}</span>{/if}
					</p>
					{#if item.lastReviewedOn && item.lastReviewedOn < data.guidanceUpdatedOn}
						<p class="hint">
							The Commission updated a page quoted here on {formatDate(data.guidanceUpdatedOn)},
							after your last review.
						</p>
					{/if}
					<button class="button small no-print" onclick={() => dialog.edit(item)}>
						Change<span class="visually-hidden"> {item.title}</span>
					</button>
				</article>
			{:else}
				{#if charity.ready}
					<p>
						Nothing recorded yet. Charities often have: {topic.usualDocuments
							.map(lowerFirst)
							.join(', ')}.
					</p>
				{/if}
			{/each}
			<div class="no-print">
				<button
					class="button primary"
					disabled={!charity.ready}
					onclick={() => dialog.add(topic.id)}
				>
					Add yours
				</button>
			</div>
		</div>
	</section>
</div>

{#if topic.id === 'reporting'}
	<AccountsCheck
		guidanceHref={resolve('/guidance/[source]/[anchor]', {
			source: 'accounts-limits',
			anchor: 'intro'
		})}
	/>
{/if}

<div class="no-print foot">
	<button class="button" onclick={() => window.print()}>Print this for a meeting</button>
</div>

<p class="print-only hint">
	Printed {formatDate(charity.today)}. For charities in England and Wales. This is guidance, not
	legal advice. Contains public sector information licensed under the Open Government Licence v3.0.
</p>

<ItemDialog bind:this={dialog} />

<style>
	.head {
		margin-bottom: 1.5rem;
		gap: 0.5rem;
	}

	.columns {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 1.25rem;
		align-items: start;
	}

	.layer {
		display: grid;
		gap: 1.1rem;
		padding: 1.1rem 1.25rem 1.4rem;
		border-top: 5px solid var(--law);
		border-radius: 0 0 var(--radius-card) var(--radius-card);
		background: var(--surface);
		box-shadow: var(--shadow-card);
	}

	.layer.good-practice {
		border-color: var(--practice);
	}

	.layer.charity {
		border-color: var(--own);
	}

	.rules {
		display: grid;
		gap: 1.4rem;
		padding: 0;
		list-style: none;
	}

	.rules > li {
		display: grid;
		gap: 0.45rem;
	}

	.off .plain {
		color: var(--ink-2);
		text-decoration: line-through;
	}

	.plain {
		font-size: 1.125rem;
		font-weight: 600;
		line-height: 1.35;
	}

	.condition,
	.caution,
	.code {
		font-size: 0.9375rem;
	}

	.caution {
		padding: 0.5rem 0.7rem;
		border: 1px solid var(--warn);
		border-radius: var(--radius);
		background: var(--warn-soft);
	}

	figure {
		color: var(--ink-2);
		font-size: 0.9375rem;
	}

	blockquote::before {
		content: '“';
	}

	blockquote::after {
		content: '”';
	}

	figcaption {
		margin-top: 0.2rem;
	}

	.code {
		padding-top: 1rem;
		border-top: 1px solid var(--line);
		color: var(--ink-2);
	}

	.choices {
		margin-top: 0.4rem;
	}

	article {
		display: grid;
		gap: 0.4rem;
		justify-items: start;
		padding-top: 0.9rem;
		border-top: 1px solid var(--line);
	}

	.foot {
		margin-top: 1.5rem;
	}

	@media (max-width: 62rem) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media print {
		.columns {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 0.8rem;
		}

		.layer {
			padding: 0.6rem 0 0;
			box-shadow: none;
		}
	}
</style>
