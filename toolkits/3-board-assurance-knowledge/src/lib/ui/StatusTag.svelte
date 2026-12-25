<script lang="ts">
	import { STATUS_LABELS, type ReviewStatus } from '#lib/reviews/status.js';

	const { status }: { status: ReviewStatus } = $props();
</script>

<span class="status {status}">{STATUS_LABELS[status]}</span>

<style>
	.status {
		display: inline-block;
		padding: 0.05rem 0.45rem;
		border-radius: 3px;
		font-size: 0.875rem;
		font-weight: 650;
	}

	.overdue {
		background: var(--bad-soft);
		color: var(--bad);
	}

	.never-reviewed,
	.due-soon {
		background: var(--warn-soft);
		color: var(--warn);
	}

	.in-date {
		background: var(--own-soft);
		color: var(--own);
	}

	.no-review {
		padding-left: 0;
		color: var(--ink-2);
		font-weight: 400;
	}
</style>
