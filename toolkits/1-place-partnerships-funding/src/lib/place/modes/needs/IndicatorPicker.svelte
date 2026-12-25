<script lang="ts">
	/** Pick one indicator, grouped by theme. Each says why it is there, what it counts, its date and its source. */
	import type { Indicator, IndicatorTheme } from './data.js';
	import type { AreaLevel } from '#lib/place/types.js';

	let {
		indicators,
		themes,
		selectedId,
		onSelect
	}: {
		indicators: Indicator[];
		themes: IndicatorTheme[];
		selectedId: string | null;
		onSelect: (id: string) => void;
	} = $props();

	const uid = $props.id();
	const groups = $derived(
		themes.map((theme) => ({ theme, items: indicators.filter((i) => i.theme === theme.id) }))
	);

	const FINER: Record<AreaLevel, string> = {
		borough: '',
		ward: 'wards',
		msoa: 'neighbourhoods',
		lsoa: 'neighbourhoods'
	};
	function levelsText(i: Indicator): string {
		const finer = FINER[i.native_resolution];
		if (!finer) return 'Boroughs only';
		return i.levels.includes('borough') ? `Boroughs and ${finer}` : `Only ${finer}`;
	}
</script>

<div class="picker-list">
	{#each groups as group (group.theme.id)}
		<fieldset>
			<legend>{group.theme.label}</legend>
			{#each group.items as item (item.id)}
				<div class="option" class:checked={item.id === selectedId}>
					<input
						type="radio"
						id="{uid}-{item.id}"
						name="{uid}-indicator"
						value={item.id}
						checked={item.id === selectedId}
						aria-describedby="{uid}-{item.id}-about"
						onchange={() => onSelect(item.id)}
					/>
					<div class="option-text">
						<label for="{uid}-{item.id}">{item.label}</label>
						<div id="{uid}-{item.id}-about" class="option-about">
							<p>{item.why}</p>
							<p>{item.counts}</p>
							<p class="option-meta">
								{item.period}. {levelsText(item)}. Source: {item.source_name}.
							</p>
						</div>
					</div>
				</div>
			{/each}
		</fieldset>
	{/each}
</div>

<style>
	.picker-list {
		max-height: 22rem;
		overflow: auto;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
		padding: 0.25rem 0.35rem 0.4rem;
	}
	fieldset {
		border: 0;
		margin: 0;
		padding: 0.3rem 0 0;
		min-width: 0;
	}
	legend {
		padding: 0 0.3rem;
		font-size: var(--text-sm);
		font-weight: 700;
		color: var(--muted);
	}
	.option {
		display: flex;
		gap: 0.5rem;
		align-items: flex-start;
		padding: 0.35rem 0.4rem;
		border-radius: 0.4rem;
	}
	.option.checked {
		background: var(--accent-soft);
	}
	.option input {
		margin-top: 0.15rem;
		flex: none;
	}
	.option-text,
	.option-about {
		display: grid;
		gap: 0.15rem;
		min-width: 0;
	}
	.option-about {
		font-size: var(--text-sm);
		line-height: 1.4;
		color: var(--ink-2);
	}
	.option-about p {
		margin: 0;
	}
	.option label {
		cursor: pointer;
		font-size: var(--text-sm);
		font-weight: 600;
		line-height: 1.3;
	}
	.option-meta {
		color: var(--muted);
		overflow-wrap: anywhere;
	}
</style>
