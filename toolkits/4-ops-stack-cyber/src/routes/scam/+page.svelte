<script lang="ts">
	import { tick } from 'svelte';
	import CopyText from '#lib/components/CopyText.svelte';
	import { store } from '#lib/store.svelte.ts';
	import { chosenLabel, decide, handover, steps, type Answers, type StepId } from '#lib/scam.ts';

	// Kept in memory only: closing or reloading the page forgets the answers.
	let answers = $state<Partial<Answers>>({});
	let position = $state(0);
	let shownAt = -Infinity;
	let heading = $state<HTMLHeadingElement>();

	const step = $derived(steps[position]);
	const allAnswered = $derived(steps.every(({ id }) => answers[id]));
	const complete = $derived(!step && allAnswered ? (answers as Answers) : null);
	const advice = $derived(complete && decide(complete));

	const verdicts = {
		stop: { title: 'Stop. Treat this as a scam.', tone: 'concern' },
		check: { title: 'Don’t act on it yet. Check first.', tone: 'unsure' },
		confirmed: { title: 'The sender confirmed it. Take care before you act.', tone: 'unsure' },
		clear: { title: 'No warning signs found, but stay careful.', tone: '' },
	} as const;

	async function go(to: number) {
		position = to;
		shownAt = performance.now();
		await tick();
		heading?.focus();
	}

	/** Long enough to swallow a double-click, which would otherwise answer the next question too. */
	const IGNORE_CLICKS_MS = 700;

	function choose(event: MouseEvent, id: StepId, value: string) {
		// Keyboards and screen readers send clicks with a detail of 0, and focus has moved by then.
		if (event.detail > 0 && performance.now() - shownAt < IGNORE_CLICKS_MS) return;
		answers = { ...answers, [id]: value };
		// Someone changing one answer goes straight back to the result.
		go(allAnswered ? steps.length : position + 1);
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
		{#if !store.ready}
			<p class="loading">
				This page is still loading. If you can’t choose an answer soon, load it again.
			</p>
		{/if}
		<div class="options">
			{#each step.options as { value, label } (value)}
				<button
					class="option"
					disabled={!store.ready}
					onclick={(event) => choose(event, step.id, value)}
				>
					{label}
				</button>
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
			<li>Don’t reply, click, open, install or pay. If it is a call, hang up.</li>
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
	{:else if advice.outcome === 'confirmed'}
		<ol>
			<li>
				Make sure the number you called came from your own records or their official website. If it
				came from the message, treat this as not checked.
			</li>
			{#if complete.asks === 'money'}
				<li>On that call, have them read out the bank details and the amount. Both must match.</li>
			{:else if complete.asks === 'people'}
				<li>Send only the details they need, in the way your charity normally shares them.</li>
			{:else if complete.asks === 'remote'}
				<li>Give access only during a call that you made, and watch what they do.</li>
			{/if}
			<li>Show a second person the points above, and act only if they agree.</li>
		</ol>
	{:else}
		<ul>
			{#if complete.asks === 'open'}
				<li>
					Don’t sign in from the link. If it leads to a sign-in page, close it and go to the site
					the way you normally do.
				</li>
			{:else if complete.asks === 'ring'}
				<li>Don’t ring the number in the message. Use one from your own records.</li>
			{:else if complete.asks === 'reply'}
				<li>Don’t reply with passwords, bank details or anything about other people.</li>
			{/if}
			<li>
				These questions can’t prove a message is genuine. Sender names and numbers can be faked, and
				real mailboxes get broken into. If something still feels wrong, call the sender.
			</li>
			<li>If it later asks for money, a password or personal details, check it again.</li>
		</ul>
	{/if}

	<h2>Your answers</h2>
	<dl class="answers">
		{#each steps as answered, index (answered.id)}
			<div>
				<dt>{answered.question}</dt>
				<dd>
					{chosenLabel(answered, complete)}
					<button
						class="link-button"
						aria-label="Change: {answered.question}"
						onclick={() => go(index)}
					>
						Change
					</button>
				</dd>
			</div>
		{/each}
	</dl>

	{#if advice.outcome !== 'clear'}
		<h2>Pass it on</h2>
		<p>This note has your answers and not the message itself.</p>
		<CopyText label="Note for your manager" text={handover(complete, advice)} />
	{/if}
	<div class="row again">
		<button class="button" onclick={restart}>Check another message</button>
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
			<strong>Let someone control your computer:</strong> disconnect it from the internet and turn it
			off. Then tell whoever looks after your IT, and your bank if you use it for banking.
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
		border: 2px solid var(--line-strong);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.option:disabled {
		color: var(--muted);
		cursor: default;
	}
	/*
	 * Only on a slow connection. It lies over the page, because people press an answer as soon as it
	 * goes: if the answers moved then, they would give the wrong one.
	 */
	.loading {
		position: fixed;
		inset: auto 0 0;
		max-width: none;
		margin: 0;
		padding: 16px;
		border-top: 2px solid var(--line-strong);
		background: var(--surface);
		font-weight: 600;
		text-align: center;
		animation: appear 0s 1.5s backwards;
	}
	@keyframes appear {
		from {
			visibility: hidden;
		}
	}
	.option:not(:disabled):hover {
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	.verdict {
		border: 2px solid var(--line-strong);
	}
	.verdict ul {
		margin-bottom: 0;
	}
	.verdict.concern {
		border-color: var(--bad);
		background: var(--bad-soft);
	}
	.verdict.unsure {
		border-color: var(--warn);
		background: var(--warn-soft);
	}
	li {
		margin-bottom: 8px;
		max-width: 68ch;
	}
	.answers div {
		padding: 10px 0;
		border-top: 1px solid var(--line);
	}
	.answers dt {
		color: var(--muted);
	}
	.answers dd {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		align-items: baseline;
		justify-content: space-between;
		margin: 0;
	}
	.again {
		margin-top: 28px;
	}
	.already {
		margin-top: 48px;
		border-top: 1px solid var(--line);
	}
</style>
