<script lang="ts">
	import type { Check } from './matching.ts';

	let { checks }: { checks: Check[] } = $props();
	const verdict = (check: Check) => check.stale ?? check.status;
	const MARK = { pass: '✓', fail: '✕', unknown: '?' } as const;
	const say = (check: Check) =>
		check.status === 'pass'
			? 'Fits'
			: check.status === 'fail'
				? 'Does not fit'
				: check.stale === 'pass'
					? 'Fitted at the last review'
					: check.stale === 'fail'
						? 'Did not fit at the last review'
						: 'To check';
</script>

<ul>
	{#each checks as check (check.key)}
		<li class={verdict(check)} class:stale={check.stale}>
			<span class="mark" aria-hidden="true">{MARK[verdict(check)]}</span>
			<div>
				<strong>{check.label}</strong> <span class="muted">{say(check)}</span>
				<p>{check.detail}</p>
			</div>
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.6rem;
	}
	li {
		display: grid;
		grid-template-columns: 1.4rem 1fr;
		gap: 0.5rem;
		font-size: var(--text-sm);
	}
	p {
		margin: 0.1rem 0 0;
	}
	.mark {
		display: grid;
		place-items: center;
		width: 1.4rem;
		height: 1.4rem;
		border: 1px solid var(--line-strong);
		border-radius: 50%;
		font-size: var(--text-sm);
		font-weight: 700;
	}
	.pass .mark {
		background: var(--accent-soft);
		border-color: var(--accent-line);
		color: var(--accent);
	}
	.fail .mark {
		color: var(--bad);
		border-color: currentColor;
	}
	.stale .mark {
		border-style: dashed;
		background: none;
	}
</style>
