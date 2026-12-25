import { expect, it } from 'vitest';
import { exportProblems, personalDetailsIn } from '../src/lib/exchange';
import { exampleState } from './example';

it('needs the charity’s name and a role that names nobody before an export', () => {
	const state = exampleState();
	expect(exportProblems(state, '')).toEqual({});
	expect(exportProblems(state, 'Treasurer')).toEqual({});
	expect(Object.keys(exportProblems(state, 'Dr Jane Example'))).toEqual(['role']);
	state.charityNumber = '1234567';
	expect(Object.keys(exportProblems(state, ''))).toEqual(['register']);
	state.register = 'GB-SC';
	expect(Object.keys(exportProblems(state, ''))).toEqual(['number']);
	state.charityNumber = '';
	state.charity = ' ';
	expect(Object.keys(exportProblems(state, 'jo@example.org'))).toEqual(['charity', 'role']);
});

it('says where an export would quote someone’s details', () => {
	const state = exampleState();
	expect(personalDetailsIn(state)).toEqual([]);

	const { answers } = state.suppliers[0]!;
	answers['backups-restore']!.reply = 'Ask Mr Example.';
	answers['backups-restore']!.promise = 'Ring 020 7946 0018 to book it';
	// This reply has no verdict, so the export leaves it out.
	answers.exit!.reply = 'Write to jo@example.org.';
	state.tools[0]!.name = 'Mailbox jo@example.org';
	expect(personalDetailsIn(state)).toEqual([
		'Larkspur IT (invented), Backups: reply. It may have a person’s name.',
		'Larkspur IT (invented), Backups: agreed action. It may have a phone number.',
		'The name “Mailbox jo@example.org”. It may have an email address.',
	]);
});
