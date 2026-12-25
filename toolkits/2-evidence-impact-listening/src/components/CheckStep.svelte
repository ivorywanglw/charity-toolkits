<script lang="ts">
	import { app } from '../lib/app.svelte';
	import CoverQuestions from './CoverQuestions.svelte';
	import ReportCheck from './ReportCheck.svelte';

	const when = (at: string) =>
		new Date(at).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' });

	let { onedit }: { onedit: () => void } = $props();
</script>

<div class="intro">
	<h2>Check each report, then download it</h2>
	<p>
		Read every report as the funder will see it. This tool cannot tell whether a sentence could
		identify someone, so a person has to.
	</p>
</div>

<CoverQuestions />

{#each app.templates as template (template.id)}
	<ReportCheck report={app.reports.get(template.id)!} />
{:else}
	<p class="notice">
		Choose at least one report first. <button class="link-button" onclick={onedit}>
			Go to step 3
		</button>
	</p>
{/each}

{#if app.templates.length > 0}
	<details>
		<summary>What withholding does not protect against</summary>
		<ul>
			<li>Names or small groups that you type into an answer.</li>
			<li>Money or hours beside a withheld count, which can hint at its size.</li>
			<li>Numbers sent another way, or in a report made without this saved work.</li>
			<li>Old and new numbers compared after you replace a file.</li>
			<li>An empty cell beside its total. Mark a number you left out as “&lt;5” or “*”.</li>
			<li>A group in which everyone gave the same answer.</li>
			<li>People counted under another name, such as “sessions”.</li>
		</ul>
	</details>
{/if}

{#if app.project.published.length > 0}
	<section class="card stack sent" aria-labelledby="sent-title">
		<h3 id="sent-title">Reports that count as sent</h3>
		<p>
			You downloaded or copied from these, so their numbers may be public. Later reports withhold
			anything that would combine with them to give a small number away. If you replace or remove a
			file they used, the old file stays in your saved work so that this still holds.
		</p>
		<ul>
			{#each app.project.published as report (report.id)}
				<li class="row">
					<span>{report.title}, {when(report.at)}</span>
					<button class="link-button" onclick={() => app.forgetSent(report.id)}>
						Nobody else has it, so ignore it<span class="visually-hidden">: {report.title}</span>
					</button>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	details,
	.sent {
		margin-top: 1.5rem;
	}

	.intro {
		max-width: 42rem;
		margin-bottom: 1.5rem;
	}

	.intro p {
		margin-top: 0.4rem;
	}
</style>
