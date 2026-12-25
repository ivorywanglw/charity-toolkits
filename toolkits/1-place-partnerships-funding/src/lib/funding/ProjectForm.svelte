<script lang="ts">
	/** What the charity wants funded. Every answer lets us check, and rule out, more programmes. */
	import { money } from '#lib/format.js';
	import { workspace } from '#lib/workspace/workspace.svelte.js';
	import { countries, expenses, focuses, type Country } from './programme-conditions.ts';
	import { hasPassed, parseProject, type SavedProject } from './project.ts';

	let { registerIncome, country }: { registerIncome: number | null; country: Country } = $props();
	const project = $derived(workspace.project);

	const usable = $derived(parseProject(project));

	const set = (change: Partial<SavedProject>) =>
		(workspace.project = { ...workspace.project, ...change });
	const number = (event: Event) => {
		const { value } = event.currentTarget as HTMLInputElement;
		return value.trim() && Number.isFinite(Number(value)) ? Number(value) : null;
	};
	const value = (event: Event) => (event.currentTarget as HTMLSelectElement).value || null;
</script>

<form class="card" onsubmit={(event) => event.preventDefault()} aria-labelledby="project-title">
	<h2 id="project-title">What you need funded</h2>
	<p class="muted">Leave anything blank. Each answer lets us check one more rule.</p>
	<label class="field">
		Amount (£)
		<input
			type="number"
			min="1"
			step="any"
			inputmode="decimal"
			placeholder="e.g. 8000"
			value={project.amount ?? ''}
			oninput={(e) => set({ amount: number(e) })}
		/>
		{#if project.amount !== null && usable.amount === null}
			<span class="past" role="status">
				The amount must be more than £0, so we have left it out of the checks.
			</span>
		{/if}
	</label>
	<label class="field">
		What it pays for
		<select
			value={project.expense ?? ''}
			onchange={(e) => set({ expense: value(e) as SavedProject['expense'] })}
		>
			<option value="">Not decided</option>
			{#each Object.entries(expenses) as [key, label]}<option value={key}>{label}</option>{/each}
		</select>
	</label>
	<label class="field">
		Main focus
		<select
			value={project.focus ?? ''}
			onchange={(e) => set({ focus: value(e) as SavedProject['focus'] })}
		>
			<option value="">Not chosen</option>
			{#each Object.entries(focuses) as [key, label]}<option value={key}>{label}</option>{/each}
		</select>
	</label>
	<label class="field">
		Start date
		<input
			type="date"
			value={project.startDate ?? ''}
			onchange={(e) => set({ startDate: value(e) })}
		/>
		{#if hasPassed(project.startDate, new Date())}
			<span class="past" role="status">
				This date has passed, so we have left it out of the checks. Choose a new one.
			</span>
		{/if}
	</label>
	<label class="field">
		Your yearly income (£)
		<input
			type="number"
			min="0"
			step="any"
			inputmode="decimal"
			placeholder={registerIncome === null
				? 'e.g. 60000'
				: `${money(registerIncome)} on the register`}
			value={project.annualIncome ?? ''}
			oninput={(e) => set({ annualIncome: number(e) })}
		/>
		{#if project.annualIncome !== null && usable.annualIncome === null}
			<span class="past" role="status">
				Income cannot be below £0, so we have left it out of the checks.
			</span>
		{/if}
	</label>
	<label class="field">
		Where the work happens
		<select
			value={project.country ?? country}
			onchange={(e) => set({ country: value(e) as SavedProject['country'] })}
		>
			{#each countries as name}<option value={name}>{name}</option>{/each}
		</select>
	</label>
</form>

<style>
	form {
		display: grid;
		gap: 0.75rem;
	}
	.past {
		font-size: var(--text-sm);
		font-weight: 400;
		color: var(--warn, var(--ink-2));
	}
	h2 {
		font-size: 1.2rem;
	}
	p {
		margin: -0.35rem 0 0;
		font-size: var(--text-sm);
	}
	@media (min-width: 520px) and (max-width: 900px) {
		form {
			grid-template-columns: 1fr 1fr 1fr;
		}
		h2,
		p {
			grid-column: 1 / -1;
		}
	}
</style>
