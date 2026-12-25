<script lang="ts">
	import { app } from '../lib/app.svelte';
	import CoverQuestion from './CoverQuestion.svelte';
</script>

{#if app.covers.questions.length > 0 && !app.covers.isTooMuch}
	<section class="card stack questions" aria-labelledby="covers-title">
		<h3 id="covers-title">Do these tables count the same people?</h3>
		<p>
			A funder can see from the headings that one table splits up people in another, and use that to
			work out a small number. The numbers fit in more than one way, so this page needs you to say.
			Your answer is not in any report.
		</p>
		{#each app.covers.questions as question (question.key)}
			<CoverQuestion {question} />
		{/each}
	</section>
{/if}

<style>
	.questions {
		margin-bottom: 1.5rem;
	}
</style>
