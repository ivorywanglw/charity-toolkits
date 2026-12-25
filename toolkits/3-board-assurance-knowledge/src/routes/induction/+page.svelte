<script lang="ts">
	import { resolve } from '$app/paths';
	import { exampleCharity } from '#lib/charity/example.js';
	import { charity } from '#lib/charity/store.svelte.js';
	import { BEFORE_START, FIRST_STEPS, ROLES, type Role } from '#lib/induction/content.js';
	import { buildInductionPage, MAX_ITEMS } from '#lib/induction/page.js';
	import { formatDate } from '#lib/reviews/dates.js';
	import { DUTIES } from '#lib/rules/topics.js';
	import LayerTag from '#lib/ui/LayerTag.svelte';

	const uid = $props.id();
	let role = $state<Role>('trustee');

	const profile = $derived(charity.data.profile);
	const sheet = $derived(buildInductionPage(charity.data, charity.today));
	const extra = $derived(ROLES[role]);
	const overdue = $derived(sheet.items.filter((entry) => entry.overdue).length);

	function guidancePath(id: string) {
		const [source, anchor] = id.split('#') as [string, string];
		return resolve('/guidance/[source]/[anchor]', { source, anchor });
	}
</script>

<svelte:head><title>Induction page – Board toolkit</title></svelte:head>

<div class="no-print stack intro">
	<h1>One page for a new trustee</h1>
	<p class="lede">
		The six duties, your charity’s own rules and the first things to do, on one side of A4. Write
		names in by hand after you print it.
	</p>
	<div class="controls">
		<div class="field">
			<label for="{uid}-role">Who is it for?</label>
			<select id="{uid}-role" disabled={!charity.ready} bind:value={role}>
				{#each Object.entries(ROLES) as [id, { label }] (id)}
					<option value={id as Role}>{label}</option>
				{/each}
			</select>
		</div>
		<button class="button primary" disabled={!charity.ready} onclick={() => window.print()}>
			Print the page
		</button>
	</div>
	{#if charity.ready && sheet.items.length === 0}
		<div class="notice stack">
			<p>
				The middle of the page is empty until you <a href={resolve('/reviews')}>
					add your charity’s documents
				</a>.
			</p>
			{#if !charity.hasContent}
				<div>
					<button class="button" onclick={() => charity.replace(exampleCharity(charity.today))}>
						Show me an example charity
					</button>
				</div>
			{/if}
		</div>
	{/if}
	{#if overdue > 0}
		<p class="notice warn">
			{overdue === 1 ? '1 document on this page is' : `${overdue} documents on this page are`} overdue
			for review. <a href={resolve('/reviews')}>Check before you hand it over</a>
		</p>
	{/if}
	{#if sheet.leftOut.length > 0}
		<p class="notice warn">
			Only {MAX_ITEMS} entries fit. Left out: {sheet.leftOut.join(', ')}. To choose, open an entry
			and untick “Show it on the induction page”.
		</p>
	{/if}
</div>

<article class={{ sheet: true, dense: sheet.dense }} aria-label="Induction page">
	<header>
		<h2>Welcome to the board{profile.name ? ` of ${profile.name}` : ''}</h2>
		<p>For: <span class="blank"></span> joining as {extra.label.toLowerCase()}</p>
		{#if profile.purposes}<p class="purposes">{profile.purposes}</p>{/if}
	</header>

	<div class="split">
		<section>
			<h3>Your six legal duties <LayerTag layer="law" /></h3>
			<ol>
				{#each DUTIES as duty (duty.number)}
					<li><a href={guidancePath(duty.section)}>{duty.title}</a></li>
				{/each}
			</ol>
			<p>All trustees share these equally, whatever their title.</p>
			{#if extra.heading}
				<h3 class="role">{extra.heading}</h3>
				<ul>
					{#each extra.lines as line (line.text)}
						<li><a href={guidancePath(line.section)}>{line.text}</a></li>
					{/each}
				</ul>
			{/if}
		</section>
		<section>
			<h3>Before you start</h3>
			<ul class="ticks">
				<li><a href={guidancePath(BEFORE_START.section)}>{BEFORE_START.text}</a></li>
			</ul>
			<h3 class="later">In your first three months</h3>
			<ul class="ticks">
				{#each FIRST_STEPS as step (step.text)}
					<li><a href={guidancePath(step.section)}>{step.text}</a></li>
				{/each}
			</ul>
		</section>
	</div>

	<section>
		<h3>Our own rules and decisions <LayerTag layer="charity" /></h3>
		{#if sheet.items.length > 0}
			<ul class="own">
				{#each sheet.items as { item, binding } (item.id)}
					<li>
						<strong>{item.title}.</strong>
						{item.says}
						{#if binding}<em>By law, trustees must follow it.</em>{/if}
						{#if item.kind === 'decision' && item.lastReviewedOn}
							<em>Confirmed {formatDate(item.lastReviewedOn)}.</em>
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="hint">Nothing added yet.</p>
		{/if}
	</section>

	{#if sheet.contacts.length > 0}
		<section>
			<h3>Who to ask</h3>
			<ul class="contacts">
				{#each sheet.contacts as contact (contact)}
					<li>{contact}: <span class="blank"></span></li>
				{/each}
			</ul>
		</section>
	{/if}

	<footer>
		Printed {formatDate(charity.today)}. The duties and first steps rest on Charity Commission
		guidance for England and Wales. Read “The essential trustee” (CC3) on GOV.UK. This page is not
		legal advice. Contains public sector information licensed under the Open Government Licence
		v3.0.
	</footer>
</article>

<style>
	.intro {
		margin-bottom: 1.75rem;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 1rem;
	}

	.controls .field {
		min-width: 14rem;
	}

	.sheet {
		display: grid;
		gap: 0.9rem;
		max-width: 210mm;
		padding: clamp(1rem, 4vw, 14mm);
		border: 1px solid var(--line);
		background: var(--surface);
		box-shadow: 0 0.5rem 1.5rem rgb(22 32 46 / 0.08);
		font-size: 0.9375rem;
		line-height: 1.4;
	}

	.sheet header {
		display: grid;
		gap: 0.35rem;
		padding-bottom: 0.7rem;
		border-bottom: 3px solid var(--ink);
	}

	.sheet a {
		color: inherit;
		text-decoration-color: var(--line-strong);
	}

	.purposes {
		color: var(--ink-2);
	}

	.split {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		gap: 0.9rem 1.75rem;
	}

	.sheet h3 {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		margin-bottom: 0.4rem;
	}

	.sheet .role,
	.sheet .later {
		margin-top: 0.8rem;
	}

	.sheet li + li {
		margin-top: 0.2rem;
	}

	.ticks {
		padding: 0;
		list-style: none;
	}

	/* Drawn rather than typed, because the ☐ character takes its height from whatever font has it. */
	.ticks li {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0.5rem;
	}

	.ticks li::before {
		width: 0.8em;
		height: 0.8em;
		margin-top: 0.3em;
		border: 1px solid var(--ink);
		content: '';
	}

	.own li + li {
		margin-top: 0.35rem;
	}

	.contacts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
		gap: 0.6rem 1.75rem;
		padding: 0;
		list-style: none;
	}

	.contacts li {
		display: flex;
		align-items: baseline;
		margin: 0;
	}

	.contacts .blank {
		min-width: 4rem;
	}

	.blank {
		display: inline-block;
		min-width: 9rem;
		flex: 1;
		margin-left: 0.4rem;
		border-bottom: 1px solid var(--ink);
	}

	footer {
		padding-top: 0.6rem;
		border-top: 1px solid var(--line);
		color: var(--ink-2);
		font-size: 0.8125rem;
	}

	@page {
		size: A4;
		margin: 10mm 12mm;
	}

	@media print {
		.sheet {
			gap: 0.65rem;
			max-width: none;
			padding: 0;
			border: 0;
			box-shadow: none;
			font-size: 9.5pt;
		}

		.sheet.dense {
			gap: 0.45rem;
			font-size: 9pt;
			line-height: 1.28;
		}

		.sheet.dense li + li {
			margin-top: 0.1rem;
		}

		.sheet a {
			text-decoration: none;
		}

		.split,
		.contacts {
			grid-template-columns: 1fr 1fr;
		}

		footer {
			font-size: 8pt;
		}
	}
</style>
