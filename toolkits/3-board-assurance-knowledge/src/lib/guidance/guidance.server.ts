/**
 * The committed snapshot of Charity Commission guidance. Server-only, so pages carry
 * just the sections they use. Every route is prerendered, so this runs at build time
 * and a broken quote stops the build.
 */
import { validateTopics } from '#lib/rules/validate.js';
import { DUTIES, TOPICS } from '#lib/rules/topics.js';
import snapshot from '../../../data/guidance.json';
import type { Topic } from '#lib/rules/types.js';
import type { Guidance, GuidanceSection, GuidanceSource } from './types.js';

export const guidance: Guidance = snapshot;

const problems = validateTopics(TOPICS, DUTIES, guidance);
if (problems.length > 0) {
	throw new Error(`The rule matrix does not match the guidance:\n${problems.join('\n')}`);
}

const sections = new Map(guidance.sections.map((section) => [section.id, section]));
const sources = new Map(guidance.sources.map((source) => [source.key, source]));

export function findSection(id: string): GuidanceSection | undefined {
	return sections.get(id);
}

export function sourceOf(section: GuidanceSection): GuidanceSource {
	const source = sources.get(section.source);
	if (!source) throw new Error(`Section ${section.id} has no source`);
	return source;
}

/** The day the Commission last changed any guidance that the topic's rules quote. */
export function guidanceUpdatedOn(topic: Topic): string {
	return topic.rules
		.map((rule) => sourceOf(findSection(rule.section)!).public_updated_at.slice(0, 10))
		.reduce((newest, date) => (date > newest ? date : newest));
}
