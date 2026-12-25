<script lang="ts">
	import { page } from '$app/state';
	import FundingTogether from '#lib/collaborate/FundingTogether.svelte';
	import AwardSearch from '#lib/funding/AwardSearch.svelte';
	import Board from '#lib/funding/Board.svelte';
	import {
		matchProgrammes,
		strictestAnswer,
		type MatchCategory,
		type ProgrammeMatch
	} from '#lib/funding/matching.js';
	import { funderFacts, type FunderFacts } from '#lib/place/real/funders.js';
	import { peerAwards, type PeerAwards } from '#lib/funding/peer-awards.js';
	import PeerFunders from '#lib/funding/PeerFunders.svelte';
	import ProgrammeRow from '#lib/funding/ProgrammeRow.svelte';
	import { defaultCountry, usableProject } from '#lib/funding/project.js';
	import ProjectForm from '#lib/funding/ProjectForm.svelte';
	import WebSearch from '#lib/funding/WebSearch.svelte';
	import { day, plural } from '#lib/format.js';
	import { describePeer } from '#lib/partners/compare.js';
	import { withoutFunding } from '#lib/workspace/address.js';
	import { workspace } from '#lib/workspace/workspace.svelte.js';

	let { data } = $props();

	const tab = $derived(page.url.searchParams.get('tab') ?? 'programmes');
	const tabLink = (name: string) => {
		const query = withoutFunding(page.url.search);
		if (name !== 'programmes') query.set('tab', name);
		return `/${query.size ? `?${query}` : ''}`;
	};
	const TABS = $derived([
		{ id: 'programmes', label: 'Programmes' },
		...(data.awardsHeld || tab === 'awards' ? [{ id: 'awards', label: 'Past awards' }] : []),
		{
			id: 'board',
			label: `Your board${workspace.board.length ? ` (${workspace.board.length})` : ''}`
		}
	]);

	const now = $derived(new Date(data.now));
	const focus = $derived(workspace.result?.focus ?? null);
	const purpose = $derived(data.filters.q || focus?.description || '');
	const origin = $derived(workspace.result?.origin ?? null);
	const country = $derived(defaultCountry(data.filters.country, origin?.country));
	const saved = $derived(usableProject(workspace.project, now));
	const project = $derived({
		...saved,
		description: purpose.slice(0, 2000),
		country: saved.country ?? country,
		place: origin && { district: origin.adminDistrict ?? null, region: origin.region ?? null },
		annualIncome: saved.annualIncome ?? focus?.income ?? null
	});

	let awards = $state.raw<PeerAwards | null>(null);
	$effect(() => {
		const { result, shortlist } = workspace;
		const peers = [
			...new Map([...(result?.peers ?? []), ...shortlist].map((p) => [p.id, p])).values()
		];
		let current = true;
		if (!peers.length) awards = null;
		else
			peerAwards(peers, result?.focus ?? null).then((found) => {
				if (current) awards = found;
			});
		return () => {
			current = false;
		};
	});

	/** Each funder's usual award. The page works without it, so a failure only drops the prompt. */
	let facts = $state.raw<Map<string, FunderFacts>>();
	$effect(() => {
		if (project.amount !== null && !facts)
			funderFacts().then(
				(found) => (facts = found),
				() => {}
			);
	});

	const outcome = $derived.by((): { matches: ProgrammeMatch[]; error: string } => {
		try {
			return {
				matches: matchProgrammes(data.programmes, project, now, awards?.funders, facts),
				error: ''
			};
		} catch (error) {
			return { matches: [], error: (error as Error).message };
		}
	});
	const GROUPS: { id: MatchCategory; title: string; hint: string }[] = [
		{
			id: 'shortlist',
			title: 'Could fit',
			hint: 'Every rule we could check fits. Read the funder’s page before you apply.'
		},
		{
			id: 'check',
			title: 'To check',
			hint: 'Nothing rules these out yet, but at least one rule needs a person to check it.'
		},
		{
			id: 'unlikely',
			title: 'Probably not',
			hint: 'These seem to break a rule, or did when we last read it. Check before you spend time on them.'
		},
		{
			id: 'not-fit',
			title: 'Ruled out',
			hint: 'These are closed or break a rule we read recently.'
		}
	];
	const groups = $derived(
		GROUPS.map((g) => ({ ...g, matches: outcome.matches.filter((m) => m.category === g.id) }))
	);
	const strictest = $derived(strictestAnswer(outcome.matches));
	const stale = $derived(outcome.matches.filter((m) => m.currentStatus === 'needs-review'));
	const lastRead = $derived(
		stale
			.map((m) => m.programme.reviewedAt)
			.sort()
			.at(-1) ?? ''
	);
	const staleNote = $derived(
		stale.length === 1
			? `It was last read on ${day(lastRead)}, and funders open and close often. So it is not confirmed as open.`
			: `They were last read on ${day(lastRead)} or earlier, and funders open and close often. So ${stale.length === outcome.matches.length ? 'nothing here' : 'none of them'} is confirmed as open.`
	);
	const you = $derived({
		name: focus?.name ?? 'Your charity',
		purpose,
		income: project.annualIncome
	});
	const partners = $derived(
		workspace.shortlist.map((p) => ({
			id: p.id,
			name: p.name,
			purpose: describePeer(p),
			income: p.income
		}))
	);
</script>

<svelte:head><title>Funding | Place, Partnerships &amp; Funding</title></svelte:head>

{#if data.searched || tab !== 'programmes'}
	<h1>Rule out the wrong funders first</h1>
	<p class="lead">
		We compare what you need funded with each programme’s published rules, show which rule fails,
		and leave the rest for you to verify.
	</p>
{/if}

<nav class="tabs" aria-label="Funding">
	{#each TABS as item (item.id)}
		<a href={tabLink(item.id)} aria-current={tab === item.id ? 'page' : undefined}>{item.label}</a>
	{/each}
</nav>

{#if tab === 'board'}
	{#if workspace.ready}<Board programmes={data.programmes} />{:else}<p class="muted">
			Opening your board…
		</p>{/if}
{:else if tab === 'awards' && data.awards}
	<AwardSearch {...data.awards} />
{:else}
	<div class="columns">
		<div class="side"><ProjectForm registerIncome={focus?.income ?? null} {country} /></div>
		<div class="results">
			{#if outcome.error}
				<p class="notice" role="alert">{outcome.error}</p>
			{:else}
				<p class="summary" aria-live="polite">
					{plural(outcome.matches.length, 'programme')} in our list:
					{#each groups as group, i (group.id)}
						{i ? ', ' : ''}<strong>{group.matches.length}</strong>
						{group.title.toLowerCase()}{/each}.
					{#if strictest}
						The answer that removes the most is “{strictest.answer}”: {strictest.removed}.
						{strictest.alone
							? `Nothing else rules out ${strictest.alone} of them.`
							: 'Something else rules out each of them too.'}
					{/if}
				</p>
				{#if stale.length}
					<p class="notice">
						<strong>
							{stale.length === outcome.matches.length
								? 'All these rules need'
								: `${plural(stale.length, 'programme')} below ${stale.length === 1 ? 'needs' : 'need'}`}
							a fresh check.
						</strong>
						{staleNote}
					</p>
				{/if}
				{#each groups as group (group.id)}
					{#if group.matches.length}
						<details open={group.id === 'shortlist' || group.id === 'check'}>
							<summary>
								<h2>{group.title} <span class="muted">({group.matches.length})</span></h2>
							</summary>
							<p class="muted">{group.hint}</p>
							<div class="rows">
								{#each group.matches as match (match.programme.id)}<ProgrammeRow {match} />{/each}
							</div>
						</details>
					{/if}
				{/each}
			{/if}
			<WebSearch
				available={data.webSearchAvailable}
				programmes={data.programmes}
				input={{
					purpose: project.description,
					country: project.country,
					area: (focus?.area ?? origin?.adminDistrict ?? '').slice(0, 120),
					amount: project.amount
				}}
			/>
			{#if awards}<PeerFunders {awards} />{/if}
			{#if partners.length}
				<FundingTogether
					programmes={data.programmes}
					{now}
					country={project.country}
					{you}
					{partners}
					history={awards?.funders ?? []}
				/>
			{/if}
		</div>
	</div>
{/if}

<style>
	.lead {
		max-width: 68ch;
		margin: 0.4rem 0 1rem;
		color: var(--ink-2);
	}
	.tabs {
		margin-bottom: 1.1rem;
	}
	.columns {
		display: grid;
		grid-template-columns: 17rem minmax(0, 1fr);
		gap: 1.5rem;
		align-items: start;
	}
	.side {
		position: sticky;
		top: 1rem;
	}
	.results {
		display: grid;
		gap: 1.25rem;
	}
	.summary {
		margin: 0;
	}
	summary {
		cursor: pointer;
	}
	summary h2 {
		display: inline;
		font-size: 1.3rem;
	}
	details > p {
		margin: 0.25rem 0 0.7rem;
		font-size: var(--text-sm);
	}
	.rows {
		display: grid;
		gap: 0.7rem;
	}
	@media (max-width: 900px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
		}
		.side {
			position: static;
		}
	}
</style>
