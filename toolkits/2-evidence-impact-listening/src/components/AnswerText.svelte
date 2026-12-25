<script lang="ts">
	import { app } from '../lib/app.svelte';
	import { WITHHELD, type ShownAnswer } from '../lib/report';

	/** An answer as the funder will see it. Every figure opens its source. */
	let { answer }: { answer: ShownAnswer } = $props();
</script>

{#snippet value(id: string, label: string, text: string)}
	{const isEstimate = $derived(app.figure(id)?.kind === 'value')}
	<button
		class={['link-button', { withheld: text === WITHHELD }]}
		onclick={() => (app.tracing = id)}
		aria-label={`${text === WITHHELD ? 'Number withheld' : text}. Show where “${label}” comes from`}
	>
		<!-- Only a number from the spreadsheet is highlighted. -->
		<svelte:element this={isEstimate ? 'span' : 'mark'} class="number">{text}</svelte:element>
	</button>
{/snippet}

{#each answer.paragraphs as paragraph, i (i)}
	<p>
		{#each paragraph as segment, j (j)}{#if segment.kind === 'figure'}{@render value(
					segment.figureId,
					app.figure(segment.figureId)?.label ?? '',
					segment.text
				)}{:else if segment.kind === 'typed'}<span class="typed" title="Typed by hand">
					{segment.text}
				</span>{:else if segment.kind === 'unknown'}<strong class="unknown">
					{segment.text}
				</strong>{:else}{segment.text}{/if}{/each}
	</p>
{/each}
{#each answer.figures as figure (figure.figureId)}
	{#if figure.rows}
		<table>
			<caption>
				{figure.label}
				<button class="link-button" onclick={() => (app.tracing = figure.figureId)}>
					Show source
				</button>
			</caption>
			<tbody>
				{#each figure.rows as row, i (i)}
					<tr>
						<th scope="row">{row.label}</th>
						<td class="number">
							<mark class={{ none: !/\d/.test(row.value) }}>{row.value}</mark>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{:else}
		<p>{figure.label}: {@render value(figure.figureId, figure.label, figure.value ?? '')}</p>
	{/if}
{/each}
{#each answer.estimates ?? [] as text (text)}<p>{text}</p>{/each}

<style>
	p + p {
		margin-top: 0.6rem;
	}

	button.link-button {
		display: inline;
		padding: 0;
		font-weight: 600;
		text-decoration-color: var(--source-strong);
	}

	button:hover mark {
		background: var(--source-strong);
	}

	.withheld mark,
	mark.none {
		background: var(--ground);
		box-shadow: inset 0 0 0 1px var(--line);
	}

	.typed {
		text-decoration: underline wavy var(--warn);
		text-underline-offset: 0.2em;
	}

	.unknown {
		color: var(--bad);
	}

	table {
		width: min(100%, 26rem);
		margin-top: 0.6rem;
		border-collapse: collapse;
	}

	caption {
		text-align: left;
		font-weight: 600;
	}

	caption button.link-button {
		margin-left: 0.5rem;
		font-weight: 400;
	}

	th,
	td {
		padding: 0.3rem 0;
		border-top: 1px solid var(--line);
		text-align: left;
		font-weight: 400;
	}

	td {
		text-align: right;
	}
</style>
