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
		expect(all).toHaveLength(5 * 3 * 3 * 3 * 3 * 3);
		for (const answers of all) expect(decide(answers).reasons.length).toBeGreaterThan(0);
	});

	it('always stops when the real sender denies it or it asks for a password', () => {
		for (const answers of all) {
			if (answers.checked === 'denied' || answers.asks === 'secret') {
				expect(decide(answers).outcome).toBe('stop');
			}
		}
	});

	it('never clears money or personal details until the sender has confirmed them', () => {
		for (const answers of all) {
			if ((answers.asks === 'money' || answers.asks === 'people') && answers.checked === 'no') {
				expect(decide(answers).outcome).not.toBe('clear');
			}
		}
	});

	it('clears an unconfirmed message only when no answer raised a sign or a doubt', () => {
		for (const answers of all) {
			if (answers.checked !== 'no' || decide(answers).outcome !== 'clear') continue;
			expect({ ...answers, asks: 'nothing' }).toEqual(calm);
			expect(['nothing', 'open']).toContain(answers.asks);
		}
	});

	it('treats a wrong address with pressure as a scam', () => {
		expect(decide({ ...calm, sender: 'different', pressure: 'yes' }).outcome).toBe('stop');
	});

	it('trusts a call to the real sender over signs in the message', () => {
		const odd: Answers = { ...calm, asks: 'money', sender: 'different', pressure: 'yes' };
		expect(decide({ ...odd, checked: 'confirmed' }).outcome).toBe('clear');
	});
});

it('writes a note with every answer in it', () => {
	const answers: Answers = { ...calm, asks: 'money', changed: 'yes' };
	const note = handover(answers, decide(answers));
	expect(note).toContain('needs checking');
	expect(note).toContain('Pay money, buy gift cards or change bank details');
	for (const step of steps) expect(note).toContain(step.question);
});
