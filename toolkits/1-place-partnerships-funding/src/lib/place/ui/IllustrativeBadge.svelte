<script lang="ts">
	/** Visible marker for illustrative (fake) data. Show it wherever fake values appear. */
	let { compact = false }: { compact?: boolean } = $props();
</script>

<span
	class="illustrative"
	role="note"
	title="Illustrative values for interface development. Not real data."
>
	{compact ? 'Illustrative' : 'Illustrative data, not real'}
</span>

<style>
	.illustrative {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.1rem 0.45rem;
		border: 1px dashed var(--warn);
		border-radius: 999px;
		background: var(--warn-soft);
		color: var(--warn);
		font-size: var(--text-sm);
		font-weight: 600;
		letter-spacing: 0.01em;
		white-space: nowrap;
	}
</style>
