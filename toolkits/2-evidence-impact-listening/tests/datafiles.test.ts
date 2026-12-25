import { describe, expect, it } from 'vitest';
import { buildExchange } from '../src/lib/exchange';
import type { Figure } from '../src/lib/figures';
import { loadProject, saveProject, type Project } from '../src/lib/project';
import { replaceFile } from '../src/lib/replace';
import { buildReport, figuresShown } from '../src/lib/report';
import { TEMPLATES } from '../src/lib/templates';
import { addSent, decideWithheld, rowKey } from '../src/lib/withholding';
import { breakdown, project, share, source, total } from './helpers';

/** Random work that is downloaded as data several times, as somebody who keeps every file sees it. */

const REPORTS = ['small-grant-end', 'council-revenue-grant'];
/** A question that only one of the two reports asks. */
const TOPICS = ['challenges', 'volunteers'];

interface Sent {
	id: string;
	kind: string;
	state: string;
	supersedes: string | null;
	attribute?: string;
	value?: number | string | null;
}

function randomFrom(seed: number) {
	return (n: number) => (seed = (seed * 48271) % 2147483647) % n;
}

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const table = (counts: number[], version: number) => {
	const rows = counts.map((n, i) => `${'abcd'[i]},${n}`).join('\n');
	const sum = counts.reduce((a, b) => a + b, 0);
	return source(`Group,People\n${rows}\nTotal,${sum}`, uuid(version));
};

function begin(counts: number[]): Project {
	const id = uuid(0);
	const last = counts.length + 1;
	const figures: Figure[] = [
		breakdown('Rows', `B2:B${last}`, 'people', id),
		total('All', `B${last + 1}`, 'people', id),
		total('Pair', 'B2:B3', 'people', id),
		share('Rest', 'All', 'Pair', 'difference'),
		share('Share', 'Pair', 'All')
	];
	return project({ sources: [table(counts, 0)], reports: REPORTS, figures });
}

/** Shows some of the figures in one report, and downloads its data. */
function download(work: Project, which: number, ids: string[]) {
	const templateId = REPORTS[which]!;
	const next: Project = {
		...work,
		answers: { ...work.answers, [TOPICS[which]!]: { text: 'Text', figures: ids } },
		approvals: { [templateId]: { role: 'Manager', at: '2026-12-25T10:00:00.000Z', digest: '' } }
	};
	const withheld = decideWithheld(next, figuresShown(next));
	const template = TEMPLATES.find(({ id }) => id === templateId)!;
	const report = buildReport(next, template, withheld);
	const { file, exported } = buildExchange(next, report, withheld, '0');
	const figureIds = report.notes.map((note) => note.figureId);
	const sent = addSent(next, { templateId, title: 'T', figureIds }, withheld);
	return { records: file.records as Sent[], withheld, work: { ...sent, exported } };
}

describe('data files read one after another', () => {
	it('leave one current record for each fact, whatever happens to the work in between', () => {
		const random = randomFrom(5);
		const seenStates = { confirmed: 0, withdrawn: 0, replaced: 0, repeated: 0 };
		for (let round = 0; round < 150; round += 1) {
			const counts = () =>
				Array.from({ length: 4 }, () => (random(4) ? 5 + random(40) : random(5)));
			let work = begin(counts());
			const seen = new Map<string, Sent>();
			for (let step = 1; step <= 5; step += 1) {
				if (random(3) === 0) {
					work = replaceFile(work, work.sources[0]!.id, table(counts(), round * 10 + step)).project;
				}
				if (random(4) === 0) work = loadProject(saveProject(work));
				const ids = work.figures.map(({ id }) => id).filter(() => random(3) > 0);
				const { records, withheld, work: after } = download(work, random(2), ids);
				work = after;

				for (const record of records) {
					const before = seen.get(record.id);
					if (before) expect(record).toEqual(before);
					else if (record.supersedes) {
						expect(seen.has(record.supersedes)).toBe(true);
						seenStates.replaced += 1;
					}
					seenStates[before ? 'repeated' : (record.state as 'confirmed' | 'withdrawn')] += 1;
				}
				records.forEach((record) => seen.set(record.id, record));

				const gone = new Set([...seen.values()].map(({ supersedes }) => supersedes));
				const live = [...seen.values()].filter(
					({ id, state, kind }) => state === 'confirmed' && kind === 'statement' && !gone.has(id)
				);
				expect(new Set(live.map(({ attribute }) => attribute)).size).toBe(live.length);
				// Nothing that is withheld now is still standing in what this report gave.
				const rows = work.figures.find(({ id }) => id === 'Rows');
				if (!ids.includes('Rows') || rows?.kind !== 'breakdown') continue;
				rows.cells.forEach((cell, i) => {
					if (!withheld.has(rowKey(rows, [cell]))) return;
					expect(live.map(({ attribute }) => attribute)).not.toContain(`metric.rows_${'abcd'[i]}`);
				});
			}
		}
		for (const times of Object.values(seenStates)) expect(times).toBeGreaterThan(100);
	});

	it('never settle a small count, for a reader who tries every possibility', () => {
		const random = randomFrom(9);
		let small = 0;
		// What the page prints, which a reader knows from the note on every report.
		const rounded = (n: number) => (n < 5 ? n : Math.round(n / 5) * 5);
		for (let round = 0; round < 150; round += 1) {
			const size = 3 + random(2);
			const counts = Array.from({ length: size }, () => (random(3) ? 5 + random(5) : random(5)));
			if (counts.every((n) => n === 0)) continue;
			let work = begin(counts);
			const facts: ((guess: number[]) => boolean)[] = [];
			for (let step = 0; step < 3; step += 1) {
				const ids = work.figures.map(({ id }) => id).filter(() => random(2));
				const { records, withheld, work: after } = download(work, random(2), ids);
				work = after;
				const sum = (guess: number[]) => guess.reduce((a, b) => a + b, 0);
				const pair = (guess: number[]) => guess[0]! + guess[1]!;
				const readings: Record<string, (guess: number[]) => number | string> = {
					'metric.all': (guess) => rounded(sum(guess)),
					'metric.pair': (guess) => rounded(pair(guess)),
					'metric.rest': (guess) => rounded(sum(guess)) - rounded(pair(guess)),
					'metric.share': (guess) => Math.round((rounded(pair(guess)) / rounded(sum(guess))) * 100)
				};
				counts.forEach(
					(_, i) => (readings[`metric.rows_${'abcd'[i]}`] = (guess) => rounded(guess[i]!))
				);
				for (const { attribute, value, state } of records) {
					if (state !== 'confirmed' || !attribute) continue;
					if (typeof value === 'number') facts.push((g) => readings[attribute]!(g) === value);
				}
				if (ids.includes('Rows')) {
					counts.forEach((_, i) => {
						// The report itself marks these, and marks no zero.
						if (withheld.has(`Rows:${i + 1}:1`)) facts.push((guess) => guess[i]! > 0);
					});
				}
			}
			const possible = counts.map(() => new Set<number>());
			const most = 14;
			for (let n = 0; n < most ** size; n += 1) {
				const guess = counts.map((_, i) => Math.floor(n / most ** i) % most);
				if (facts.every((fits) => fits(guess))) guess.forEach((n, i) => possible[i]!.add(n));
			}
			counts.forEach((n, i) => {
				if (n < 1 || n > 4) return;
				small += 1;
				expect(possible[i]!.size, `${counts} row ${i}`).toBeGreaterThan(1);
			});
		}
		expect(small).toBeGreaterThan(100);
	});
});
