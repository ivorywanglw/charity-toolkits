import { findInText } from './identifiers';
import {
	breakdownRows,
	explain,
	format,
	formatShare,
	isPair,
	isProtected,
	numberCells,
	totalOf,
	type BreakdownFigure,
	type Figure,
	type PairFigure,
	type TotalFigure
} from './figures';
import { templatesInUse, type Answer, type Project } from './project';
import { decide, type Equation, type Item, type Sum, type Withheld } from './suppression';
import { TOPICS, type Question, type Template } from './templates';
import { checkTotals } from '../data/check';
import { add, heading, numberAt, readAt, rowLabel, type CellRef, type Source } from './table';

/** The standard government shorthand for a number withheld to protect people. */
export const WITHHELD = '[c]';

// ---------------------------------------------------------------- answers

export function answerKey(template: Template, question: Question): string {
	return `${template.id}/${question.id}`;
}

export function answerFor(project: Project, template: Template, question: Question): Answer {
	return (
		project.overrides[answerKey(template, question)] ??
		project.answers[question.topic] ?? { text: '', figures: [] }
	);
}

const TOKEN = /\{([^{}\n]+)\}/g;

function tokenLabels(text: string): string[] {
	return [...text.matchAll(TOKEN)].map((match) => match[1]!.trim());
}

/** Every figure that any chosen report shows. Withholding is decided across all of them at once. */
export function figuresShown(project: Project): Figure[] {
	const ids = new Set<string>();
	for (const template of templatesInUse(project)) {
		for (const question of template.questions) {
			const answer = answerFor(project, template, question);
			answer.figures.forEach((id) => ids.add(id));
			const labels = tokenLabels(answer.text);
			project.figures.filter((f) => labels.includes(f.label)).forEach((f) => ids.add(f.id));
		}
	}
	return project.figures.filter((figure) => ids.has(figure.id));
}

// ---------------------------------------------------------------- small numbers

const cellKey = (source: Source, ref: CellRef) => `${source.id}:${ref.row}:${ref.col}`;

export function rowKey(figure: BreakdownFigure, ref: CellRef): string {
	return `${figure.id}:${ref.row}:${ref.col}`;
}

/**
 * A file can hide a number itself, as “<5”, and still print the total. Subtracting the other rows
 * then gives the number back, so it needs the same protection as a small number in plain sight.
 */
function numbersHiddenInFiles(project: Project) {
	const values = new Map<string, number>();
	const equations: Equation[] = [];
	for (const source of project.sources) {
		for (const { total, parts, without, stated, added } of checkTotals(source)) {
			const left = add([stated, -added]);
			const hidden = without.filter((ref) => readAt(source, ref).kind === 'withheld');
			// With a gap as well, the difference does not say what the hidden number is.
			if (hidden.length === 0 || hidden.length < without.length || left <= 0) continue;
			const sum = new Map([...parts, ...hidden].map((ref) => [cellKey(source, ref), 1]));
			sum.set(cellKey(source, total), -1);
			equations.push({ sum, value: 0 });
			// Several hidden numbers cannot be told apart, so any split that adds up will do.
			hidden.forEach((ref, i) => {
				const share = Math.floor(left / hidden.length) + (i < left % hidden.length ? 1 : 0);
				values.set(cellKey(source, ref), share);
			});
		}
	}
	return { values, equations };
}

/** Works out which numbers to withhold if these figures are published together. */
export function decideWithheld(project: Project, published: Figure[]): Map<string, Withheld> {
	const sources = new Map(project.sources.map((source) => [source.id, source]));
	const figures = new Map(project.figures.map((figure) => [figure.id, figure]));
	const values = new Map<string, number>();
	const items: Item[] = [];
	const equations: Equation[] = [];
	const whole: { sum: Sum; value: number; breakdown: boolean }[] = [];

	const sumOf = (figure: TotalFigure | BreakdownFigure) => {
		const source = sources.get(figure.sourceId)!;
		const sum = new Map<string, number>();
		for (const ref of numberCells(figure, source)) {
			const key = cellKey(source, ref);
			sum.set(key, 1);
			values.set(key, numberAt(source, ref));
		}
		return { sum, value: add([...sum.keys()].map((key) => values.get(key)!)) };
	};
	const hiddenInFile = numbersHiddenInFiles(project);
	equations.push(...hiddenInFile.equations);
	const countsPeople = (figure: TotalFigure | BreakdownFigure) =>
		isProtected(figure) || figure.measure === 'volunteers';

	for (const figure of published) {
		if (isPair(figure)) {
			const part = figures.get(figure.partId) as TotalFigure;
			const base = figures.get(figure.wholeId) as TotalFigure;
			if (!countsPeople(part) && !countsPeople(base)) continue;
			items.push({
				key: figure.id,
				label: figure.label,
				reveals: [sumOf(part), sumOf(base)],
				rank: 1,
				protects: isProtected(part) || isProtected(base)
			});
		} else if (!countsPeople(figure)) {
			continue;
		} else if (figure.kind === 'total') {
			const revealed = sumOf(figure);
			whole.push({ ...revealed, breakdown: false });
			items.push({
				key: figure.id,
				label: figure.label,
				reveals: [revealed],
				rank: 2,
				protects: isProtected(figure)
			});
		} else {
			const source = sources.get(figure.sourceId)!;
			whole.push({ ...sumOf(figure), breakdown: true });
			for (const { label, cell, reading } of breakdownRows(figure, source)) {
				const key = cellKey(source, cell);
				const value = reading.kind === 'number' ? reading.value : hiddenInFile.values.get(key);
				if (value === undefined) continue;
				values.set(key, value);
				items.push({
					key: rowKey(figure, cell),
					label: `${label} (${figure.label})`,
					reveals: [{ sum: new Map([[key, 1]]), value }],
					rank: 0,
					protects: true
				});
			}
		}
	}

	// A reader can assume that a row called “Total” is the sum of the rows above it.
	for (const source of project.sources) {
		for (const check of checkTotals(source).filter((c) => c.matches)) {
			const sum = new Map(check.parts.map((ref) => [cellKey(source, ref), 1]));
			sum.set(cellKey(source, check.total), -1);
			equations.push({ sum, value: 0 });
			for (const ref of [...check.parts, check.total]) {
				values.set(cellKey(source, ref), numberAt(source, ref));
			}
		}
	}
	// And that a breakdown adds up to any figure with the same total, wherever it came from.
	for (const [i, a] of whole.entries()) {
		for (const b of whole.slice(i + 1)) {
			if (a.value !== b.value || !(a.breakdown || b.breakdown)) continue;
			const sum = new Map(a.sum);
			for (const [cell, times] of b.sum) {
				const left = (sum.get(cell) ?? 0) - times;
				if (left === 0) sum.delete(cell);
				else sum.set(cell, left);
			}
			if (sum.size > 0) equations.push({ sum, value: 0 });
		}
	}

	return decide(items, values, equations, project.minimum, (key) => {
		const [id, row, col] = key.split(':');
		const source = sources.get(id!)!;
		return `${rowLabel(source, Number(row))}, ${heading(source, Number(col))}`;
	});
}

// ---------------------------------------------------------------- rendering

export type Segment =
	| { kind: 'text'; text: string }
	| { kind: 'figure'; text: string; figureId: string; note: number }
	/** A number typed by hand, which nothing in the data supports. */
	| { kind: 'typed'; text: string }
	| { kind: 'unknown'; text: string };

export interface ShownFigure {
	figureId: string;
	label: string;
	note: number;
	/** Set for a single number or percentage. */
	value?: string;
	/** Set for a breakdown. */
	rows?: { label: string; value: string }[];
}

export interface ShownAnswer {
	key: string;
	prompt: string;
	limit?: number;
	paragraphs: Segment[][];
	figures: ShownFigure[];
	/** The answer as plain text, for a funder's online form. */
	plain: string;
}

export interface Note {
	number: number;
	figureId: string;
	label: string;
	basis: string;
}

export interface Problem {
	level: 'stop' | 'check';
	questionKey: string | null;
	text: string;
}

export interface Report {
	templateId: string;
	title: string;
	organisation: string;
	project: string;
	period: string;
	answers: ShownAnswer[];
	notes: Note[];
	anyWithheld: boolean;
	minimum: number;
	typed: string[];
	problems: Problem[];
}

export function valueText(
	project: Project,
	figure: TotalFigure | PairFigure,
	withheld: ReadonlyMap<string, Withheld>
): string {
	if (withheld.has(figure.id)) return WITHHELD;
	const sourceOf = (f: TotalFigure) => project.sources.find((s) => s.id === f.sourceId)!;
	if (figure.kind === 'total') return format(totalOf(figure, sourceOf(figure)), figure.measure);
	const [part, whole] = pair(project, figure);
	const [a, b] = [totalOf(part, sourceOf(part)), totalOf(whole, sourceOf(whole))];
	if (figure.kind === 'share') return formatShare(a.value, b.value);
	const difference = {
		value: add([a.value, -b.value]),
		decimals: Math.max(a.decimals, b.decimals),
		unit: a.unit
	};
	return format(difference, part.measure);
}

function pair(project: Project, figure: PairFigure): [TotalFigure, TotalFigure] {
	const find = (id: string) => project.figures.find((f) => f.id === id) as TotalFigure;
	return [find(figure.partId), find(figure.wholeId)];
}

export function basisText(project: Project, figure: Figure): string {
	if (!isPair(figure)) {
		return explain(
			figure,
			project.sources.find((s) => s.id === figure.sourceId)!
		);
	}
	const [a, b] = pair(project, figure).map(
		(f) =>
			`“${f.label}” (${explain(
				f,
				project.sources.find((s) => s.id === f.sourceId)!
			)})`
	);
	return figure.kind === 'share' ? `${a} as a percentage of ${b}` : `${a} minus ${b}`;
}

export function buildReport(
	project: Project,
	template: Template,
	withheld: ReadonlyMap<string, Withheld>
): Report {
	const notes: Note[] = [];
	const problems: Problem[] = [];
	const typed: string[] = [];
	const hiddenValues = withheldValues(project, withheld);
	let anyWithheld = false;

	const noteFor = (figure: Figure) => {
		const existing = notes.find((note) => note.figureId === figure.id);
		if (existing) return existing.number;
		notes.push({
			number: notes.length + 1,
			figureId: figure.id,
			label: figure.label,
			basis: basisText(project, figure)
		});
		return notes.length;
	};

	const answers = template.questions.map((question): ShownAnswer => {
		const key = answerKey(template, question);
		const answer = answerFor(project, template, question);
		const problem = (level: Problem['level'], text: string) =>
			problems.push({ level, questionKey: key, text });

		const paragraphs = splitParagraphs(answer.text).map((paragraph) =>
			segments(paragraph).flatMap((segment): Segment[] => {
				if (segment.kind !== 'token') return typedNumbers(segment.text);
				const figure = project.figures.find((f) => f.label === segment.text);
				if (!figure || figure.kind === 'breakdown') {
					problem(
						'stop',
						figure
							? `“${figure.label}” is a breakdown, so it cannot go inside a sentence. Add it below the text instead.`
							: `There is no figure called “${segment.text}”.`
					);
					return [{ kind: 'unknown', text: `{${segment.text}}` }];
				}
				const text = valueText(project, figure, withheld);
				if (text === WITHHELD) anyWithheld = true;
				return [{ kind: 'figure', text, figureId: figure.id, note: noteFor(figure) }];
			})
		);

		const figures = answer.figures
			.map((id) => project.figures.find((figure) => figure.id === id))
			.filter((figure) => figure !== undefined)
			.map((figure): ShownFigure => {
				const base = { figureId: figure.id, label: figure.label, note: noteFor(figure) };
				if (figure.kind !== 'breakdown') {
					const value = valueText(project, figure, withheld);
					if (value === WITHHELD) anyWithheld = true;
					return { ...base, value };
				}
				const source = project.sources.find((s) => s.id === figure.sourceId)!;
				const rows = breakdownRows(figure, source).map(({ label, cell, reading }) => {
					const hide = reading.kind === 'withheld' || withheld.has(rowKey(figure, cell));
					if (hide) anyWithheld = true;
					const value = hide
						? WITHHELD
						: reading.kind === 'number'
							? format(reading, figure.measure)
							: 'Not recorded';
					return { label, value };
				});
				return { ...base, rows };
			});

		for (const segment of paragraphs.flat()) {
			if (segment.kind !== 'typed') continue;
			typed.push(segment.text);
			const value = Number(segment.text.replace(/[£,%]/g, ''));
			if (hiddenValues.has(value)) {
				problem(
					'check',
					`You typed ${segment.text}. This report withholds a number with that value, or one it would help a reader work out. If it is the same number, take it out.`
				);
			} else {
				problem('check', `${segment.text} was typed by hand, so it has no source in your data.`);
			}
		}
		for (const { what, level } of findInText(answer.text)) {
			problem(level, `This answer seems to contain ${what}.`);
		}
		const few = FEW_PEOPLE.exec(answer.text);
		if (few) {
			problem('check', `“${few[0]}” describes a very small group. Could someone recognise them?`);
		}

		const plain = plainText(paragraphs, figures);
		if (question.limit && plain.length > question.limit) {
			problem(
				'check',
				`This answer is ${plain.length - question.limit} characters over the limit.`
			);
		}
		return {
			key,
			prompt: question.prompt,
			...(question.limit ? { limit: question.limit } : {}),
			paragraphs,
			figures,
			plain
		};
	});

	const blank = answers.filter((answer) => answer.plain === '');
	if (blank.length === answers.length) {
		problems.push({ level: 'stop', questionKey: null, text: 'This report has no answers yet.' });
	} else if (blank.length > 0) {
		problems.push({
			level: 'check',
			questionKey: null,
			text:
				blank.length === 1
					? '1 question has no answer, so the download leaves it out.'
					: `${blank.length} questions have no answer, so the download leaves them out.`
		});
	}
	if (!project.organisation.trim()) {
		problems.push({ level: 'stop', questionKey: null, text: 'Add your organisation’s name.' });
	}
	return {
		templateId: template.id,
		title: template.name,
		organisation: project.organisation.trim(),
		project: project.name.trim(),
		period: project.period.trim(),
		answers,
		notes,
		anyWithheld,
		minimum: project.minimum,
		typed,
		problems
	};
}

function splitParagraphs(text: string): string[] {
	return text
		.split(/\n+/)
		.map((line) => line.trim())
		.filter(Boolean);
}

function segments(text: string): { kind: 'plain' | 'token'; text: string }[] {
	const parts: { kind: 'plain' | 'token'; text: string }[] = [];
	let from = 0;
	for (const match of text.matchAll(TOKEN)) {
		if (match.index > from) parts.push({ kind: 'plain', text: text.slice(from, match.index) });
		parts.push({ kind: 'token', text: match[1]!.trim() });
		from = match.index + match[0].length;
	}
	if (from < text.length) parts.push({ kind: 'plain', text: text.slice(from) });
	return parts;
}

const MONTH =
	'(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
/** Dates, years and times are not claims about results, so they need no source. */
const NOT_A_CLAIM = new RegExp(
	[
		`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}\\b(?:\\s+\\d{4})?`,
		`\\b${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?`,
		'\\b\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}\\b',
		'\\b(?:19|20)\\d{2}(?:\\s*[-–/]\\s*(?:\\d{4}|\\d{2}))?\\b',
		'\\b\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)\\b',
		'\\b\\d{1,2}:\\d{2}\\b'
	].join('|'),
	'gi'
);
const TYPED = /(?<![\w£.,])£?\d+(?:,\d{3})*(?:\.\d+)?%?(?!\w)/g;
const FEW_PEOPLE =
	/\b(one|two|three|four|[1-4])\s+(?:[a-z-]+\s+){0,2}?(people|persons?|participants?|clients?|residents?|members?|children|child|adults?|women|woman|men|man|girls?|boys?|families|family|refugees?|patients?|users?)\b/i;

function typedNumbers(text: string): Segment[] {
	const skip = [...text.matchAll(NOT_A_CLAIM)].map(
		(m) => [m.index, m.index + m[0].length] as const
	);
	const result: Segment[] = [];
	let from = 0;
	for (const match of text.matchAll(TYPED)) {
		const end = match.index + match[0].length;
		if (skip.some(([a, b]) => match.index >= a && end <= b)) continue;
		if (match.index > from) result.push({ kind: 'text', text: text.slice(from, match.index) });
		result.push({ kind: 'typed', text: match[0] });
		from = end;
	}
	if (from < text.length) result.push({ kind: 'text', text: text.slice(from) });
	return result;
}

/** Withheld values, and the totals of breakdowns with a gap, which would let a reader subtract. */
function withheldValues(project: Project, withheld: ReadonlyMap<string, Withheld>): Set<number> {
	const values = new Set<number>();
	for (const figure of project.figures) {
		if (isPair(figure)) continue;
		const source = project.sources.find((s) => s.id === figure.sourceId)!;
		if (figure.kind === 'total') {
			if (withheld.has(figure.id)) values.add(totalOf(figure, source).value);
			continue;
		}
		const cells = numberCells(figure, source);
		const hidden = cells.filter((cell) => withheld.has(rowKey(figure, cell)));
		hidden.forEach((cell) => values.add(numberAt(source, cell)));
		if (hidden.length === 1) values.add(add(cells.map((cell) => numberAt(source, cell))));
	}
	return values;
}

function plainText(paragraphs: Segment[][], figures: ShownFigure[]): string {
	const text = paragraphs.map((segments) => segments.map((s) => s.text).join(''));
	const lines = figures.map((figure) =>
		figure.rows
			? [`${figure.label}:`, ...figure.rows.map((row) => `- ${row.label}: ${row.value}`)].join('\n')
			: `${figure.label}: ${figure.value}`
	);
	return [...text, ...lines].join('\n\n');
}

export function topicName(topic: string): string {
	return TOPICS[topic] ?? 'Only this report';
}

/** What the withheld marker means, for the reader. */
export function withheldNote(report: Report): string {
	return `${WITHHELD} means a number is withheld to protect people’s privacy. Counts of fewer than ${report.minimum} people are withheld, and so are some larger numbers that would let a reader work them out.`;
}

export function cellsOf(
	figure: Figure,
	project: Project
): { sourceId: string; cells: CellRef[] }[] {
	if (!isPair(figure)) return [{ sourceId: figure.sourceId, cells: figure.cells }];
	return [figure.partId, figure.wholeId].flatMap((id) =>
		cellsOf(
			project.figures.find((f) => f.id === id)!,
			project
		)
	);
}
