import type { Guidance } from '../guidance/types.js';
import type { Duty, PublishedRule, Topic } from './types.js';

/** Whether the quote is in the text, word for word. A two-part quote must be a list item under its lead-in line. */
export function quoteIsIn(text: string, quote: PublishedRule['quote']): boolean {
	const lines = text.split('\n');
	const [lead, item] = quote;
	if (item === undefined) return lines.some((line) => line.replace(/^- /, '').includes(lead));
	return lines.some((line, index) => {
		if (!line.endsWith(lead)) return false;
		for (const next of lines.slice(index + 1)) {
			if (!next.startsWith('- ')) return false;
			if (next === `- ${item}`) return true;
		}
		return false;
	});
}

/** CC3 section 1.1: "must" is a legal or regulatory requirement, "should" is expected good practice. */
export function labelFitsQuote(rule: PublishedRule): boolean {
	const words = rule.quote.join(' ');
	return rule.layer === 'law'
		? /\bmust\b/i.test(words)
		: /\bshould\b/i.test(words) && !/\bmust\b/i.test(words);
}

/** Returns every problem, so that one run shows all that a guidance refresh has broken. */
export function validateTopics(topics: Topic[], duties: Duty[], guidance: Guidance): string[] {
	const sections = new Map(guidance.sections.map((section) => [section.id, section.text]));
	// Elsewhere a "must" may be loose wording: the Commission's short safeguarding guide has
	// a "must" on insurance where its full guidance says "need".
	const definesMust = new Set(
		guidance.sources.filter((source) => source.defines_must_should).map((source) => source.key)
	);
	const problems: string[] = [];
	const seen = new Set<string>();

	const unique = (id: string) => {
		if (seen.has(id)) problems.push(`${id}: the id is used twice`);
		seen.add(id);
	};

	for (const duty of duties) {
		if (!sections.has(duty.section))
			problems.push(`duty ${duty.number}: no section ${duty.section}`);
	}
	for (const topic of topics) {
		unique(topic.id);
		for (const layer of ['law', 'good-practice'] as const) {
			if (!topic.rules.some((rule) => rule.layer === layer))
				problems.push(`${topic.id}: no ${layer} rule`);
		}
		for (const rule of topic.rules) {
			unique(rule.id);
			const text = sections.get(rule.section);
			if (text === undefined) problems.push(`${rule.id}: no section ${rule.section}`);
			else if (!quoteIsIn(text, rule.quote))
				problems.push(`${rule.id}: the quote is not in ${rule.section}`);
			if (!labelFitsQuote(rule))
				problems.push(`${rule.id}: the quote does not support "${rule.layer}"`);
			if (rule.layer === 'law' && !rule.caution && !definesMust.has(rule.section.split('#')[0]!))
				problems.push(`${rule.id}: ${rule.section} does not define "must", so add a caution`);
		}
		if (topic.reviewBasis) {
			const text = sections.get(topic.reviewBasis.section);
			if (!text?.includes(topic.reviewBasis.quote))
				problems.push(`${topic.id}: the review quote is not in ${topic.reviewBasis.section}`);
		}
	}
	return problems;
}
