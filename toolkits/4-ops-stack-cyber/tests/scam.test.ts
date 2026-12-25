import { describe, expect, it } from 'vitest';
import { decide, handover, steps, type Answers } from '../src/lib/scam';

/** Every possible set of answers. */
const all = steps.reduce<Partial<Answers>[]>(
	(sets, step) =>
		sets.flatMap((set) => step.options.map(({ value }) => ({ ...set, [step.id]: value }))),
	[{}],
) as Answers[];

const calm: Answers = {
	asks: 'nothing',
	expected: 'yes',
	sender: 'same',
	pressure: 'no',
	changed: 'no',
	checked: 'no',
};

describe('decide', () => {
	it('covers every combination and always gives a reason', () => {
		expect(all).toHaveLength(8 * 3 * 3 * 3 * 3 * 4);
		for (const answers of all) expect(decide(answers).reasons.length).toBeGreaterThan(0);
	});

	it('always stops when the real sender denies it or it asks for a password', () => {
		for (const answers of all) {
			if (answers.checked === 'denied' || answers.asks === 'secret') {
				expect(decide(answers).outcome).toBe('stop');
			}
		}
	});

	it('says it found no warning signs only when no answer raised one', () => {
		const cleared = all.filter((answers) => decide(answers).outcome === 'clear');
		for (const answers of cleared) {
			expect({ ...answers, asks: 'nothing', checked: 'no' }).toEqual(calm);
			expect(['open', 'ring', 'reply', 'nothing']).toContain(answers.asks);
			expect(['no', 'confirmed']).toContain(answers.checked);
		}
		expect(cleared).toHaveLength(8);
	});

	it('keeps listing the warning signs after the sender confirms', () => {
		for (const answers of all) {
			if (answers.checked !== 'confirmed' || answers.asks === 'secret') continue;
			const before = decide({ ...answers, checked: 'no' });
			if (before.outcome === 'clear') continue;
			const after = decide(answers);
			expect(after.outcome).toBe('confirmed');
			expect(after.reasons.slice(1)).toEqual(before.reasons);
		}
	});

	it('does not count a check made with contact details from the message', () => {
		for (const answers of all) {
			if (answers.checked === 'theirs') {
				expect(['stop', 'check']).toContain(decide(answers).outcome);
			}
		}
	});

	it('stops unexpected requests to control a computer', () => {
		expect(decide({ ...calm, asks: 'remote', expected: 'no' }).outcome).toBe('stop');
		expect(decide({ ...calm, asks: 'remote', expected: 'unsure' }).outcome).toBe('stop');
		expect(decide({ ...calm, asks: 'remote' }).outcome).toBe('check');
	});

	it('treats a wrong address with pressure as a scam', () => {
		expect(decide({ ...calm, sender: 'different', pressure: 'yes' }).outcome).toBe('stop');
	});
});

it('writes a note with every answer in it', () => {
	const answers: Answers = { ...calm, asks: 'money', changed: 'yes' };
	const note = handover(answers, decide(answers));
	expect(note).toContain('needs checking');
	expect(note).toContain('Pay money, buy gift cards or change bank details');
	for (const step of steps) expect(note).toContain(step.question);
});
