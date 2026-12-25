/** Runs the importer on the invented spreadsheets in data/test-files, against their right answers. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeCsv, readSoftwareCsv } from '../src/lib/csv';
import { findOffers, findOverlaps, jobOf, totalSpend } from '../src/lib/software';
import { findSupport } from '../src/lib/tech-library';

interface Case {
	file: string;
	tools: { name: string; annualCost: number | null }[];
	total: number;
	warningsMention: string[];
	mustNotContain?: string[];
	noOverlapFor?: string[];
	noOfferFor?: string[];
	supportEnds?: Record<string, string | null>;
}

const folder = new URL('../data/test-files/', import.meta.url);
const { cases } = JSON.parse(readFileSync(new URL('expected.json', folder), 'utf8')) as {
	cases: Case[];
};

/** expected.json allows two answers here. We multiply monthly and quarterly costs, and say so. */
const multiplied: Record<string, number> = { Zoom: 360, Jotform: 300 };

describe.each(cases)('$file', (expected) => {
	const bytes = readFileSync(new URL(expected.file, folder));
	const { tools, warnings } = readSoftwareCsv(decodeCsv(new Uint8Array(bytes).buffer));
	const alternative = expected.file.startsWith('05');

	it('gives the right list and total', () => {
		const wanted = expected.tools.map((tool) =>
			alternative ? { ...tool, annualCost: tool.annualCost ?? multiplied[tool.name] } : tool,
		);
		expect(tools.map(({ id: _, ...tool }) => ({ ...tool, job: null }))).toEqual(
			wanted.map((tool) => ({ ...tool, job: null })),
		);
		expect(tools.map(jobOf)).toEqual(expected.tools.map((tool) => (tool as { job?: string }).job));
		expect(totalSpend(tools).total).toBeCloseTo(alternative ? 960 : expected.total, 2);
	});

	it('warns about what it could not take at face value', () => {
		for (const words of expected.warningsMention) expect(warnings.join('\n')).toContain(words);
		if (!expected.warningsMention.length) expect(warnings).toEqual([]);
		for (const words of expected.mustNotContain ?? []) {
			expect(JSON.stringify([tools, warnings])).not.toContain(words);
		}
	});

	it('matches the right products', () => {
		const overlaps = findOverlaps(tools).map(({ job }) => job as string);
		for (const job of expected.noOverlapFor ?? []) expect(overlaps).not.toContain(job);
		const offers = findOffers(tools).map(({ tool }) => tool.name);
		for (const name of expected.noOfferFor ?? []) expect(offers).not.toContain(name);
		for (const [name, date] of Object.entries(expected.supportEnds ?? {})) {
			expect(findSupport(name).map(({ supportEnds }) => supportEnds)).toEqual(date ? [date] : []);
		}
	});
});
