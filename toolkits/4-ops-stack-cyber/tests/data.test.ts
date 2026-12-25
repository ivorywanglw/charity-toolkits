import { describe, expect, it } from 'vitest';
import { isIsoDate } from '../src/lib/dates';
import { firstQuestions, questions } from '../src/lib/questions';
import { findTool, isFunctionId, library } from '../src/lib/tech-library';

describe('question list', () => {
	it('has unique keys, complete guidance and six to ask first', () => {
		expect(new Set(questions.map((q) => q.key)).size).toBe(questions.length);
		expect(firstQuestions).toHaveLength(6);
		for (const q of questions) {
			for (const part of [q.topic, q.text, q.why, q.good, q.red]) expect(part.trim()).not.toBe('');
		}
	});

	it('touches all five Cyber Essentials controls', () => {
		expect(new Set(questions.flatMap((q) => q.control ?? [])).size).toBe(5);
	});
});

describe('Tech Library', () => {
	it('has unique ids and names that each lead to one tool', () => {
		expect(new Set(library.tools.map((t) => t.id)).size).toBe(library.tools.length);
		for (const tool of library.tools) {
			for (const name of [tool.name, ...tool.aliases]) expect(findTool(name)?.id).toBe(tool.id);
		}
	});

	it('finds a tool by plan names, and never by its first word alone', () => {
		const found = (name: string) => findTool(name)?.id;
		expect(found('Zoom Pro (annual)')).toBe('zoom');
		expect(found('Canva Pro x3')).toBe('canva');
		expect(found('Slack Pro - 12 users')).toBe('slack');
		expect(found('Office 365 E3')).toBe('microsoft-365');
		for (const other of [
			'Sage 200',
			'Sage Payroll',
			'Zoom Phone',
			'Office chairs 2024',
			'Pro',
			'',
		]) {
			expect(found(other), other).toBeUndefined();
		}
	});

	it('uses known jobs and does not list the main job twice', () => {
		for (const tool of library.tools) {
			expect([tool.job, ...tool.alsoIncludes].every(isFunctionId)).toBe(true);
			expect(tool.alsoIncludes).not.toContain(tool.job);
		}
	});

	it('gives every charity offer a secure link and the date it was checked', () => {
		for (const { charityOffer: offer } of library.tools) {
			if (!offer) continue;
			expect(offer.url).toMatch(/^https:\/\//);
			expect(isIsoDate(offer.checked)).toBe(true);
			expect(offer.checked <= library.updated).toBe(true);
		}
	});
});
