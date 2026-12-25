<script lang="ts">
	import { app } from '../lib/app.svelte';
	import { LEFT_OUT, agesForNextTime, readGroups, type Grouping } from '../lib/grouping';
	import { ETHNIC_HEADINGS } from '../data/reference/regroup';

	interface Props {
		by: 'age' | 'ethnicity';
		/** The funder’s groups as pasted. */
		text: string;
		/** Where the person put rows that this page could not place. */
		placed: ReadonlyMap<number, string>;
		grouping: Grouping | null;
	}
	let { by, text = $bindable(), placed = $bindable(), grouping }: Props = $props();

	const { wanted, totals } = $derived(readGroups(text));
	const cannotFill = $derived(grouping?.groups.some(({ cells }) => cells.length === 0));
	const nextTime = $derived(
		by === 'age' && cannotFill ? agesForNextTime(wanted, app.project.figures) : []
	);
</script>

<label>
	The funder’s groups, one on each line
	<textarea
		bind:value={text}
		rows="5"
		placeholder={by === 'age' ? '0 to 15\n16 to 24\n25 and over' : 'Asian or Asian British\nWhite'}
	></textarea>
</label>
{#if totals.length > 0}
	<p class="muted">“{totals[0]}” is not a group. Add the total as a figure of its own.</p>
{/if}
{#if by === 'ethnicity' && wanted.length === 0}
	<button class="link-button" onclick={() => (text = ETHNIC_HEADINGS.join('\n'))}>
		Use the five headings from the Census
	</button>
{/if}

{#if grouping}
	{#each grouping.asked as { name, part, why, answer } (part)}
		<label>
			Where does “{name}” belong?
			<span class="muted why">{why}</span>
			<select
				value={answer ?? ''}
				onchange={(event) => (placed = new Map([...placed, [part, event.currentTarget.value]]))}
			>
				<option value="" disabled>Choose one</option>
				{#each wanted as label (label)}<option value={label}>{label}</option>{/each}
				<option value={LEFT_OUT}>{LEFT_OUT}</option>
			</select>
		</label>
	{/each}
	{#if grouping.problem}<p class="notice">{grouping.problem}</p>{/if}
	{#if nextTime.length > 0}
		<p class="muted">
			To fill every group next time, count people in these ages: {nextTime.join(', ')}.
		</p>
	{/if}
{/if}

<style>
	.why {
		display: block;
		font-weight: 400;
	}
</style>
