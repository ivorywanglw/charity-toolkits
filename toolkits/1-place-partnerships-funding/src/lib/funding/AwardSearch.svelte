<script lang="ts">
	/** Search of the published 360Giving award records held in this copy's database. */
	import { page } from '$app/state';
	import { day } from '#lib/format.js';
	import { withoutFunding } from '#lib/workspace/address.js';
	import type { searchLibrary } from '#lib/server/grant-library.js';

	type Library = Awaited<ReturnType<typeof searchLibrary>>;
	let { library, error }: { library: Library; error: string | null } = $props();

	const params = $derived(page.url.searchParams);
	const shared = $derived([...withoutFunding(params)]);
	const pages = $derived(library ? Math.max(1, Math.ceil(library.total / library.query.limit)) : 1);
	const pageLink = (number: number) => {
		const query = new URLSearchParams(page.url.search);
		query.set('page', String(number));
		return `?${query}`;
	};
	const amount = (value: number, currency: string) => {
		try {
			return new Intl.NumberFormat('en-GB', {
				style: 'currency',
				currency,
				maximumFractionDigits: 0
			}).format(value);
		} catch {
			return `${value.toLocaleString('en-GB')} ${currency}`;
		}
	};
</script>

<section aria-labelledby="awards-title">
	<h2 id="awards-title">Past awards</h2>
	<p class="muted">
		Grants that funders have already made and published through 360Giving. Use them to see what a
		funder has supported, not whether it is open.
	</p>
	{#if library || error}
		<form method="GET">
			<input type="hidden" name="tab" value="awards" />
			{#each shared as [name, value]}<input type="hidden" {name} {value} />{/each}
			<label class="field">
				Funder, charity or purpose
				<input name="award" value={params.get('award') ?? ''} maxlength="160" />
			</label>
			<label class="field">
				Year
				<input
					name="year"
					value={params.get('year') ?? ''}
					inputmode="numeric"
					pattern="(19|20)[0-9][0-9]"
					placeholder="Any"
				/>
			</label>
			<button type="submit">Search awards</button>
		</form>
	{:else}
		<p class="card">
			This copy does not hold the national award records. You can search them free on
			<a href="https://grantnav.threesixtygiving.org/" target="_blank" rel="noreferrer">
				GrantNav
			</a>. The Programmes tab still shows who has funded similar charities in London.
		</p>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if library}
		<p>
			<strong>{library.total.toLocaleString('en-GB')}</strong> awards. Records up to
			{day(library.meta.observedThrough)}, newest first.
		</p>
		{#if library.awards.length}
			<div class="scroll card">
				<table>
					<thead>
						<tr>
							<th>Awarded</th><th>To</th><th>From</th><th>For</th><th class="amount">Amount</th>
						</tr>
					</thead>
					<tbody>
						{#each library.awards as award (award.id)}
							<tr>
								<td>{day(award.award_date)}</td>
								<td>{award.recipient_name}</td>
								<td>{award.funder_name}</td>
								<td>
									<a href={award.source_url} target="_blank" rel="noreferrer">
										{award.title || 'See the record'}
									</a>
								</td>
								<td class="amount">{amount(award.amount, award.currency)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<nav aria-label="Pages of awards">
				{#if library.query.page > 1}<a href={pageLink(library.query.page - 1)}>Newer</a>{/if}
				<span class="muted">Page {library.query.page} of {pages.toLocaleString('en-GB')}</span>
				{#if library.query.page < pages}<a href={pageLink(library.query.page + 1)}>Older</a>{/if}
			</nav>
		{:else}
			<p>No award matches. Try fewer words, or clear the year.</p>
		{/if}
		<p class="muted">{library.meta.attribution}</p>
	{/if}
</section>

<style>
	section {
		display: grid;
		gap: 0.75rem;
	}
	h2 {
		font-size: 1.5rem;
	}
	p {
		margin: 0;
		font-size: var(--text-sm);
	}
	form {
		display: grid;
		grid-template-columns: 1fr 8rem auto;
		gap: 0.7rem;
		align-items: end;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	th {
		text-align: left;
	}
	th,
	td {
		padding: 0.5rem 0.6rem;
		border-bottom: 1px solid var(--line);
		vertical-align: top;
	}
	td:first-child,
	.amount {
		white-space: nowrap;
	}
	.amount {
		text-align: right;
	}
	nav {
		display: flex;
		gap: 1rem;
		font-size: var(--text-sm);
	}
	@media (max-width: 520px) {
		form {
			grid-template-columns: 1fr;
		}
	}
</style>
