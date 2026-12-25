<script lang="ts">
	import type { Layer } from '#lib/rules/types.js';
	import { LAYERS } from './layers.js';

	const { layer }: { layer: Layer } = $props();
</script>

<span class="tag {layer}">{LAYERS[layer].label}</span>

<style>
	.tag {
		display: inline-block;
		padding: 0.05rem 0.5rem;
		border: 1.5px solid;
		border-radius: 3px;
		font-size: 0.875rem;
		font-weight: 700;
		line-height: 1.45;
	}

	.law {
		border-color: var(--law);
		background: var(--law);
		color: var(--surface);
	}

	.good-practice {
		border-color: var(--practice);
		background: var(--surface);
		color: var(--practice);
	}

	.charity {
		border-color: var(--own);
		border-style: dashed;
		background: var(--own-soft);
		color: var(--own);
	}

	@media print {
		.tag {
			print-color-adjust: exact;
		}
	}
</style>
