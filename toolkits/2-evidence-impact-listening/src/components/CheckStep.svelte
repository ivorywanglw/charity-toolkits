<script lang="ts">
	import { app } from '../lib/app.svelte';
	import ReportCheck from './ReportCheck.svelte';

	let { onedit }: { onedit: () => void } = $props();
</script>

<div class="intro">
	<h2>Check each report, then download it</h2>
	<p>
		Read every report as the funder will see it. This tool cannot tell whether a sentence could
		identify someone, so a person has to.
	</p>
</div>

{#each app.templates as template (template.id)}
	<ReportCheck report={app.reports.get(template.id)!} />
{:else}
	<p class="notice">
		Choose at least one report first. <button class="link" onclick={onedit}>Go to step 3</button>
	</p>
{/each}

<style>
	.intro {
		max-width: 42rem;
		margin-bottom: 1.5rem;
	}

	.intro p {
		margin-top: 0.4rem;
	}
</style>
