import { describe, expect, it } from 'vitest';
import { printable } from '../src/lib/document';
import { cannotDraw } from '../src/lib/pdf';
import { exampleProject } from '../src/lib/example';
import { loadProject, saveProject, type Project } from '../src/lib/project';
import { buildReport, figuresShown, ROUNDED, valueText, withheldNote } from '../src/lib/report';
import { decideWithheld } from '../src/lib/withholding';
import { TEMPLATES, TOPICS, templateFromLines } from '../src/lib/templates';
import { breakdown, project, share, source, total } from './helpers';

const small = TEMPLATES.find((t) => t.id === 'small-grant-end')!;

function report(parts: Partial<Project>, template = small) {
	const full = project({ reports: [template.id], ...parts });
	return buildReport(full, template, decideWithheld(full, figuresShown(full)));
}
const answer = (text: string, figures: string[] = []) => ({ text, figures });
const table = source(
	'Age,People,Spent\nUnder 18,40,£1200.50\n18 to 64,97,£80\n65 and over,3,£9\nTotal,140,£1289.50'
);

describe('reports', () => {
	it('puts figures into sentences and numbers their sources', () => {
		const result = report({
			sources: [table],
			figures: [total('People', 'B5'), total('Spent', 'C5', 'money')],
			answers: { story: answer('We helped {People} people for {Spent}. That is {People}.') }
		});
		expect(result.answers[0]!.plain).toBe(
			`We helped 140 people for £1,289.50. That is 140.\n\n${ROUNDED}`
		);
		expect(result.notes.map((n) => n.basis)).toEqual([
			's1.csv, cell B5 (Total, People)',
			's1.csv, cell C5 (Total, Spent)'
		]);
	});

	it('withholds small numbers in tables, sentences and copied text alike', () => {
		const result = report({
			sources: [table],
			figures: [breakdown('Ages', 'B2:B4'), total('Older', 'B4'), total('People', 'B5')],
			answers: { story: answer('We met {Older} older people.', ['Ages', 'People']) }
		});
		expect(result.answers[0]!.plain).toBe(
			`We met [c] older people.\n\nAges:\n- Under 18: [c]\n- 18 to 64: 95\n- 65 and over: [c]\n\nPeople: 140\n\n${ROUNDED}`
		);
		expect(withheldNote(result)).toContain('fewer than 5');
	});

	it('protects a number the file hides itself, when the total would give it back', () => {
		const hidden = source('Age,People\nUnder 18,12\n18 to 64,<5\n65 and over,25\nTotal,40');
		const figures = [breakdown('Ages', 'B2:B4'), total('People', 'B5')];
		const both = report({
			sources: [hidden],
			figures,
			answers: { story: answer('', ['Ages', 'People']) }
		});
		// Not “12, [c], 25” beside 40, which leaves 3.
		expect(both.answers[0]!.plain).toBe(
			`Ages:\n- Under 18: [c]\n- 18 to 64: [c]\n- 65 and over: 25\n\nPeople: 40\n\n${ROUNDED}`
		);
		const alone = report({ sources: [hidden], figures, answers: { story: answer('', ['Ages']) } });
		expect(alone.answers[0]!.plain).toBe(
			`Ages:\n- Under 18: 10\n- 18 to 64: [c]\n- 65 and over: 25\n\n${ROUNDED}`
		);
	});

	it('decides what to withhold across all chosen reports, not one at a time', () => {
		// One funder sees the groups and the other sees the total. Together they give away the 3.
		const full = project({
			sources: [table],
			figures: [breakdown('Ages', 'B2:B4'), total('People', 'B5')],
			reports: ['council-revenue-grant', 'small-grant-end'],
			answers: { people: answer('', ['People']), story: answer('', ['Ages']) }
		});
		const withheld = decideWithheld(full, figuresShown(full));
		expect([...withheld.values()].map((w) => w.why).sort()).toEqual(['linked', 'small']);
	});

	it('flags numbers typed by hand, but not dates, years or times', () => {
		const typed = (text: string) => report({ answers: { story: answer(text) } }).typed;
		expect(typed('We ran 12 sessions for £1,500, up 20%.')).toEqual(['12', '£1,500', '20%']);
		expect(typed('On 12 March 2026 at 6pm, and again at 10:30 in 2025-26 and May 3rd.')).toEqual(
			[]
		);
	});

	it.each(['£3m', '20k', '£3 million', 'twenty people', 'twenty-five sessions', 'a hundred homes'])(
		'asks for the source of “%s”',
		(words) => {
			const result = report({
				sources: [table],
				answers: { story: answer(`We reached ${words}.`) }
			});
			expect(result.problems.map((p) => p.text).join()).toMatch(/typed/i);
		}
	);

	it.each([
		['We helped 1950 people.', '1950'],
		['Of these, 12 may return.', '12'],
		['We raised £1.2m and £50k.', '£1.2m,£50k']
	])('flags the numbers in “%s”', (text, numbers) => {
		const result = report({ sources: [table], answers: { story: answer(text) } });
		const typed = result.answers[0]!.paragraphs.flat().filter((part) => part.kind === 'typed');
		expect(typed.map((part) => ('text' in part ? part.text : '')).join()).toBe(numbers);
	});

	it('asks when people are counted as something else', () => {
		const figures = [total('Older', 'B4', 'activity')];
		const result = report({ sources: [table], figures, answers: { story: answer('{Older}') } });
		expect(result.problems.map((p) => p.text).join()).toContain('looks like a count of people');
	});

	describe('rounds numbers of people', () => {
		const text =
			'Question,Number\nJoined,48\nFinished,43\nHelped out,7\nNobody,0\nSessions,48\nStaff,3';
		const figures = [
			total('Joined', 'B2'),
			total('Finished', 'B3', 'attendances'),
			total('Helpers', 'B4', 'volunteers'),
			total('Nobody', 'B5'),
			total('Sessions', 'B6', 'activity'),
			total('Staff', 'B7', 'volunteers'),
			share('Rate', 'Finished', 'Joined'),
			share('Fewer', 'Joined', 'Finished', 'difference'),
			share('Few helpers', 'Helpers', 'Joined')
		];
		const printed = (words: string) =>
			report({ sources: [source(text)], figures, answers: { story: answer(words) } });

		it.each([
			['{Joined}', '50'],
			['{Finished}', '45'],
			['{Helpers}', '5'],
			['{Nobody}', '[c]'],
			['{Staff}', '3'],
			['{Fewer}', '5'],
			['{Rate}', '90%']
		])('and prints %s as %s', (words, number) => {
			expect(printed(words).answers[0]!.plain).toBe(`${number}\n\n${ROUNDED}`);
		});

		it('and nothing else, so it says nothing about rounding there', () => {
			expect(printed('{Sessions}').answers[0]!.plain).toBe('48');
		});

		it('and points out an exact number typed by hand', () => {
			const about = (words: string) =>
				printed(words).problems.filter((p) => p.text.includes('withholds or rounds'));
			expect(about('{Joined}, or 48 to be exact')).toHaveLength(1);
			expect(about('{Joined} in 12 groups')).toEqual([]);
		});

		it('and tells the person when a percentage moves by more than 2 points', () => {
			const about = (words: string) =>
				printed(words).problems.filter((p) => p.text.includes('rounded numbers'));
			expect(about('{Rate}')).toEqual([]);
			expect(about('{Few helpers}')[0]!.text).toContain('is 15% in your data');
		});

		it('and tells the person when it says everyone or no difference, and that is not so', () => {
			const people = [
				total('Trained', 'B2', 'volunteers'),
				total('Joined', 'B3', 'volunteers'),
				share('Rate', 'Trained', 'Joined'),
				share('Left', 'Joined', 'Trained', 'difference')
			];
			const problems = report({
				sources: [source('Volunteers,Number\nTrained,98\nJoined,99')],
				figures: people,
				answers: { story: answer('{Rate} and {Left}') }
			}).problems.map(({ text }) => text);
			expect(problems).toContainEqual(expect.stringContaining('is 99% in your data'));
			expect(problems).toContainEqual(expect.stringContaining('is 1 in your data'));
		});
	});

	it('names both the row and the column of a two-way breakdown', () => {
		const text = 'Area,Women,Men\nNorth,20,30\nSouth,40,50';
		const result = report({
			sources: [source(text)],
			figures: [breakdown('Areas', 'B2:C3')],
			answers: { story: answer('See the table.', ['Areas']) }
		});
		expect(JSON.stringify(result.answers)).toContain('South, Men');
	});

	it('asks about a percentage that gives a small count away', () => {
		const text = 'Group,People,Percentage\nWomen,47,94%\nMen,3,6%\nTotal,50,100%';
		const result = report({
			sources: [source(text)],
			figures: [total('Men share', 'C3', 'other'), total('All', 'B4')],
			answers: { story: answer('{Men share} of {All}') }
		});
		expect(result.problems.some((p) => p.text.includes('Men share'))).toBe(true);
	});

	it('warns when a typed number is one it withholds, or would help find it', () => {
		const result = report({
			sources: [table],
			figures: [breakdown('Ages', 'B2:B4')],
			answers: { story: answer('We helped 140 people.', ['Ages']) }
		});
		expect(result.problems.map((p) => p.text).join()).toContain(
			'You typed 140. This report withholds'
		);
	});

	it('stops a report that names a missing figure or contains personal details', () => {
		const stops = (text: string) =>
			report({ answers: { story: answer(text) } })
				.problems.filter((p) => p.level === 'stop')
				.map((p) => p.text);
		expect(stops('We helped {People}.')).toEqual(['There is no figure called “People”.']);
		expect(stops('Write to sam@example.org')).toEqual([
			'This answer seems to contain an email address.'
		]);
	});

	it('asks a person to look at very small groups described in words', () => {
		const result = report({ answers: { story: answer('Two young women started college.') } });
		expect(result.problems.map((p) => p.text)[0]).toContain('“Two young women”');
	});

	it('compares figures', () => {
		const full = project({
			sources: [table],
			figures: [
				total('All', 'C5', 'money'),
				total('Some', 'C2', 'money'),
				share('pc', 'Some', 'All'),
				share('left', 'Some', 'All', 'difference')
			]
		});
		const value = (id: string) =>
			valueText(full, full.figures.find((f) => f.id === id) as never, new Map());
		expect([value('pc'), value('left')]).toEqual(['93%', '−£89']);
	});

	it('says when a cell in a total had no number', () => {
		const gap = source('Month,People\nMay,10\nJune,\nJuly,12');
		const result = report({
			sources: [gap],
			figures: [total('People', 'B2:B4')],
			answers: { story: answer('{People}') }
		});
		expect(result.notes[0]!.basis).toBe(
			's1.csv, cells B2, B4 added together. If the file withholds any of these, the true total is higher. There was no number in B3, which is not the same as zero'
		);
	});
});

describe('cells the file already withholds', () => {
	it('says that a total which skips one is too low', () => {
		const result = report({
			sources: [source('Area,People\nEast,12\nWest,<5\nNorth,25')],
			figures: [total('People', 'B2:B4')],
			answers: { story: answer('{People}') }
		});
		expect(result.notes[0]!.basis).toBe(
			's1.csv, cells B2:B4 added together. If the file withholds any of these, the true total is higher'
		);
		expect(result.problems.map(({ text }) => text).join()).toContain('your file withholds B3');
	});

	it('reads the same whether a group is hidden, small or none', () => {
		const about = (men: string) => {
			const result = report({
				sources: [
					source('Age,People\n18 to 64,47\n65 and over,7\nUnder 18,30', 'ages'),
					source(`Adults by gender,People\nWomen,53\nMen,${men}`, 'gender')
				],
				figures: [
					breakdown('Ages', 'B2:B4', 'people', 'ages'),
					breakdown('Gender', 'B2:B3', 'people', 'gender'),
					total('Adults', 'B2:B3', 'people', 'gender')
				],
				answers: { story: { text: '', figures: ['Ages', 'Gender', 'Adults'] } }
			});
			return result.notes.map(({ basis }) => basis);
		};
		expect(about('0')).toEqual(about('<5'));
		expect(about('0')).toEqual(about('1'));
	});

	it('does not say which rows of a breakdown those are, because the others can be none', () => {
		const result = report({
			sources: [source('Area,People\nEast,12\nWest,<5\nNorth,0\nSouth,25')],
			figures: [breakdown('Areas', 'B2:B5')],
			answers: { story: { text: '', figures: ['Areas'] } }
		});
		expect(result.notes[0]!.basis).toBe('s1.csv, cells B2:B5');
		expect(result.answers[0]!.plain).toContain('- West: [c]\n- North: [c]\n- South: 25');
	});
});

describe('templates', () => {
	it('reads questions pasted from a form', () => {
		const lines =
			'1. What did you do?\n\n Q2: How many people came?\n• Anything else?\n2026 plans?';
		expect(templateFromLines('Form', lines).questions.map((q) => q.prompt)).toEqual([
			'What did you do?',
			'How many people came?',
			'Anything else?',
			'2026 plans?'
		]);
	});

	it('names every topic that two built-in reports share', () => {
		const topics = TEMPLATES.flatMap((t) => t.questions.map((q) => q.topic));
		const repeated = new Set(topics.filter((topic, i) => topics.indexOf(topic) !== i));
		expect([...repeated].filter((topic) => !(topic in TOPICS))).toEqual([]);
	});
});

describe('saved work', () => {
	it('opens exactly what it saved', async () => {
		const example = await exampleProject();
		expect(loadProject(saveProject(example))).toEqual(example);
	});

	it('refuses other files and broken ones, and never lowers the minimum', async () => {
		const example = await exampleProject();
		expect(() => loadProject('{}')).toThrow(/not a working file/);
		expect(() => loadProject(saveProject({ ...example, sources: [] }))).toThrow(/damaged/);
		expect(loadProject(saveProject({ ...example, minimum: 1 })).minimum).toBe(5);
	});

	it('refuses saved work that was changed to hold details about people', () => {
		const text = saveProject(project({ sources: [table] }));
		const changed = text.replace('Under 18,40', 'ada@example.org,40');
		expect(() => loadProject(changed)).toThrow(/individual people/);
	});

	it('has no unresolved problems in the example', async () => {
		const example = await exampleProject();
		const withheld = decideWithheld(example, figuresShown(example));
		for (const template of TEMPLATES.filter((t) => example.reports.includes(t.id))) {
			const { problems } = buildReport(example, template, withheld);
			expect(problems.map((p) => p.text).filter((text) => !text.includes('no answer'))).toEqual([]);
		}
	});
});

it('says which letters the PDF font cannot draw', () => {
	const text = (words: string) =>
		cannotDraw(
			printable(report({ answers: { story: answer(words) } }), {
				role: 'Manager',
				at: '2026-01-01',
				digest: ''
			})
		);
	expect(text('Café, Łódź, Ωμέγα, Привет, “£5” – ok')).toBe('');
	expect(text('مرحبا')).not.toBe('');
	expect(text('你好')).toBe('你 好');
});
