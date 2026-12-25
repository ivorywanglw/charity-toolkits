<script lang="ts">
	/** Trustees that charities had in common: counts only. The names are on each register. */
	import { day, plural } from '#lib/format.js';
	import { compareTrustees, describeLink, trusteePage, type TrusteeCheck } from './evidence.js';

	type Charity = { id: string; name: string; number: string; href: string };
	let {
		own,
		shortlist,
		check = $bindable()
	}: { own: Charity | null; shortlist: Charity[]; check: TrusteeCheck | null } = $props();
	const charities = $derived(own ? [own, ...shortlist] : shortlist);

	const names = $derived(new Map(charities.map((c) => [c.id, c.name])));
	/** A string, so that the check runs again only when the set of charities changes. */
	const ids = $derived(charities.map((c) => c.id).join(' '));
	let failed = $state(false);

	$effect(() => {
		const list = ids
			.split(' ')
			.map((id) => ({ id, name: names.get(id)!, number: id.split('/')[1] }));
		let current = true;
		check = null;
		failed = false;
		if (list.length > 1)
			compareTrustees(list)
				.then((result) => current && (check = result))
				.catch(() => current && (failed = true));
		return () => {
			current = false;
		};
	});

	const left = $derived(check ? charities.filter((c) => !check!.compared.includes(c.id)) : []);
</script>

{#if charities.length > 1}
	<section class="card" aria-labelledby="trustees-title" aria-live="polite">
		<h3 id="trustees-title">Trustees in common</h3>
		{#if failed}
			<p>We could not read our trustee counts just now, so nothing has been compared.</p>
		{:else if !check}
			<p class="muted">Comparing trustees…</p>
		{:else}
			{#if check.links.length}
				<ul>
					{#each check.links as link (`${link.a} ${link.b}`)}
						<li>
							<strong>{names.get(link.a)}</strong> and <strong>{names.get(link.b)}</strong>: {describeLink(
								link
							)}
						</li>
					{/each}
				</ul>
				<p>
					Plan for a conflict of interest, and check each register entry, because boards change.
				</p>
			{/if}
			{#if check.compared.length}
				<p class="muted">
					We compared {plural(check.compared.length, 'charity', 'charities')} as they stood on {day(
						check.asOf
					)}
					and found {check.links.length ? 'no other trustee' : 'no trustee'} in common.
				</p>
			{/if}
			{#if left.length}
				<p>
					<strong>Not compared:</strong>
					{#each left as charity, i (charity.id)}{i ? ', ' : ''}<a
							href={trusteePage(charity)}
							target="_blank"
							rel="noreferrer"
						>
							{charity.name}
						</a>{/each}.
				</p>
				<p class="muted">
					Our counts cover London charities on {day(check.asOf)} only, so there may be trustees in common
					that we cannot see. Each link opens the official register, which lists that charity’s trustees.
					{#if own && check.compared.includes(own.id)}
						Set them beside <a href={trusteePage(own)} target="_blank" rel="noreferrer">
							your own list
						</a>.
					{/if}
				</p>
			{/if}
		{/if}
	</section>
{/if}

<style>
	h3 {
		font-size: 1.05rem;
	}
	p,
	ul {
		margin: 0.35rem 0 0;
		font-size: var(--text-sm);
	}
	ul {
		padding-left: 1.1rem;
	}
</style>
