<script lang="ts">
	import type { DraftSummary } from '#lib/server/draft-summary.js';
	import type { Comparison, You } from './compare.js';

	let {
		rows,
		you,
		issue,
		usesAi
	}: { rows: Comparison[]; you: You; issue: string; usesAi: boolean } = $props();
	const LIMIT = 6;
	const chosen = $derived(rows.slice(0, LIMIT));
	const key = $derived(chosen.map((r) => r.peer.id).join(' '));

	let draft = $state.raw<(DraftSummary & { key: string }) | null>(null);
	let busy = $state(false);
	let error = $state('');
	let copied = $state(false);

	async function write() {
		busy = true;
		error = '';
		copied = false;
		const forKey = key;
		try {
			const reply = await fetch('/api/draft-summary', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					issue,
					you: you.id ? you.name : '',
					charities: chosen.map((r) => ({
						name: r.peer.name,
						purpose: r.peer.purpose,
						income: r.peer.income,
						miles: r.miles,
						sharedServices:
							r.criteria.find((c) => c.key === 'complementarity' && c.value)?.reason ?? ''
					}))
				})
			});
			const body = (await reply.json()) as DraftSummary & { error?: string };
			if (!reply.ok) throw new Error(body.error ?? 'The draft could not be written.');
			draft = { ...body, key: forKey };
		} catch (cause) {
			error = (cause as Error).message;
		} finally {
			busy = false;
		}
	}

	async function copy() {
		await navigator.clipboard.writeText(draft!.text);
		copied = true;
	}
</script>

<section aria-labelledby="draft-title">
	<h3 id="draft-title">Draft summary</h3>
	<p class="muted">
		A neutral description to edit yourself{rows.length > LIMIT
			? `, covering the first ${LIMIT} charities`
			: ''}.
		{usesAi
			? 'An AI model writes it from the register text above.'
			: 'Fixed rules write it from the table above.'}
	</p>
	<button type="button" class="secondary" onclick={write} disabled={busy}>
		{busy ? 'Writing…' : draft ? 'Write it again' : 'Write a draft'}
	</button>
	<div aria-live="polite">
		{#if error}<p class="error">{error}</p>{/if}
		{#if draft}
			<div class="card">
				<p class="muted">
					{draft.by === 'ai'
						? 'Written by AI. Check every fact against the table.'
						: 'Written by fixed rules.'}
					{draft.note ?? ''}
					{draft.key === key ? '' : 'Your shortlist has changed since.'}
				</p>
				<p class="text">{draft.text}</p>
				<button type="button" class="linkish" onclick={copy}>
					{copied ? 'Copied' : 'Copy text'}
				</button>
			</div>
		{/if}
	</div>
</section>

<style>
	section {
		display: grid;
		gap: 0.6rem;
		justify-items: start;
	}
	h3 {
		font-size: 1.05rem;
	}
	p {
		margin: 0;
		font-size: var(--text-sm);
	}
	.text {
		margin: 0.6rem 0;
		max-width: 72ch;
		white-space: pre-line;
		font-size: 0.95rem;
	}
</style>
