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

	it('treats a wrong address with pressure as a scam, and neither one alone', () => {
		const outcome = (part: Partial<Answers>) => decide({ ...calm, ...part }).outcome;
		expect(outcome({ sender: 'different', pressure: 'yes' })).toBe('stop');
		expect(outcome({ sender: 'different', pressure: 'unsure' })).toBe('check');
		expect(outcome({ sender: 'unsure', pressure: 'yes' })).toBe('check');
		expect(outcome({ pressure: 'yes' })).toBe('check');
		expect(outcome({ sender: 'different' })).toBe('check');
	});

	it('gives each worrying answer its own reason', () => {
		const reason = (part: Partial<Answers>) => decide({ ...calm, ...part }).reasons;
		expect(reason({ asks: 'remote' })).toEqual([expect.stringContaining('control your computer')]);
		expect(reason({ asks: 'money' })).toEqual([expect.stringContaining('money')]);
		expect(reason({ asks: 'people' })).toEqual([expect.stringContaining('personal details')]);
		expect(reason({ asks: 'secret' })).toEqual([expect.stringContaining('password')]);
		expect(reason({ checked: 'theirs' })).toEqual([expect.stringContaining('from the message')]);
		expect(reason({ checked: 'denied' })).toEqual([expect.stringContaining('did not send it')]);
		expect(reason({ sender: 'different' })).toEqual([expect.stringContaining('is not the one')]);
		expect(reason({ sender: 'unsure' })).toEqual([expect.stringContaining('could not match')]);
		expect(reason({ pressure: 'yes' })).toEqual([expect.stringContaining('It is rushing you')]);
		expect(reason({ pressure: 'unsure' })).toEqual([
			expect.stringContaining('not sure whether it'),
		]);
		expect(reason({ changed: 'yes' })).toEqual([expect.stringContaining('has changed')]);
		expect(reason({ changed: 'unsure' })).toEqual([expect.stringContaining('could not compare')]);
		expect(reason({ expected: 'no' })).toEqual(['You were not expecting it.']);
		expect(reason({ expected: 'unsure' })).toEqual([expect.stringContaining('whether to expect')]);
	});
});

it('writes a note with every answer in it', () => {
	const answers: Answers = { ...calm, asks: 'money', changed: 'yes' };
	const note = handover(answers, decide(answers));
	expect(note).toContain('needs checking');
	expect(note).toContain('Pay money, buy gift cards or change bank details');
	for (const step of steps) expect(note).toContain(step.question);
});
