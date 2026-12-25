<script lang="ts">
	import { untrack } from 'svelte';
	import { parsePounds } from '#lib/csv.ts';
	import { DATE_PROBLEM, isIsoDate } from '#lib/dates.ts';
	import { newId } from '#lib/new-id.ts';
	import { LIMITS, type Tool } from '#lib/state.ts';
	import { findTool, isFunctionId, library } from '#lib/tech-library.ts';

	interface Props {
		/** The tool to change. Leave out to add a new one. */
		tool?: Tool;
		onsave: (tool: Tool) => void;
		oncancel?: () => void;
	}
	let { tool, onsave, oncancel }: Props = $props();

	const uid = $props.id();
	// The form edits its own copy, so Cancel leaves the list alone.
	const start = untrack(() => tool);
	let name = $state(start?.name ?? '');
	let job = $state<string>(start?.job ?? '');
	let cost = $state(start?.annualCost?.toString() ?? '');
	let seatsPaid = $state<number | null>(start?.seatsPaid ?? null);
	let seatsUsed = $state<number | null>(start?.seatsUsed ?? null);
	let renews = $state(start?.renews ?? '');
	let cancelBy = $state(start?.cancelBy ?? '');
	let errors = $state<{
		name?: string;
		cost?: string;
		renews?: string;
		seats?: string;
		cancel?: string;
	}>({});
	let form = $state<HTMLFormElement>();

	const suggested = $derived(findTool(name)?.job);

	function wholeNumber(value: number | null): boolean {
		return value === null || (Number.isInteger(value) && value >= 0);
	}

	function dateProblem(field: string, value: string): string | undefined {
		// A half-typed date leaves the value empty, so ask the field itself.
		const input = form?.querySelector<HTMLInputElement>(`#${CSS.escape(`${uid}-${field}`)}`);
		const usable = !input?.validity.badInput && (!value || isIsoDate(value));
		return usable ? undefined : DATE_PROBLEM;
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		const annualCost = cost.trim() ? parsePounds(cost) : null;
		errors = {
			name: name.trim() ? undefined : 'Enter the tool’s name.',
			cost:
				cost.trim() && annualCost === null
					? 'Enter an amount in pounds, such as 240 or 99.50.'
					: undefined,
			seats:
				wholeNumber(seatsPaid) && wholeNumber(seatsUsed)
					? undefined
					: 'Enter whole numbers for seats.',
			renews: dateProblem('renews', renews),
			cancel: dateProblem('cancel', cancelBy),
		};
		const order = { name: 'name', cost: 'cost', renews: 'renews', seats: 'paid', cancel: 'cancel' };
		const problem = (Object.keys(order) as (keyof typeof order)[]).find((key) => errors[key]);
		if (problem) {
			const first = order[problem];
			form?.querySelector<HTMLInputElement>(`#${CSS.escape(`${uid}-${first}`)}`)?.focus();
			return;
		}
		onsave({
			id: start?.id ?? newId(),
			name: name.trim(),
			// A suggestion stays ours until they choose it. `jobOf` falls back to it when comparing tools.
			job: isFunctionId(job) ? job : null,
			annualCost,
			seatsPaid,
			seatsUsed,
			renews,
			cancelBy,
		});
	}
</script>

<form bind:this={form} onsubmit={save} novalidate>
	<div class="fields">
		<div>
			<label for="{uid}-name">Tool</label>
			<input
				id="{uid}-name"
				list="{uid}-names"
				bind:value={name}
				maxlength={LIMITS.name}
				autocomplete="off"
				aria-invalid={!!errors.name}
				aria-describedby={errors.name ? `${uid}-name-error` : undefined}
			/>
			<datalist id="{uid}-names">
				{#each library.tools as { id, name: known } (id)}<option value={known}></option>{/each}
			</datalist>
			{#if errors.name}<span class="error" id="{uid}-name-error">{errors.name}</span>{/if}
		</div>
		<div>
			<label for="{uid}-job">What you use it for</label>
			<select id="{uid}-job" bind:value={job}>
				<option value="">
					{suggested
						? library.functions.find((f) => f.id === suggested)?.label + ' (suggested)'
						: 'Choose one'}
				</option>
				{#each library.functions as { id, label } (id)}<option value={id}>{label}</option>{/each}
			</select>
		</div>
		<div>
			<label for="{uid}-cost">Cost per year (£)</label>
			<input
				id="{uid}-cost"
				inputmode="decimal"
				bind:value={cost}
				aria-invalid={!!errors.cost}
				aria-describedby={errors.cost ? `${uid}-cost-error` : undefined}
			/>
			{#if errors.cost}<span class="error" id="{uid}-cost-error">{errors.cost}</span>{/if}
		</div>
		<div>
			<label for="{uid}-renews">Renews on</label>
			<input
				id="{uid}-renews"
				type="date"
				bind:value={renews}
				aria-invalid={!!errors.renews}
				aria-describedby={errors.renews ? `${uid}-renews-error` : undefined}
			/>
			{#if errors.renews}<span class="error" id="{uid}-renews-error">{errors.renews}</span>{/if}
		</div>
	</div>
	<details
		open={!!(start && (start.seatsPaid !== null || start.seatsUsed !== null || start.cancelBy))}
	>
		<summary>Seats and last date to cancel (optional)</summary>
		<div class="fields">
			<div>
				<label for="{uid}-paid">Seats you pay for</label>
				<input
					id="{uid}-paid"
					type="number"
					min="0"
					bind:value={seatsPaid}
					aria-describedby={errors.seats ? `${uid}-seats-error` : undefined}
				/>
			</div>
			<div>
				<label for="{uid}-used">Seats in use</label>
				<input id="{uid}-used" type="number" min="0" bind:value={seatsUsed} />
			</div>
			<div>
				<label for="{uid}-cancel">Last date to cancel</label>
				<input
					id="{uid}-cancel"
					type="date"
					bind:value={cancelBy}
					aria-invalid={!!errors.cancel}
					aria-describedby={errors.cancel ? `${uid}-cancel-error` : undefined}
				/>
				{#if errors.cancel}<span class="error" id="{uid}-cancel-error">{errors.cancel}</span>{/if}
			</div>
		</div>
		{#if errors.seats}<p class="error" id="{uid}-seats-error">{errors.seats}</p>{/if}
	</details>
	<div class="row">
		<button class="button primary">{start ? 'Save changes' : 'Add tool'}</button>
		{#if oncancel}<button class="button" type="button" onclick={oncancel}>Cancel</button>{/if}
	</div>
</form>

<style>
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
		gap: 14px;
	}
	details {
		margin: 16px 0;
	}
	summary {
		cursor: pointer;
		min-height: 24px;
	}
	details[open] summary {
		margin-bottom: 10px;
	}
</style>
