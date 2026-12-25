import { describe, expect, it } from 'vitest';
import type { Figure } from '../src/lib/figures';
import { loadProject, saveProject, type Project } from '../src/lib/project';
import { removeFile, replaceFile } from '../src/lib/replace';
import { addSent, decideWithheld } from '../src/lib/withholding';
import type { Source } from '../src/lib/table';
import { breakdown, cells, project, share, source, total } from './helpers';

const file = (id: string, text = 'Gender,People\nWomen,30\nNB,17\nMen,3\nTotal,50') =>
	source(text, id);

function send(before: Project, ...figures: Figure[]): Project {
	const work = { ...before, figures };
	const withheld = decideWithheld(work, figures);
	const report = { templateId: 't', title: 'A', figureIds: figures.map((f) => f.id) };
	return addSent(work, report, withheld);
}
const start = () => {
	return send(project({ sources: [file('old')] }), breakdown('Gender', 'B2:B4', 'people', 'old'));
};
const totalIsHidden = (work: Project, id = 'new') => {
	const all = total('All', 'B5', 'people', id);
	return decideWithheld({ ...work, figures: [...work.figures, all] }, [all]).has('All');
};

describe('a sent report keeps protecting', () => {
	it.each([
		['a row was renamed', 'Gender,People\nWomen,30\nNon-binary,17\nMen,3\nTotal,50'],
		['the column was renamed', 'Gender,Participants\nWomen,30\nNB,17\nMen,3\nTotal,50'],
		['the rows moved', 'Gender,People\nMen,3\nWomen,30\nNB,17\nTotal,50'],
		['everything was renamed', 'Who,How many\nF,30\nX,17\nM,3\nEveryone,50']
	])('when the file is replaced and %s', (_, text) => {
		expect(totalIsHidden(replaceFile(start(), 'old', file('new', text)).project)).toBe(true);
	});

	it('when the file is removed and added again, and after saving', () => {
		const removed = loadProject(saveProject(removeFile(start(), 'old')));
		expect(removed.sources).toEqual([]);
		expect(totalIsHidden({ ...removed, sources: [file('new')] })).toBe(true);
	});

	it('through two replacements in a row', () => {
		const once = replaceFile(start(), 'old', file('mid', 'Who,People\nF,30\nX,17\nM,3\nAll,50'));
		const twice = replaceFile(once.project, 'mid', file('new'));
		expect(totalIsHidden(twice.project)).toBe(true);
	});

	it('but not when the person says nobody has it', () => {
		const work = removeFile(start(), 'old');
		expect(totalIsHidden({ ...work, published: [], sources: [file('new')] })).toBe(false);
	});
});

describe('a report after one that was sent', () => {
	/** A reader has everything both reports show, and must not be able to work out the small one. */
	const later = (text: string, first: Figure[], second: Figure[]) => {
		const work = { ...send(project({ sources: [source(text)] }), ...first) };
		return decideWithheld({ ...work, figures: [...first, ...second] }, second);
	};

	it('does not take a chance match for something already known', () => {
		// The first and third rows are both 6, which says nothing about the second.
		const text = 'Group,People\nA,6\nB,3\nC,6\nTotal,15';
		const first = [total('All', 'B5'), breakdown('A', 'B2')];
		expect(later(text, first, [breakdown('C', 'B4')]).size).toBe(1);
	});

	it('withholds a percentage of zero when it shows a total that gives a number away', () => {
		const text = 'Answer,People\nYes,60\nNo,2\nUnsure,0\nTotal,62';
		const figures = [total('Unsure', 'B4'), total('All', 'B5')];
		const work = send(project({ sources: [source(text)] }), breakdown('Answers', 'B2:B4'));
		const share_ = share('p', 'Unsure', 'All');
		const next = { ...work, figures: [...figures, share_] };
		expect(decideWithheld(next, [share_]).has('p')).toBe(true);
	});

	it('expects every number that is not zero to turn out to be at least one', () => {
		// Found by random attack. Marking E4 as withheld in the second report settled C3.
		const text =
			'Group,P0,P1,P2,P3,Total\nG0,36,31,39,37,143\nG1,2,1,5,13,21\nG2,28,29,14,1,72\nG3,33,37,13,18,101\nTotal,99,98,71,69,337';
		const all = (names: string) => names.split(' ').flatMap((name) => cells(name));
		const first = [
			total('G1', 'F3'),
			{ ...breakdown('a', 'B2'), cells: all('B2:E2 B3:C3 E3:F3 C4 B5:F5 B6 D6 F6') }
		];
		const withheld = decideWithheld(project({ sources: [source(text)], figures: first }), first);
		// Without one more withheld number here, nothing in a later report could protect C3.
		expect(withheld.size).toBeGreaterThan(2);
	});

	it('counts a number that is easy to work out as shown', () => {
		// Found by random attack. B3 is 44 less 22, so C3 and D3 are 4 people between them.
		const text = 'Group,P0,P1,P2,P3,Total\nG0,22,4,3,3,32\nG1,22,3,1,0,26\nTotal,44,7,4,3,58';
		const figures = [total('a', 'B2'), total('b', 'F3'), total('c', 'B4')];
		const withheld = decideWithheld(project({ sources: [source(text)], figures }), figures);
		expect(withheld.size).toBeGreaterThan(0);
	});

	it('protects a column that no figure uses but subtraction gives away', () => {
		// Found by random attack. Men are 33 less 16 in the first row and 61 less 40 overall.
		const text = 'Area,Women,Men,Total\nA,16,17,33\nB,12,3,15\nC,12,1,13\nTotal,40,21,61';
		const figures = [
			breakdown('a', 'B2'),
			breakdown('b', 'D2'),
			breakdown('c', 'B5'),
			breakdown('d', 'D5')
		];
		const withheld = decideWithheld(project({ sources: [source(text)], figures }), figures);
		expect(withheld.size).toBeGreaterThan(0);
	});

	it('knows that a total of one column repeats it', () => {
		const text = 'Group,People,Overall\nA,30,30\nB,3,3\nC,17,17\nEveryone,50,50';
		const second = [breakdown('Overall', 'C4:C5')];
		expect(later(text, [breakdown('People', 'B2:B3')], second).size).toBeGreaterThan(0);
	});
});

describe('totals under another name', () => {
	const sheet = (text: string): Source => source(text);

	it('are found in the column of totals too', () => {
		const table = sheet(
			'Area,Women,Men,Total\nNorth,1,2,3\nSouth,30,17,47\nEast,12,9,21\nEveryone,43,28,71'
		);
		const figures = [total('All', 'D5'), breakdown('Areas', 'D3:D4')];
		expect(decideWithheld(project({ sources: [table], figures }), figures).size).toBeGreaterThan(0);
	});

	it('are found in the row of totals too', () => {
		const table = sheet(
			'Group,North,South,East,Everyone\nWomen,1,30,12,43\nMen,2,17,9,28\nTotal,3,47,21,71'
		);
		const figures = [total('All', 'E4'), breakdown('Areas', 'C4:D4')];
		expect(decideWithheld(project({ sources: [table], figures }), figures).size).toBeGreaterThan(0);
	});

	it('do not switch protection off when a sum is equal by chance', () => {
		const table = sheet(
			'Area,Women,Men,Total\nA,37,1,38\nB,1,13,14\nC,1,6,7\nD,37,32,69\nTotal,76,52,128'
		);
		let work = project({ sources: [table] });
		work = send(work, breakdown('f1', 'B4:B5'));
		work = send(work, breakdown('f2', 'D4:D5'));
		const last = [total('A', 'B2'), total('D', 'B5'), total('All', 'B6')];
		const withheld = decideWithheld({ ...work, figures: last }, last);
		// All women, less A and D, leaves two people in B and C.
		expect(withheld.has('A') || withheld.has('All')).toBe(true);
	});
});
