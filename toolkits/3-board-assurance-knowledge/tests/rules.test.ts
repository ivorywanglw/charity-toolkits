import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EMPTY_CHARITY, type Profile } from '#lib/charity/types.js';
import type { Guidance } from '#lib/guidance/types.js';
import { reach } from '#lib/rules/applies.js';
import { DUTIES, GOVERNANCE_CODE, TOPICS } from '#lib/rules/topics.js';
import type { PublishedRule, Topic } from '#lib/rules/types.js';
import { labelFitsQuote, quoteIsIn, validateTopics } from '#lib/rules/validate.js';

const guidance: Guidance = JSON.parse(
	readFileSync(new URL('../data/guidance.json', import.meta.url), 'utf8')
);

describe('the rule matrix', () => {
	it('matches the guidance, word for word', () => {
		expect(validateTopics(TOPICS, DUTIES, guidance)).toEqual([]);
	});

	it('covers all six duties and all eight principles of the Governance Code', () => {
		expect(new Set(TOPICS.map((topic) => topic.duty)).size).toBe(6);
		expect(GOVERNANCE_CODE.principles).toHaveLength(8);
		expect(new Set(TOPICS.flatMap((topic) => topic.codePrinciples)).size).toBe(8);
	});
});

describe('quoteIsIn', () => {
	const text = 'Intro line. You must:\n- keep records\n- tell us\nYou should:\n- plan ahead';

	it('accepts a sentence and a list item under its own lead-in', () => {
		expect(quoteIsIn(text, ['Intro line.'])).toBe(true);
		expect(quoteIsIn(text, ['You must:', 'tell us'])).toBe(true);
	});

	it('rejects an item that belongs to another lead-in', () => {
		expect(quoteIsIn(text, ['You must:', 'plan ahead'])).toBe(false);
		expect(quoteIsIn(text, ['You should:', 'keep records'])).toBe(false);
	});

	it('rejects a list item that is only quoted in part', () => {
		expect(quoteIsIn(text, ['You must:', 'keep'])).toBe(false);
	});
});

describe('validateTopics', () => {
	const rule = (over: Partial<PublishedRule>): PublishedRule => ({
		id: 'r',
		layer: 'law',
		plain: 'p',
		section: 'cc3#1',
		quote: ['You must act.'],
		...over
	});
	const corpus = {
		sources: [{ key: 'cc3', defines_must_should: true }],
		sections: [{ id: 'cc3#1', text: 'You must act.\nYou should plan.' }]
	} as unknown as Guidance;
	const topic = (rules: PublishedRule[]) => ({ id: 't', rules }) as unknown as Topic;
	const should = rule({ id: 'q', layer: 'good-practice', quote: ['You should plan.'] });

	it('passes a sound topic', () => {
		expect(validateTopics([topic([rule({}), should])], [], corpus)).toEqual([]);
	});

	it.each([
		['a missing section', rule({ section: 'cc3#2' })],
		['a changed quote', rule({ quote: ['You must act now.'] })],
		['good practice labelled as law', rule({ quote: ['You should plan.'] })]
	])('reports %s', (_, broken) => {
		expect(validateTopics([topic([broken, should])], [], corpus)).toHaveLength(1);
	});

	it('wants a caution when the source does not define "must"', () => {
		const short = {
			...corpus,
			sections: [{ id: 'short#1', text: 'You must act.' }, ...corpus.sections]
		};
		const loose = rule({ section: 'short#1' });
		const check = (law: PublishedRule) =>
			validateTopics([topic([law, should])], [], short as unknown as Guidance);
		expect(check(loose)).toHaveLength(1);
		expect(check({ ...loose, caution: 'Not defined there.' })).toEqual([]);
	});

	it('does not call a "must" good practice', () => {
		expect(labelFitsQuote(rule({ layer: 'good-practice' }))).toBe(false);
	});
});

describe('reach', () => {
	const profile = (over: Partial<Profile>): Profile => ({ ...EMPTY_CHARITY.profile, ...over });

	it('depends when the charity has not said', () => {
		expect(reach('registered', profile({}))).toBe('depends');
		expect(reach('income-over-10k-or-cio', profile({ registered: true }))).toBe('depends');
	});

	it('treats every CIO as filing a full return, whatever its income', () => {
		const cio = profile({ registered: true, structure: 'cio' });
		expect(reach('income-over-10k-or-cio', cio)).toBe('applies');
		expect(reach('income-over-25k-or-cio', cio)).toBe('applies');
		expect(reach('income-up-to-10k', cio)).toBe('does-not-apply');
	});

	it('follows the income bands for other charities', () => {
		const trust = profile({ registered: true, structure: 'trust', incomeBand: '10k-to-25k' });
		expect(reach('income-over-10k', trust)).toBe('applies');
		expect(reach('income-over-25k-or-cio', trust)).toBe('does-not-apply');
	});

	it('does not reach an unregistered charity', () => {
		const small = profile({ registered: false });
		expect(reach('registered', small)).toBe('does-not-apply');
		expect(reach('income-over-10k', small)).toBe('does-not-apply');
	});
});
