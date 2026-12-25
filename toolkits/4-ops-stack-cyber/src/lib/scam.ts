/**
 * Six questions about a suspicious message, and fixed rules that turn the answers into advice.
 * There is no scoring and no AI: `decide` can be read from top to bottom, and the tests run it
 * against every possible set of answers.
 *
 * Based on the NCSC's signs of a scam (https://www.ncsc.gov.uk/collection/phishing-scams/spot-scams)
 * and Take Five's advice on invoice and mandate fraud
 * (https://www.takefive-stopfraud.org.uk/protect-yourself/invoice-and-mandate/).
 */

export const steps = [
	{
		id: 'asks',
		question: 'What does the message want you to do?',
		hint: 'If it asks for more than one thing, choose the one highest up this list.',
		options: [
			{ value: 'secret', label: 'Give a password, PIN or security code' },
			{ value: 'remote', label: 'Install something, or let someone control your computer' },
			{ value: 'money', label: 'Pay money, buy gift cards or change bank details' },
			{ value: 'people', label: 'Send personal details about staff, volunteers or service users' },
			{ value: 'open', label: 'Open a link, attachment or QR code' },
			{ value: 'ring', label: 'Ring a number' },
			{ value: 'reply', label: 'Reply to it' },
			{ value: 'nothing', label: 'None of these' },
		],
	},
	{
		id: 'expected',
		question: 'Were you expecting it?',
		hint: 'For example, an invoice for something you know was ordered.',
		options: [
			{ value: 'yes', label: 'Yes' },
			{ value: 'no', label: 'No, it came out of the blue' },
			{ value: 'unsure', label: 'Not sure' },
		],
	},
	{
		id: 'sender',
		question: 'Is the sender’s full address or number the one you already have for them?',
		hint: 'Names and caller ID can be faked. Compare every letter with your own records, not with the message.',
		options: [
			{ value: 'same', label: 'Yes, it matches our records exactly' },
			{ value: 'different', label: 'No, something is different' },
			{ value: 'unsure', label: 'Not sure, or we have no record of them' },
		],
	},
	{
		id: 'pressure',
		question: 'Is it rushing you, worrying you or asking you to keep it quiet?',
		hint: 'For example, “today or you will be fined”, “I’m in a meeting, don’t call” or “keep this between us”.',
		options: [
			{ value: 'no', label: 'No' },
			{ value: 'yes', label: 'Yes' },
			{ value: 'unsure', label: 'Not sure' },
		],
	},
	{
		id: 'changed',
		question: 'Is anything different from last time?',
		hint: 'For example, new bank details, an unusual amount, or a way of writing that does not sound like them.',
		options: [
			{ value: 'no', label: 'No, it all looks as usual' },
			{ value: 'yes', label: 'Yes, something has changed' },
			{ value: 'unsure', label: 'Not sure, or there was no last time' },
		],
	},
	{
		id: 'checked',
		question: 'Have you asked the sender about it another way?',
		hint: 'Call a number from your own records or their official website. Never use a number, link or reply address from the message.',
		options: [
			{ value: 'no', label: 'Not yet' },
			{ value: 'denied', label: 'Yes, and they did not send it' },
			{ value: 'theirs', label: 'Yes, but with a number, link or address from the message' },
			{ value: 'confirmed', label: 'Yes, with details we already had, and they confirmed it' },
		],
	},
] as const;

type Step = (typeof steps)[number];
export type StepId = Step['id'];
export type Answers = { [S in Step as S['id']]: S['options'][number]['value'] };

/**
 * confirmed: the real sender says it is genuine, but there were warning signs or it asks for
 * something risky. clear: no answer raised a sign or a doubt, and it asks for nothing risky.
 */
export type Outcome = 'stop' | 'check' | 'confirmed' | 'clear';

export interface Advice {
	outcome: Outcome;
	/** Why, in the order that matters most. Never empty. */
	reasons: string[];
}

export function decide(answers: Answers): Advice {
	const stop: string[] = [];
	if (answers.checked === 'denied') {
		stop.push('The person it claims to be from says they did not send it.');
	}
	if (answers.asks === 'secret') {
		stop.push(
			'It asks for a password, PIN or security code. No genuine organisation needs you to send one.',
		);
	}
	if (stop.length) return { outcome: 'stop', reasons: stop };

	const confirmed = answers.checked === 'confirmed';
	const signs: string[] = [];
	if (answers.asks === 'remote') {
		signs.push(
			'It wants to install something or control your computer. Fake IT support does this.',
		);
	}
	// A real mailbox can be broken into, so these need care even with no other sign.
	if (answers.asks === 'money') signs.push('It is about money.');
	if (answers.asks === 'people') signs.push('It asks for people’s personal details.');
	if (answers.checked === 'theirs') {
		signs.push('You used contact details from the message, so a scammer may have answered.');
	}
	if (answers.sender === 'different') {
		signs.push('The sender’s address or number is not the one you have.');
	}
	if (answers.pressure === 'yes') {
		signs.push('It is rushing you, worrying you or asking for secrecy.');
	}
	if (answers.changed === 'yes') signs.push('Something has changed since last time.');
	if (answers.expected === 'no') signs.push('You were not expecting it.');
	if (answers.sender === 'unsure') {
		signs.push('You could not match the sender to your own records.');
	}
	if (answers.pressure === 'unsure') {
		signs.push('You were not sure whether it is putting pressure on you.');
	}
	if (answers.changed === 'unsure') signs.push('You could not compare it with an earlier message.');
	if (answers.expected === 'unsure') signs.push('You were not sure whether to expect it.');

	if (!signs.length) {
		return {
			outcome: 'clear',
			reasons: ['Your answers did not show any of the usual warning signs.'],
		};
	}
	if (confirmed) {
		return {
			outcome: 'confirmed',
			reasons: ['The sender confirmed it when you contacted them another way.', ...signs],
		};
	}
	const unexpectedRemote = answers.asks === 'remote' && answers.expected !== 'yes';
	const wrongSenderRushing = answers.sender === 'different' && answers.pressure === 'yes';
	return { outcome: unexpectedRemote || wrongSenderRushing ? 'stop' : 'check', reasons: signs };
}

export function chosenLabel(step: Step, answers: Answers): string {
	return step.options.find((option) => option.value === answers[step.id])!.label;
}

/** What the volunteer can pass to a manager. It holds the answers and never the message itself. */
export function handover(answers: Answers, advice: Advice): string {
	const lines = steps.map((step) => `- ${step.question} ${chosenLabel(step, answers)}`);
	const heading = {
		stop: 'I think we have been sent a scam message.',
		check: 'I have a message that needs checking before anyone acts on it.',
		confirmed:
			'The sender confirmed this message, but it needs a second person before anyone acts.',
		clear: 'I checked a message and found no warning signs.',
	}[advice.outcome];
	return [heading, '', ...lines, '', 'I have not included the message itself.'].join('\n');
}
