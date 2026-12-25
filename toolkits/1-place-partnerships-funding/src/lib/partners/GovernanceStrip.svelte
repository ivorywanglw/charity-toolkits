<script lang="ts">
	/** Trustees that shortlisted charities may share: counts here, names only on the register. */
	import { plural } from '#lib/format.js';
	import type { ShortlistPeer } from '#lib/workspace/shortlist.js';
	import type { You } from './compare.js';
	import { sharedGovernance, type Governance } from './evidence.js';

	let {
		you,
		shortlist,
		found = $bindable()
	}: { you: You; shortlist: ShortlistPeer[]; found: Governance | null } = $props();

	const names = $derived(
		new Map([...(you.id ? [[you.id, you.name] as const] : []), ...shortlist.map((p) => [p.id, p.name] as const)])
	);
	/** A string, so that the check runs again only when the set of charities changes. */
	const ids = $derived([...names.keys()].join(' '));
	let failed = $state(false);

	$effect(() => {
		const list = ids.split(' ');
		found = null;
		failed = false;
		if (list.length < 2) return;
		const controller = new AbortController();
		sharedGovernance(list, controller.signal)
			.then((result) => (found = result))
			.catch(() => {
				if (!controller.signal.aborted) failed = true;
			});
		return () => controller.abort();
	});

	const shared = $derived(found?.overlaps.filter((o) => o.count > 0) ?? []);
	const allUnread = $derived(found !== null && found.unread.length === names.size);
</script>

{#if names.size > 1}
	<section class="card" aria-labelledby="governance-title" aria-live="polite">
		<h3 id="governance-title">Shared governance</h3>
		{#if failed || allUnread}
			<p>We could not read the trustee registers just now, so shared trustees have not been checked.</p>
		{:else if !found}
			<p class="muted">Comparing trustee registers…</p>
		{:else}
			{#if shared.length}
				<ul>
					{#each shared as overlap (`${overlap.a} ${overlap.b}`)}
						<li>
							<strong>{names.get(overlap.a)}</strong> and <strong>{names.get(overlap.b)}</strong>:
							{plural(overlap.count, 'possible shared trustee')}
						</li>
					{/each}
				</ul>
				<p class="muted">
					We compare names, so two different people can match. Check each charity’s register entry, and
					plan for a conflict of interest.
				</p>
			{:else}
				<p>No trustee name appears on more than one of the boards we could read.</p>
			{/if}
			{#if found.unread.length}
				<p class="muted">Not checked: {found.unread.map((id) => names.get(id) ?? id).join(', ')}.</p>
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
