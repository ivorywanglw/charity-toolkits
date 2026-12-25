import type { Answer, State } from '../src/lib/state';

// Types only: the browser tests load this file outside Vite, which cannot import the JSON data.
const blank: Answer = { reply: '', verdict: null, promise: '', promiseDue: '', updated: '' };

/** Invented data: one supplier with a mix of answers, and two tools. */
export function exampleState(): State {
	return {
		version: 1,
		charity: 'Riverside Food Bank (invented)',
		charityNumber: '',
		register: '',
		suppliers: [
			{
				id: '11111111-1111-4111-8111-111111111111',
				name: 'Larkspur IT (invented)',
				services: 'Email and laptops',
				answers: {
					'backups-restore': {
						reply: 'We back up every night.',
						verdict: 'concern',
						promise: 'Test a full restore and send the result',
						promiseDue: '2027-01-31',
						updated: '2026-12-20',
					},
					mfa: {
						...blank,
						reply: 'Yes, for everyone.',
						verdict: 'good',
						updated: '2026-12-20',
					},
					updates: { ...blank, verdict: 'concern', updated: '2026-12-20' },
					exit: { ...blank, reply: 'It is in the contract.', updated: '2026-12-20' },
				},
			},
		],
		tools: [
			{
				id: '22222222-2222-4222-8222-222222222222',
				name: 'Mailchimp',
				job: 'newsletter',
				annualCost: 240,
				seatsPaid: 3,
				seatsUsed: 2,
				renews: '2027-03-01',
				cancelBy: '',
			},
			{
				id: '33333333-3333-4333-8333-333333333333',
				name: 'Brevo',
				job: 'newsletter',
				annualCost: null,
				seatsPaid: null,
				seatsUsed: null,
				renews: '',
				cancelBy: '',
			},
		],
		exported: {},
		exportedAt: '',
	};
}
