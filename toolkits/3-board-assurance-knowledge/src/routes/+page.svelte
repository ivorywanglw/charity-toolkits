<script lang="ts">
	import { resolve } from '$app/paths';
	import { charity } from '#lib/charity/store.svelte.js';
	import {
		createIndex,
		rank,
		searchGuidance,
		searchTerms,
		unknownWords,
		type SearchEntry,
		type SearchIndex
	} from '#lib/guidance/search.js';
	import { CONDITION_TEXT, reach } from '#lib/rules/applies.js';
	import { TOPICS } from '#lib/rules/topics.js';
	import type { Layer, Topic } from '#lib/rules/types.js';
	import { reviewStatus } from '#lib/reviews/status.js';
	import LayerTag from '#lib/ui/LayerTag.svelte';
	import { lowerFirst } from '#lib/ui/text.js';
	import { LAYERS } from '#lib/ui/layers.js';

	const LAYER_ORDER: Layer[] = ['law', 'good-practice', 'charity'];

	const topicIndex = createIndex(
		TOPICS.map((topic) => ({ topic, title: topic.title, text: searchText(topic) }))
	);

	let query = $state('');
	let sections = $state.raw<SearchIndex<SearchEntry> | null>(null);
	let searchFailed = $state(false);

	const terms = $derived(searchTerms(query));
	const matches = $derived(rank(topicIndex, query, 0.5).map(({ topic }) => topic));
	/** Every topic stays in view when none matches, so a failed search is never a dead end. */
	const topics = $derived(matches.length > 0 ? matches : TOPICS);
	const hits = $derived(sections ? searchGuidance(sections, query) : []);
	const unknown = $derived(sections ? unknownWords(sections, query) : []);
	const attention = $derived(
		charity.data.items.filter((item) =>
			['overdue', 'never-reviewed'].includes(reviewStatus(item, charity.today))
		).length
	);

	// Also covers words typed before the page had started.
	$effect(() => {
		if (terms.length > 0) loadSections();
	});

	function searchText(topic: Topic): string {
		return [
			...topic.situations,
			...topic.alsoCalled,
			...topic.boardDecides,
			...topic.usualDocuments,
			...topic.rules.map((rule) => rule.plain)
		].join(' ');
	}

	function visibleRules(topic: Topic, layer: Layer) {
		return topic.rules.filter(
			(rule) =>
				rule.layer === layer && reach(rule.condition, charity.data.profile) !== 'does-not-apply'
		);
	}

	const ownItems = (topic: Topic) =>
		charity.data.items.filter((item) => item.topicId === topic.id && item.kind !== 'resource');

	/** The guidance text is only fetched once somebody starts to search. */
	async function loadSections() {
		if (sections) return;
		try {
			const response = await fetch(resolve('/guidance/search.json'));
			if (!response.ok) throw new Error(response.statusText);
			sections = createIndex<SearchEntry>(await response.json());
			searchFailed = false;
		} catch {
			searchFailed = true;
		}
	}

	function guidancePath(id: string) {
		const [source, anchor] = id.split('#') as [string, string];
		return resolve('/guidance/[source]/[anchor]', { source, anchor });
	}
</script>

<svelte:head>
	<title>What must we do, and what can we decide? – Board toolkit</title>
	<meta
		name="description"
		content="Shows charity trustees in England and Wales what the law requires, what good practice expects and what their own board has decided."
	/>
</svelte:head>

<div class="intro stack">
	<h1>What must we do, and what can we decide?</h1>
	<p class="lede">
		Each topic sets the law beside good practice and your charity’s own rules, with the regulator’s
		words behind every line.
	</p>
	<div class="field search">
		<label for="search">What are you dealing with?</label>
		<input
			id="search"
			type="search"
			placeholder="pay a trustee"
			autocomplete="off"
			bind:value={query}
			onfocus={loadSections}
		/>
	</div>
	{#if attention > 0}
		<p class="notice warn">
			{attention === 1 ? '1 of your documents needs' : `${attention} of your documents need`} a review.
			<a href={resolve('/reviews')}>See which</a>
		</p>
	{/if}
</div>

<p class="visually-hidden" role="status">
	{#if terms.length > 0}{matches.length} topics and {hits.length} guidance sections match.{/if}
</p>

{#if terms.length > 0 && matches.length === 0}
	<p class="notice">No topic matches “{query}”, so here are all of them.</p>
{/if}

<div class="matrix" role="table" aria-label="Rules by topic">
	<div class="row head" role="row">
		<span role="columnheader" class="corner"><span class="visually-hidden">Topic</span></span>
		{#each LAYER_ORDER as layer (layer)}
			<div role="columnheader" class="column {layer}">
				<LayerTag {layer} />
				<p>{LAYERS[layer].meaning}</p>
			</div>
		{/each}
	</div>

	{#each topics as topic (topic.id)}
		{const own = $derived(ownItems(topic))}
		<div class="row" role="row">
			<div role="rowheader" class="topic">
				<h2><a href={resolve('/rules/[topic]', { topic: topic.id })}>{topic.title}</a></h2>
				<p class="hint">{topic.situations[0]}</p>
			</div>
			{#each ['law', 'good-practice'] as const as layer (layer)}
				<div role="cell" class="cell {layer}">
					<span class="in-cell"><LayerTag {layer} /></span>
					<ul>
						{#each visibleRules(topic, layer) as rule (rule.id)}
							<li>
								{rule.plain}
								{#if rule.condition && reach(rule.condition, charity.data.profile) === 'depends'}
									<span class="hint">{CONDITION_TEXT[rule.condition]}.</span>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/each}
			<div role="cell" class="cell charity">
				<span class="in-cell"><LayerTag layer="charity" /></span>
				{#if own.length > 0}
					<ul>
						{#each own as item (item.id)}
							<li>
								<strong>{item.title}</strong>{#if item.says}. {item.says}{/if}
							</li>
						{/each}
					</ul>
				{:else}
					<p class="hint">Up to the board: {lowerFirst(topic.boardDecides[0]!)}.</p>
				{/if}
			</div>
		</div>
	{/each}
</div>

{#if terms.length > 0}
	<section class="hits stack" aria-labelledby="hits-heading">
		<h2 id="hits-heading">In the Charity Commission’s guidance</h2>
		{#if searchFailed}
			<p class="error">The guidance could not be loaded. Check your connection and type again.</p>
		{:else if sections === null}
			<p>Loading the guidance…</p>
		{:else if hits.length === 0}
			<p>
				Nothing in the guidance we hold matches “{query}”. Try fewer words, or ask your chair or the
				<a href="https://www.gov.uk/government/organisations/charity-commission">
					Charity Commission
				</a>.
			</p>
		{:else}
			{#if unknown.length > 0}
				<p class="hint">
					Nothing we hold mentions {unknown.map((word) => `“${word}”`).join(' or ')}, so this may
					not answer your question.
				</p>
			{/if}
			<ul class="hit-list">
				{#each hits as hit (hit.id)}
					<li>
						<a href={guidancePath(hit.id)}>{hit.title}</a>
						<p>{hit.snippet}</p>
						<p class="hint">{hit.source}</p>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
	.intro {
		margin-bottom: 2rem;
	}

	.search {
		max-width: 34rem;
	}

	.search input {
		min-height: 3.25rem;
		border-width: 2px;
		border-color: var(--ink);
		font-size: 1.1875rem;
	}

	.matrix {
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
	}

	.row {
		display: grid;
		grid-template-columns: 13rem repeat(3, minmax(0, 1fr));
		border-top: 1px solid var(--line);
	}

	.row > * {
		padding: 1rem;
	}

	.head {
		position: sticky;
		top: 0;
		z-index: 1;
		border-top: 0;
		border-bottom: 1px solid var(--line-strong);
		border-radius: var(--radius) var(--radius) 0 0;
		background: var(--surface);
		font-size: 0.9375rem;
		line-height: 1.35;
	}

	.head > * {
		padding-block: 0.7rem;
	}

	.column p {
		margin-top: 0.35rem;
		color: var(--ink-2);
	}

	.topic h2 {
		font-size: 1.125rem;
	}

	.topic a {
		color: var(--ink);
	}

	.topic .hint {
		margin-top: 0.35rem;
	}

	.cell ul {
		display: grid;
		gap: 0.45rem;
		padding-left: 1rem;
	}

	.cell.law li::marker {
		color: var(--law);
	}

	.cell.good-practice li::marker {
		color: var(--practice);
	}

	.cell.charity {
		border-radius: 0 0 var(--radius) 0;
		background: color-mix(in srgb, var(--own-soft) 45%, var(--surface));
	}

	.in-cell {
		display: none;
	}

	.hits {
		margin-top: 2.5rem;
	}

	.hit-list {
		display: grid;
		gap: 1.1rem;
		max-width: 46rem;
		padding: 0;
		list-style: none;
	}

	.hit-list a {
		font-weight: 650;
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
			padding: 1rem 0;
		}

		.row > * {
			padding-block: 0.4rem;
		}

		.cell.charity {
			background: none;
		}

		.in-cell {
			display: block;
			margin-bottom: 0.3rem;
		}

		.topic h2 {
			font-size: 1.3125rem;
		}
	}
</style>
