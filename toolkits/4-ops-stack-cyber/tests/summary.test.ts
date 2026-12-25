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
		'Ask Larkspur IT (invented) the 2 first questions still unanswered.',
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
