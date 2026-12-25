<script lang="ts">
	import { charity } from '#lib/charity/store.svelte.js';
	import { LIMITS } from '#lib/charity/types.js';
	import { formatMonth } from '#lib/reviews/dates.js';
	import { planReviews, type Placement, type ReviewPlan } from '#lib/reviews/schedule.js';

	const uid = $props.id();

	const NOTE: Record<Placement, string> = {
		'on-time': '',
		'catch-up': 'catching up',
		late: 'after its due date'
	};

	const items = $derived(charity.data.items);
	const capacity = $derived(charity.data.monthlyCapacity);
	const plan = $derived(planReviews(items, charity.today, capacity));
	const byId = $derived(new Map(items.map((item) => [item.id, item])));
	const placed = $derived(plan.months.flatMap((month) => month.reviews));
	const accepted = $derived(
		placed.length > 0 &&
			placed.every(({ itemId, month }) => byId.get(itemId)?.plannedMonth === month)
	);
	/** Lowering the limit can leave a chosen plan with more work than fits. */
	const overfull = $derived(
		plan.months.some((month) => month.plannedEffort > capacity && month.reviews.length > 1)
	);
	const anyChosen = $derived(items.some((item) => item.plannedMonth !== null));
	const tallest = $derived(Math.max(capacity, ...plan.months.map((month) => month.plannedEffort)));
	const crowded = $derived(plan.months.filter((month) => month.dueEffort > capacity));

	const titles = (ids: string[]) => ids.map((id) => byId.get(id)?.title).join(', ');

	function changeCapacity(event: Event & { currentTarget: HTMLInputElement }) {
		const value = event.currentTarget.valueAsNumber;
		if (Number.isInteger(value) && value >= 1 && value <= LIMITS.monthlyCapacity)
			charity.setCapacity(value);
		else event.currentTarget.value = String(capacity);
	}

	function use({ months }: ReviewPlan) {
		const chosen = new Map<string, string | null>(items.map(({ id }) => [id, null]));
		for (const { itemId, month } of months.flatMap((month) => month.reviews))
			chosen.set(itemId, month);
		charity.setPlannedMonths(chosen);
	}

	const spreadAgain = () =>
		use(
			planReviews(
				items.map((item) => ({ ...item, plannedMonth: null })),
				charity.today,
				capacity
			)
		);
	const clear = () => charity.setPlannedMonths(new Map(items.map(({ id }) => [id, null])));
</script>

{#if placed.length > 0 || plan.unplaced.length > 0}
	<section class="stack" aria-labelledby="{uid}-heading">
		<h2 id="{uid}-heading">Spread the reviews over the year</h2>
		<p class="lede">
			{#if crowded.length > 0}
				Left alone, too many reviews land in {crowded
					.map(({ month }) => formatMonth(month))
					.join(' and ')}. This plan spreads them out.
			{:else}
				Overdue reviews come first, and nothing waits past its due date unless every earlier month
				is full.
			{/if}
		</p>
		<div class="controls no-print">
			<div class="field">
				<label for="{uid}-capacity">Review work that fits in a month</label>
				<input
					id="{uid}-capacity"
					type="number"
					min="1"
					max={LIMITS.monthlyCapacity}
					value={capacity}
					onchange={changeCapacity}
					aria-describedby="{uid}-capacity-hint"
				/>
				<p class="hint" id="{uid}-capacity-hint">
					A small review counts as 1, a medium one as 2 and a large one as 3.
				</p>
			</div>
			<div class="actions">
				{#if overfull}
					<button class="button primary" onclick={spreadAgain}>Spread them again</button>
				{:else if !accepted && placed.length > 0}
					<button class="button primary" onclick={() => use(plan)}>Use this plan</button>
				{/if}
				{#if anyChosen}
					<button class="button" onclick={clear}>Clear the planned months</button>
				{/if}
			</div>
		</div>
		<p role="status" class="hint">
			{#if overfull}
				The months you have chosen hold more work than the limit.
			{:else if accepted}
				You are using this plan. The months stay fixed, and the calendar reminders follow them.
			{:else if anyChosen}
				Months you have already chosen stay fixed.
			{/if}
		</p>

		<ol class="panel months">
			{#each plan.months as { month, plannedEffort, reviews } (month)}
				<li>
					<h3>{formatMonth(month)}</h3>
					<div class="load">
						<div class="track" aria-hidden="true">
							<div class="fill" style:width="{(plannedEffort / tallest) * 100}%"></div>
						</div>
						<span class="hint">{plannedEffort} of {capacity}</span>
					</div>
					{#if reviews.length > 0}
						<ul>
							{#each reviews as { itemId, placement } (itemId)}
								<li>
									{byId.get(itemId)?.title}
									{#if NOTE[placement]}<span class="hint">({NOTE[placement]})</span>{/if}
								</li>
							{/each}
						</ul>
					{:else}
						<p class="hint">Nothing planned</p>
					{/if}
				</li>
			{/each}
		</ol>

		{#if plan.unplaced.length > 0}
			<p class="notice warn">
				No room this year for: {titles(plan.unplaced)}. Raise the monthly limit, or drop a document
				you no longer need.
			</p>
		{/if}
		{#if plan.later.length > 0}
			<p class="hint">Due after these twelve months: {titles(plan.later)}.</p>
		{/if}
	</section>
{/if}

<style>
	section {
		margin-top: 3rem;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1rem 2rem;
	}

	.controls .field input {
		max-width: 6rem;
	}

	.months {
		display: grid;
		padding: 0 1.1rem;
		list-style: none;
	}

	.months > li {
		display: grid;
		grid-template-columns: 10rem 12rem minmax(0, 1fr);
		gap: 0.25rem 1.25rem;
		align-items: start;
		padding: 0.6rem 0;
		border-top: 1px solid var(--line);
	}

	.months > li:first-child {
		border-top: 0;
	}

	.load {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.6rem;
	}

	.track {
		height: 0.75rem;
		border-radius: 0 4px 4px 0;
		background: var(--ground);
	}

	.fill {
		height: 100%;
		border-radius: 0 4px 4px 0;
		background: var(--own);
		print-color-adjust: exact;
	}

	@media (max-width: 44rem) {
		.months > li {
			grid-template-columns: minmax(0, 1fr);
		}

		.load {
			max-width: 14rem;
		}
	}
</style>
