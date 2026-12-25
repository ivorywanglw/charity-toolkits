import { expect, it } from 'vitest';
import { emptyState } from '../src/lib/state';
import { buildSummary, questionsEmail } from '../src/lib/summary';
import { exampleState } from './example';

it('puts concerns first, each with the reply and what happens next', () => {
	const { concerns, suppliers } = buildSummary(exampleState(), '2026-12-25');
	const supplier = 'Larkspur IT (invented)';
	expect(concerns).toEqual([
		{
			supplier,
			question: 'When did you last test restoring our data from a backup, and what happened?',
			reply: 'We back up every night.',
			next: 'Agreed by 31 January 2027: Test a full restore and send the result',
		},
		{
			supplier,
			question:
				'How quickly do you install security updates on our laptops, servers and network equipment?',
			reply: '',
			next: 'No fix agreed yet.',
		},
	]);
	expect(suppliers[0]!.good).toHaveLength(1);
});

it('lists everything else to chase or decide', () => {
	expect(buildSummary(exampleState(), '2026-12-25').actions).toEqual([
		'Decide whether Larkspur IT (invented)’s reply is good enough: If we leave you, how do we get our data, passwords and admin access back?',
		'Larkspur IT (invented) still has 2 of the 6 first questions to answer.',
		'Mailchimp renews on 1 March 2027.',
		'Mailchimp and Brevo may do the same job: email newsletters. Do you need both?',
		'Mailchimp has 1 seat nobody uses, about £80 a year. Can you drop it?',
	]);
});

it('follows an agreed action from no date, to overdue, to settled', () => {
	const state = exampleState();
	const backups = state.suppliers[0]!.answers['backups-restore']!;
	const summary = () => buildSummary(state, '2027-02-01');
	expect(summary().concerns[0]!.next).toBe(
		'This was due on 31 January 2027. Check it was done: Test a full restore and send the result',
	);
	backups.verdict = 'unsure';
	expect(summary().actions[0]).toContain('This was due on 31 January 2027.');
	backups.promiseDue = '';
	expect(summary().actions).toContain(
		'Larkspur IT (invented). Agreed, with no date yet: Test a full restore and send the result',
	);
	backups.verdict = 'good';
	expect(JSON.stringify([summary().concerns, summary().actions])).not.toContain('full restore');
});

it('says when a good mark has no reply behind it', () => {
	const state = exampleState();
	state.suppliers[0]!.answers.mfa!.reply = ' ';
	expect(buildSummary(state, '2026-12-25').actions).toContain(
		'Larkspur IT (invented): 1 answer marked good with no reply recorded. Write down what they said, so you can show it.',
	);
});

it('puts what is overdue first, and does not count today as overdue', () => {
	const state = exampleState();
	state.tools[1]!.renews = '2027-01-30';
	state.tools.push({ ...state.tools[1]!, name: 'Windows 10 Pro', job: null, renews: '' });
	const { concerns, actions } = buildSummary(state, '2027-01-31');
	expect(concerns[0]!.next).toContain('Agreed by 31 January 2027');
	expect(actions[0]).toBe('Brevo: the renewal date you entered, 30 January 2027, has passed.');
	expect(actions[1]).toContain('Windows 10 Pro: free security updates for Windows 10 stopped on');
});

it('asks about numbers that cannot be right', () => {
	const state = exampleState();
	state.tools[0]!.seatsUsed = 40;
	expect(buildSummary(state, '2026-12-25').actions).toContain(
		'Mailchimp: 40 seats in use but only 3 paid for. Check both numbers.',
	);
});

it('has nothing to say about an empty check', () => {
	expect(buildSummary(emptyState(), '2026-12-25').actions).toEqual([]);
});

it('ignores answers to questions this version does not have', () => {
	const state = exampleState();
	state.suppliers[0]!.answers = { retired: { ...state.suppliers[0]!.answers.mfa! } };
	expect(buildSummary(state, '2026-12-25').suppliers[0]!.good).toEqual([]);
});

it('writes a numbered email', () => {
	const email = questionsEmail('Larkspur', '', ['mfa', 'unknown', 'exit']);
	expect(email).toContain('1. Is multi-factor authentication');
	expect(email).toContain('2. If we leave you');
	expect(email).toContain('[Your charity]');
});
