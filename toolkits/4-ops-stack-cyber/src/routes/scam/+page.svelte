<script lang="ts">
	import { tick } from 'svelte';
	import CopyText from '#lib/components/CopyText.svelte';
	import { decide, handover, steps, type Answers, type StepId } from '#lib/scam.ts';

	// Kept in memory only: closing or reloading the page forgets the answers.
	let answers = $state<Partial<Answers>>({});
	let position = $state(0);
	let heading = $state<HTMLHeadingElement>();

	const step = $derived(steps[position]);
	const complete = $derived(step ? null : (answers as Answers));
	const advice = $derived(complete && decide(complete));

	const verdicts = {
		stop: { title: 'Stop. Treat this as a scam.', tone: 'concern' },
		check: { title: 'Don’t act on it yet. Check first.', tone: 'unsure' },
		clear: { title: 'No warning signs found, but stay careful.', tone: 'good' },
	} as const;

	async function go(to: number) {
		position = to;
		await tick();
		heading?.focus();
	}

	function choose(id: StepId, value: string) {
		answers = { ...answers, [id]: value };
		go(position + 1);
	}

	function restart() {
		answers = {};
		go(0);
	}
</script>

<svelte:head>
	<title>Check a suspicious message · IT check-up</title>
	<meta
		name="description"
		content="Six plain questions to help charity staff and volunteers decide what to do with a suspicious email, text or call."
	/>
</svelte:head>

{#if step}
	{#if position === 0}
		<h1>Check a suspicious message</h1>
		<p class="lead">
			Six quick questions about an email, text or call. Nothing you choose is saved.
		</p>
		<p>Don’t click, pay or reply while you check. <a href="#already">Already done it?</a></p>
	{/if}

	<section class="card" aria-labelledby="step">
		<p class="muted">Question {position + 1} of {steps.length}</p>
		<h2 id="step" bind:this={heading} tabindex="-1">{step.question}</h2>
		<p class="muted">{step.hint}</p>
		<div class="options">
			{#each step.options as { value, label } (value)}
				<button class="option" onclick={() => choose(step.id, value)}>{label}</button>
			{/each}
		</div>
	</section>
	{#if position > 0}
		<button class="link-button" onclick={() => go(position - 1)}>Back</button>
	{/if}
{:else if advice && complete}
	<section class="card verdict {verdicts[advice.outcome].tone}">
		<h1 bind:this={heading} tabindex="-1">{verdicts[advice.outcome].title}</h1>
		<ul>
			{#each advice.reasons as reason (reason)}<li>{reason}</li>{/each}
		</ul>
	</section>

	<h2>What to do now</h2>
	{#if advice.outcome === 'stop'}
		<ol>
			<li>Don’t reply, click, open or pay.</li>
			<li>Tell your manager or treasurer. Others may have had the same message.</li>
			<li>
				Report it. Forward emails to <a href="mailto:report@phishing.gov.uk">
					report@phishing.gov.uk
				</a> and texts to 7726. Both are free.
			</li>
			<li>Then delete it.</li>
		</ol>
	{:else if advice.outcome === 'check'}
		<ol>
			<li>
				Contact the sender yourself, using a number from your own records or their official website.
				Don’t use anything in the message.
			</li>
			<li>Ask them to confirm exactly what the message says, including any bank details.</li>
			<li>Before money or personal details go anywhere, ask a second person to agree.</li>
			<li>If you can’t reach them, wait. A genuine sender will understand.</li>
		</ol>
	{:else}
		<p>
			These questions can’t prove a message is genuine. If something still feels wrong, call the
			sender.
		</p>
		{#if complete.asks === 'money'}
			<p>Follow your charity’s usual payment approval, with a second person agreeing.</p>
		{:else if complete.asks === 'people'}
			<p>Send only the details they need, in the way your charity normally shares them.</p>
		{/if}
	{/if}

	{#if advice.outcome !== 'clear'}
		<h2>Pass it on</h2>
		<p>This note has your answers and not the message itself.</p>
		<CopyText label="Note for your manager" text={handover(complete, advice)} />
	{/if}
	<div class="row again">
		<button class="btn quiet" onclick={restart}>Check another message</button>
		<button class="link-button" onclick={() => go(steps.length - 1)}>
			Back to the last question
		</button>
	</div>
{/if}

<section id="already" class="already">
	<h2>If you have already clicked, paid or replied</h2>
	<p>Act now, and tell someone. It happens to careful people, and speed helps.</p>
	<ul>
		<li>
			<strong>Paid or gave bank details:</strong> call your bank straight away. Use the number on your
			card or statement, or dial 159, which connects you to most UK banks.
		</li>
		<li>
			<strong>Gave a password:</strong> change it everywhere you use it, and turn on two-step verification.
		</li>
		<li>
			<strong>Clicked a link or opened a file:</strong> tell whoever looks after your IT, and run a full
			antivirus scan.
		</li>
		<li>
			<strong>Sent people’s personal details:</strong> tell your data protection lead today. Some
			breaches must be reported to the
			<a
				href="https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/"
				rel="noreferrer"
			>
				ICO
			</a> within 72 hours.
		</li>
		<li>
			<strong>Lost money or were hacked:</strong> report it to
			<a href="https://www.reportfraud.police.uk/" rel="noreferrer">Report Fraud</a> on 0300 123 2040,
			which replaced Action Fraud. In Scotland, call Police Scotland on 101.
		</li>
		<li>
			<strong>Trustees:</strong> in England and Wales, decide whether to make a
			<a
				href="https://www.gov.uk/guidance/how-to-report-a-serious-incident-in-your-charity"
				rel="noreferrer"
			>
				serious incident report
			</a>
			to the Charity Commission. In Scotland, OSCR asks to hear about serious problems the trustees
			<a
				href="https://www.oscr.org.uk/news/the-notifiable-events-process-has-been-replaced-changes-in-the-way-charities-report-important-issues-to-oscr/"
				rel="noreferrer"
			>
				have not been able to resolve
			</a>. In Northern Ireland, ask the Charity Commission for Northern Ireland.
		</li>
	</ul>
</section>

<style>
	.card h2,
	.verdict h1 {
		margin: 0 0 8px;
	}
	h1:focus,
	h2:focus {
		outline: none;
	}
	.options {
		display: grid;
		gap: 10px;
		margin-top: 16px;
	}
	.option {
		min-height: 52px;
		padding: 12px 16px;
		border: 2px solid var(--field);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.option:hover {
		border-color: var(--brand);
		background: var(--tint);
	}
	.verdict {
		border-width: 2px;
	}
	.verdict ul {
		margin-bottom: 0;
	}
	.verdict.concern {
		border-color: var(--concern);
		background: var(--concern-bg);
	}
	.verdict.unsure {
		border-color: var(--unsure);
		background: var(--unsure-bg);
	}
	.verdict.good {
		border-color: var(--good);
		background: var(--good-bg);
	}
	li {
		margin-bottom: 8px;
		max-width: 68ch;
	}
	.again {
		margin-top: 28px;
	}
	.already {
		margin-top: 48px;
		border-top: 1px solid var(--line);
	}
</style>
