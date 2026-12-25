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

describe('a file that changed after a report was sent', () => {
	const old = 'Age,Women,Men,Total\n0-10,2,38,40\n11-15,25,4,29\n16-17,8,20,28';
	const sentTotals = () =>
		send(project({ sources: [source(old, 'old')] }), breakdown('Total', 'D2:D4', 'people', 'old'));
	/** Whether the men in the first row, 38 of the 40 already sent, are withheld. */
	const menAreHidden = (work: Project, col = 'C') => {
		const men = breakdown('Men', `${col}2:${col}4`, 'people', 'new');
		return decideWithheld({ ...work, figures: [men] }, [men]).has(`Men:1:${col === 'C' ? 2 : 1}`);
	};

	it.each([
		['with the same names', old, 'C'],
		['with a hyphen changed to a dash', old.replace('0-10', '0–10'), 'C'],
		['with a row renamed', old.replace('0-10', 'Under 11'), 'C'],
		[
			'with a row renamed and moved',
			old.replace('0-10,', 'Under 11,').replace(/(\n.*)(\n.*)(\n.*)$/, '$1$3$2'),
			'C'
		],
		['with a renamed row and nothing but the men', 'Age,Men\nUnder 11,38\n11-15,4\n16-17,20', 'B'],
		[
			'with one row renamed and another corrected',
			'Age,Women,Men,Total\nUnder 11,2,38,40\n11-15,25,4,29\n16-17,9,20,29',
			'C'
		],
		[
			'with the renamed row itself corrected',
			'Age,Women,Men,Total\nUnder 11,3,38,41\n11-15,25,4,29\n16-17,8,20,28',
			'C'
		],
		[
			'with the total one higher',
			'Age,Women,Men,Total\n0-10,2,39,41\n11-15,25,4,29\n16-17,8,20,28',
			'C'
		],
		['with every name changed', 'Group,F,M,All\nA,2,38,40\nB,25,4,29\nC,8,20,28', 'C']
	])('keeps the small group hidden %s', (_, text, col) => {
		const next = source(text, 'new');
		const work = sentTotals();
		expect(menAreHidden(replaceFile(work, 'old', next).project, col)).toBe(true);
		const removed = removeFile(work, 'old');
		expect(menAreHidden({ ...removed, sources: [next] }, col)).toBe(true);
		expect(menAreHidden({ ...work, sources: [...work.sources, next] }, col)).toBe(true);
	});

	it('keeps it hidden when the new file has other columns', () => {
		const first = source('Age,Women\n0-10,38\n11-15,25\n16-17,8', 'old');
		const women = breakdown('Women', 'B2:B4', 'people', 'old');
		const work = send(project({ sources: [first] }), women);
		const next = source('Age,Men,Total\n0-10,2,40\n11-15,14,39\n16-17,20,28', 'new');
		const totals = breakdown('Total', 'C2:C4', 'people', 'new');
		const { project: after } = replaceFile(work, 'old', next);
		expect(decideWithheld({ ...after, figures: [totals] }, [totals]).has('Total:1:2')).toBe(true);
	});

	it('protects people whom a total covers but no group shows', () => {
		const table = source('Age,Women,Total\n0-10,38,40\n11-15,25,39\n16-17,8,28');
		const figures = [breakdown('Women', 'B2:B4'), breakdown('Total', 'C2:C4')];
		const work = project({ sources: [table], figures });
		expect(decideWithheld(work, figures).size).toBe(1);
		const gap = source('Gender,People\nWomen,40\nMen,30\nNot known,\nTotal,73');
		const all = [breakdown('Gender', 'B2:B4'), total('All', 'B5')];
		expect(decideWithheld(project({ sources: [gap], figures: all }), all).size).toBe(1);
	});

	it('keeps apart the people that two versions leave out of one total', () => {
		const first = source('Age,Women,Total\nChildren,28,31\nAdults,20,43', 'old');
		const work = send(project({ sources: [first] }), total('Girls', 'B2', 'people', 'old'));
		const next = source('Age,Men,Total\nChildren,3,31\nAdults,23,43\nTotal,26,74', 'new');
		const totals = breakdown('Total', 'C3:C4', 'people', 'new');
		const after = { ...work, sources: [first, next], figures: [totals] };
		expect(decideWithheld(after, [totals]).size).toBe(1);
	});

	it('does not take one shared row of zeros for a sign that two columns are the same', () => {
		// Found by random attack. The total was taken for the women, and then no renamed row matched.
		const old = 'Area,Men,Total\nA,0,0\nB,38,72\nC,35,42\nD,8,8\nE,17,19\nF,14,20';
		const totals = breakdown('Totals', 'C2:C7', 'people', 'old');
		const some = breakdown('Some men', 'B3', 'people', 'old');
		const work = send(project({ sources: [source(old, 'old')] }), totals, some);
		const renamed = 'Area,Women,Men\nD2,0,8\nA,0,0\nB2,34,38\nC2,7,35\nF2,6,14\nE2,2,17';
		const { project: after } = replaceFile(work, 'old', source(renamed, 'new'));
		// 55 less the 38 men in area B is 17 men in area E, and the 19 people there leave 2 women.
		const men = total('Men in two areas', 'C4', 'people', 'new');
		men.cells.push(...cells('C7'));
		expect(decideWithheld({ ...after, figures: [men] }, [men]).size).toBe(1);
	});

	it('tells renamed rows with the same number apart by the people their totals leave out', () => {
		// Found by random attack. Three areas have 4 men, and only area A leaves nobody out.
		const old = source('Area,Women,Men\nA,0,1\nB,14,4\nC,2,138\nD,53,4\nE,12,4', 'old');
		const women = breakdown('Women', 'B4:B6', 'people', 'old');
		const work = send(project({ sources: [old] }), women);
		const renamed =
			'Area,Men,Unknown,Total\nC2,138,124,264\nA2,1,4,5\nD2,4,148,205\nB2,4,113,131\nE2,4,104,120';
		const { project: after } = replaceFile(work, 'old', source(renamed, 'new'));
		// 205 less 148 and the 53 women in area D is 4 men.
		const others = breakdown('Others', 'C4:D4', 'people', 'new');
		expect(decideWithheld({ ...after, figures: [others] }, [others]).size).toBe(1);
	});

	it('counts a row as complete when its total leaves nobody out', () => {
		const table = source('Age,Women,Total\nChildren,72,72\nAdults,1,3');
		const figures = [total('Women', 'B2:B3'), total('All', 'C2:C3')];
		expect(decideWithheld(project({ sources: [table], figures }), figures).size).toBe(1);
	});

	it.each(['B2', 'B4'])('takes either of two renamed rows for %s when both are 16', (cell) => {
		const old = source('Group,People\nA,16\nB,3\nC,16\nTotal,35', 'old');
		const figures = [breakdown('One', cell, 'people', 'old'), total('All', 'B5', 'people', 'old')];
		const work = send(project({ sources: [old] }), ...figures);
		const next = source('Group,People\nX,16\nY,16\nZ,3\nTotal,35', 'new');
		const { project: after } = replaceFile(work, 'old', next);
		const groups = breakdown('Groups', 'B2:B4', 'people', 'new');
		expect(decideWithheld({ ...after, figures: [groups] }, [groups]).size).toBe(3);
	});

	it('keeps it hidden when the new file has only new names, for people the old one left out', () => {
		// The men of the old file are its totals less the women.
		const old = source('Age,Women,Total\n0-10,2,40\n11-15,14,39\n16-17,20,28', 'old');
		const work = send(project({ sources: [old] }), breakdown('T', 'C2:C4', 'people', 'old'));
		const next = source('Group,Boys\nTeens,25\nOlder teens,8\nChildren,38', 'new');
		const boys = breakdown('Boys', 'B2:B4', 'people', 'new');
		const { project: after } = replaceFile(work, 'old', next);
		expect([...decideWithheld({ ...after, figures: [boys] }, [boys]).keys()]).toEqual(['Boys:3:1']);
	});

	it('does not mix up another month with the same names', () => {
		const text = 'Age,Women,Men,Total\n0-10,30,51,81\n11-15,12,64,76\n16-17,17,33,50';
		const work = sentTotals();
		const next = { ...work, sources: [...work.sources, source(text, 'new')] };
		const men = breakdown('Men', 'C2:C4', 'people', 'new');
		expect(decideWithheld({ ...next, figures: [men] }, [men]).size).toBe(0);
	});

	it('lets a number show once it is no longer small', () => {
		const table = (women: number) =>
			`Age,Women,Men,Total\n0-10,${women},38,${women + 38}\n11-15,25,14,39\n16-17,8,20,28`;
		const before = project({ sources: [source(table(2), 'old')] });
		const work = send(before, breakdown('Total', 'D2:D4', 'people', 'old'));
		const next = replaceFile(work, 'old', source(table(12), 'new')).project;
		const women = breakdown('Women', 'B2:B4', 'people', 'new');
		expect(decideWithheld({ ...next, figures: [women] }, [women]).size).toBe(0);
	});
});

describe('a row that another table splits up', () => {
	const ages = source('Age,People\nChildren,60\nAdults,85', 'ages');
	const rows = breakdown('Ages', 'B2:B3', 'people', 'ages');
	const withheldWith = (text: string, range: string, also = '') => {
		const table = source(text, 'split');
		const split = breakdown('Split', range, 'people', 'split');
		const first = also ? source(also, 'ages') : ages;
		const work = project({ sources: [first, table], figures: [rows, split] });
		return decideWithheld(work, [rows, split]).size;
	};

	it('is a total of that table', () => {
		expect(withheldWith('Children,People\nGirls,57\nBoys,3', 'B2:B3')).toBe(2);
		expect(withheldWith('Age,Girls,Boys\nChildren,57,3\nGrown-ups,45,41', 'B2:C3')).toBe(2);
	});

	it('is found by its name when two rows have the same number', () => {
		const same = 'Age,People\nChildren,60\nAdults,60';
		expect(withheldWith('Children,People\nGirls,57\nBoys,3', 'B2:B3', same)).toBe(2);
	});

	describe('when only the 57 girls are on show from it, and the table with the row', () => {
		const split = source('Children,People\nGirls,57\nBoys,3', 'split');
		const girls = total('Girls', 'B2', 'people', 'split');
		const beside = (text: string, range: string) => {
			const ages = breakdown('Ages', range, 'people', 'ages');
			const work = project({ sources: [source(text, 'ages'), split], figures: [ages, girls] });
			return decideWithheld(work, [ages, girls]).size;
		};
		it('shows only what the row is made of', () => {
			expect(beside('Age,North,South\nChildren,35,25\nAdults,20,40', 'B2:C3')).toBe(1);
		});
		it('has a total of more columns than it shows', () => {
			// Nothing shows the 60 children. They are the total less the adults.
			const text = 'Age,North,Total\nChildren,20,60\nAdults,20,85\nTotal,40,145';
			expect(beside(text, 'C3:C4')).toBe(1);
		});
	});

	it('gives away the people whom only that table counts', () => {
		const women = 'Age,Women\nChildren,47\nAdults,20';
		const figures = [
			breakdown('Women', 'B2:B3', 'people', 'ages'),
			total('Children', 'B2:B3', 'people', 'split')
		];
		const split = source('Children,People\nNorth,30\nSouth,21', 'split');
		const work = project({ sources: [source(women, 'ages'), split], figures });
		// 51 children less 47 girls is 4 others.
		expect(decideWithheld(work, figures).size).toBe(1);
	});

	it('is found beside a total of its own under another name', () => {
		const ages = source('Age,Women,Men,Altogether\nChildren,4,38,42\nAdults,96,53,149', 'ages');
		const split = source('Kind,People\nA,30\nB,12', 'split');
		const figures = [
			breakdown('Men', 'C2:C3', 'people', 'ages'),
			total('All', 'B2:B3', 'people', 'split')
		];
		// The 42 in the other table less 38 boys is 4 girls.
		const work = project({ sources: [ages, split], figures });
		expect(decideWithheld(work, figures).size).toBe(1);
	});

	it('is found when its file has been renamed since and has other columns', () => {
		const old = 'Age,Men,Women,Total\nChildren,4,187,216\nAdults,65,187,269';
		const totals = breakdown('Totals', 'D2:D3', 'people', 'old');
		const work = send(project({ sources: [source(old, 'old')] }), totals);
		const next = source('Age,Other,Women\nAdults,17,187\nUnder 18,25,187', 'new');
		const { project: after } = replaceFile(work, 'old', next);
		const others = breakdown('Others', 'B2:C3', 'people', 'new');
		// 216 less 25 and 187 leaves the 4 boys.
		expect(decideWithheld({ ...after, figures: [others] }, [others]).size).toBeGreaterThan(0);
	});

	it('is found without its name when its file says it in two ways', () => {
		// The row adds up to 296, and so does the total beside it.
		const ages = 'Age,North,South,Total\nChildren,158,138,296\nAdults,100,166,266';
		const table = source('Kind,People\nA,292\nB,4', 'split');
		const figures = [
			total('North', 'B2', 'people', 'ages'),
			total('South', 'C2', 'people', 'ages'),
			total('A', 'B2', 'people', 'split')
		];
		const work = project({ sources: [source(ages, 'ages'), table], figures });
		expect(decideWithheld(work, figures).size).toBe(1);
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

describe('a file that hides a number itself', () => {
	/** Sends one report from the old file, and says what the next one withholds. */
	function next(
		old: Source,
		first: Figure[],
		put: 'beside' | 'instead',
		now: Source,
		...last: Figure[]
	) {
		const sent = send(project({ sources: [old] }), ...first);
		const work =
			put === 'beside'
				? { ...sent, sources: [old, now] }
				: { ...removeFile(sent, old.id), sources: [now] };
		return [...decideWithheld({ ...work, figures: last }, last).keys()];
	}

	const some = (id: string, names: string, sourceId: string) => ({
		...breakdown(id, 'B2', 'people', sourceId),
		cells: names.split(' ').flatMap((name) => cells(name))
	});

	it('is matched with a newer version that gives the number', () => {
		const old = source('Group,People\nA,<5\nB,51\nC,54\nD,63\nE,6\nTotal,177', 'old');
		const now = source('Who,How many\nV,3\nY,63\nZ,6\nX,54\nW,51', 'new');
		const first = [
			some('All', 'B2 B3 B4 B5 B6', 'old'),
			some('Total', 'B4 B6 B7', 'old'),
			some('Most', 'B2 B3 B4 B6', 'old')
		];
		const last = some('Groups', 'B3 B6', 'new');
		// 177 people less 54, 6 and these 114 leaves 3.
		const groups = [{ label: 'W and Y', cells: last.cells }];
		expect(next(old, first, 'instead', now, { ...last, groups })).toHaveLength(1);
	});

	it('is the same as the number beside it when the two columns are equal', () => {
		const old = source('Group,People\nA,1\nB,8\nC,4\nD,38\nE,7\nTotal,58', 'old');
		const now = source('Who,How many,Altogether\nY,38,38\nV,<5,1\nW,8,8\nZ,7,7\nX,4,4', 'new');
		const first = [some('C', 'B4 B6 B7', 'old'), some('A', 'B2 B5 B6 B7', 'old')];
		const groups = [
			{ label: 'V, Y and Z', cells: some('', 'C2 C3 C5', 'new').cells },
			{ label: 'W', cells: cells('C4') }
		];
		const last = [
			total('D', 'B2', 'people', 'new'),
			{ ...some('Groups', 'C2 C3 C4 C5', 'new'), groups },
			{ ...some('Some', 'B2 B4 B5 B6', 'new'), kind: 'total' as const },
			share('Share', 'D', 'Some')
		];
		// They are 46 people, less the 38 and the 7 that the first report showed.
		expect(next(old, first, 'instead', now, ...last)).toContain('Groups:1:2+2:2+4:2');
	});

	it('is matched with a file that has only the people it leaves out', () => {
		const old = source('Group,Men,Total\nA,<5,40\nB,3,25\nEveryone,6,65', 'old');
		const now = source('Group,Women\nA,37\nB,22', 'new');
		const first = [breakdown('All', 'C2:C4', 'people', 'old')];
		const last = breakdown('Women', 'B2:B3', 'people', 'new');
		// There are 40 people in A, and 37 of them are women.
		expect(next(old, first, 'beside', now, last)).toContain('Women:1:1');
	});

	it('gives it away when another version has the rest of its row', () => {
		const old = source('Group,Men,NB\nA,1,43\nB,61,40\nC,16,37\nEveryone,78,120', 'old');
		const now = source('Group,Women,NB,All\nA,15,43,59\nB,0,40,101\nC,<5,37,56', 'new');
		const first = [breakdown('Old', 'B4:C5', 'people', 'old')];
		const last = breakdown('All', 'D4', 'people', 'new');
		// 56 people less 16 men and 37 others leaves 3 women.
		expect(next(old, first, 'instead', now, last)).toEqual(['All:3:3']);
	});

	it.each(['*', 'x', '<5'])('is not taken for an older number that is too large: %s', (hidden) => {
		const old = source('Age,People\n0-10,44\n11-15,7\nTotal,51', 'old');
		const now = source(`Age,People\n0-10,44\n11-15,${hidden}\nTotal,47`, 'new');
		const first = [breakdown('Ages', 'B2:B3', 'people', 'old')];
		const last = [breakdown('Ages', 'B2:B3', 'people', 'new'), total('All', 'B4', 'people', 'new')];
		// 47 less 44 leaves 3, whatever the first report said.
		expect(next(old, first, 'instead', now, ...last)).toContain('All');
	});

	it('expects a total to leave nobody else out', () => {
		const text = 'Group,Men,All\nTotal,87,204\nA,<5,3\nB,0,113\nC,84,88';
		const figures = [breakdown('Total', 'B2:C2'), breakdown('B', 'B4:C4')];
		const withheld = decideWithheld(project({ sources: [source(text)], figures }), figures);
		// 204 less 87 is 117, and 113 of those are in B. If A has none, the other 4 are in C.
		expect(withheld.size).toBeGreaterThan(0);
	});

	it('has one value that fits every sum it is in', () => {
		const table = source('Area,X,Y,Z\nB,148,0,194\nA,<5,<5,<5\nEveryone,151,4,198');
		const split = source('A,People\nAdults,11', 's2');
		const figures = [breakdown('X', 'B2'), breakdown('All', 'B4')];
		const withheld = decideWithheld(project({ sources: [table, split], figures }), figures);
		expect(withheld.size).toBeGreaterThan(0);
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
