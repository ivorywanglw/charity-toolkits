import { describe, expect, it } from 'vitest';
import guidance from '../data/guidance.json';
import questions from '../data/questions.json';
import {
	createIndex,
	searchGuidance,
	unknownWords,
	type SearchEntry
} from '../src/lib/guidance/search.js';

const plain: SearchEntry[] = guidance.sections.map(({ id, title, source, text }) => ({
	id,
	title,
	source,
	text
}));
const index = createIndex<SearchEntry>(
	plain.map((entry) => ({
		...entry,
		questions: questions
			.filter(({ answers }) => answers.some(({ section }) => section === entry.id))
			.map(({ question }) => question)
	}))
);

const firstThree = (from: typeof index, query: string) =>
	searchGuidance(from, query, 3).map(({ id }) => id);

describe('guidance search', () => {
	it.each(questions)('answers “$question” in the first three', ({ question, answers }) => {
		const found = firstThree(index, question);
		expect(answers.some(({ section }) => found.includes(section))).toBe(true);
	});

	it('answers most of the questions from the guidance’s own words', () => {
		const withoutQuestions = createIndex(plain);
		const answered = questions.filter(({ question, answers }) => {
			const found = firstThree(withoutQuestions, question);
			return answers.some(({ section }) => found.includes(section));
		});
		expect(answered.length).toBeGreaterThanOrEqual(30);
	});

	it('understands everyday words that the guidance does not use', () => {
		expect(firstThree(index, 'can we borrow from the treasurer')).toContain(
			'cc8#taking-out-loans-including-loans-from-trustees'
		);
	});

	it.each(['safeg', 'safeguardi', 'safeguarding', 'safegaurding'])(
		'finds safeguarding from “%s”',
		(query) => {
			expect(firstThree(index, query)[0]).toMatch(/^safeguarding-full#/);
		}
	);

	it('finds nothing for a subject the guidance leaves out, and says which word it lacks', () => {
		expect(searchGuidance(index, 'football')).toEqual([]);
		expect(unknownWords(index, 'Do we need to register for VAT?')).toEqual(['vat']);
		expect(unknownWords(index, 'pay a trustee')).toEqual([]);
		expect(unknownWords(index, 'safeguardi')).toEqual([]);
	});
});
