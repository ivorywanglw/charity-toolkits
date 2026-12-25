import { namesPeople } from '../data/check';
import { findInText } from './identifiers';
import {
	MEASURES,
	breakdownRows,
	explain,
	explainRates,
	format,
	formatPounds,
	formatShare,
	isPair,
	isProtected,
	noNumber,
	totalOf,
	valueOf,
	type Amount,
	type BreakdownFigure,
	type Figure,
	type PairFigure,
	type TotalFigure
} from './figures';
import { templatesInUse, type Answer, type Project } from './project';
import type { Withheld } from './suppression';
import { TOPICS, type Question, type Template } from './templates';
import { add, heading, readAt, type CellRef } from './table';
import { rowKey } from './withholding';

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
	/** The rate behind each estimate. It stays with the answer, because a copied answer has no notes. */
	estimates?: string[];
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
	figure: Exclude<Figure, BreakdownFigure>,
	withheld: ReadonlyMap<string, Withheld>
): string {
	if (withheld.has(figure.id)) return WITHHELD;
	const sourceOf = (f: { sourceId: string }) => project.sources.find((s) => s.id === f.sourceId)!;
	if (figure.kind === 'value') {
		return `an estimated ${formatPounds(valueOf(figure, sourceOf(figure)))}`;
	}
	if (figure.kind === 'total') return format(totalOf(figure, sourceOf(figure)), figure.measure);
	return compared(project, figure).text;
}

/** Two totals compared, as a number for other tools and in the words that a report prints. */
export function compared(project: Project, figure: PairFigure) {
	const [part, whole] = pair(project, figure);
	const [a, b] = [part, whole].map((f) =>
		totalOf(
			f,
			project.sources.find((s) => s.id === f.sourceId)!
		)
	) as [Amount, Amount];
	const { measure } = part;
	if (figure.kind === 'share') {
		const text = formatShare(a.value, b.value);
		const percent = Number(text.slice(0, -1));
		// “Under 1%” is all that the report says, and a number would say more or say it wrongly.
		return { value: Number.isNaN(percent) ? text : percent, unit: '%' as const, measure, text };
	}
	const difference: Amount = {
		value: add([a.value, -b.value]),
		decimals: Math.max(a.decimals, b.decimals),
		unit: a.unit
	};
	const { value, unit } = difference;
	return { value, unit, measure, text: format(difference, measure) };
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
				const rows = breakdownRows(figure, source).map((row) => {
					const { label, cells, reading } = row;
					const hide = reading.kind === 'withheld' || withheld.has(rowKey(figure, cells));
					if (hide) anyWithheld = true;
					const value = hide
						? WITHHELD
						: reading.kind === 'number'
							? format(reading, figure.measure)
							: noNumber(row);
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

		const used = [
			...paragraphs.flat().flatMap((s) => (s.kind === 'figure' ? [s.figureId] : [])),
			...answer.figures
		];
		const estimates = project.figures.flatMap((figure) => {
			if (figure.kind !== 'value' || !used.includes(figure.id)) return [];
			const source = project.sources.find((s) => s.id === figure.sourceId)!;
			return [`“${figure.label}” is an estimate: ${explainRates(figure, source)}.`];
		});
		const plain = plainText(paragraphs, figures, estimates);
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
			...(estimates.length > 0 ? { estimates } : {}),
			plain
		};
	});

	for (const figure of project.figures.filter((f) => notes.some((n) => n.figureId === f.id))) {
		const text = countBehindPercentage(project, figure, withheld);
		if (text) problems.push({ level: 'check', questionKey: null, text });
	}
	for (const { figureId } of notes) {
		const figure = project.figures.find((f) => f.id === figureId)!;
		if (isPair(figure)) continue;
		const source = project.sources.find((s) => s.id === figure.sourceId)!;
		if (!namesPeople(source, figure.cells, figure.measure)) continue;
		problems.push({
			level: 'check',
			questionKey: null,
			text: `“${figure.label}” looks like a count of people, but it is set as “${MEASURES[figure.measure].name}”, so a small number in it is not withheld.`
		});
	}
	for (const text of closeCounts(project, notes, withheld)) {
		problems.push({ level: 'check', questionKey: null, text });
	}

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

/**
 * Two counts a few apart can reveal a small group if one is part of the other. When the files do not
 * show whether that is so, only a person can say.
 */
function closeCounts(
	project: Project,
	notes: Note[],
	withheld: ReadonlyMap<string, Withheld>
): string[] {
	const counts = figuresShown(project).flatMap((figure) => {
		if (figure.kind !== 'total' || !isProtected(figure) || withheld.has(figure.id)) return [];
		const source = project.sources.find((s) => s.id === figure.sourceId)!;
		return [{ figure, value: totalOf(figure, source).value }];
	});
	const files = new Map([...project.earlier, ...project.sources].map((s) => [s.id, s]));
	for (const report of project.published) {
		for (const figure of report.figures) {
			if (figure.kind !== 'total' || !isProtected(figure) || !report.shown[figure.id]) continue;
			const { value } = totalOf(figure, files.get(figure.sourceId)!);
			const isHere = counts.some((c) => c.value === value && c.figure.label === figure.label);
			if (!isHere) counts.push({ figure: { ...figure, id: `${report.id}/${figure.id}` }, value });
		}
	}
	return counts.flatMap((a, i) =>
		counts.slice(i + 1).flatMap((b) => {
			const apart = Math.abs(a.value - b.value);
			if (apart === 0 || apart >= project.minimum) return [];
			if (!notes.some((n) => n.figureId === a.figure.id || n.figureId === b.figure.id)) return [];
			return [
				`“${a.figure.label}” is ${a.value} and “${b.figure.label}” is ${b.value}. If one group is part of the other, a reader can work out a group of ${apart}. In that case, leave one of them out of every report.`
			];
		})
	);
}

/** A percentage column in the file can give a small count away: 6% of 50 people is 3 people. */
function countBehindPercentage(
	project: Project,
	figure: Figure,
	withheld: ReadonlyMap<string, Withheld>
): string | null {
	if (isPair(figure)) return null;
	const source = project.sources.find((s) => s.id === figure.sourceId)!;
	const percentages = figure.cells.flatMap((cell) => {
		const reading = readAt(source, cell);
		if (reading.kind !== 'number') return [];
		const isPercentage =
			reading.unit === '%' || /%|per ?cent|proportion|share/i.test(heading(source, cell.col));
		return isPercentage ? [reading.value] : [];
	});
	for (const other of figuresShown(project)) {
		if (other.kind !== 'total' || !isProtected(other) || withheld.has(other.id)) continue;
		const all = totalOf(
			other,
			project.sources.find((s) => s.id === other.sourceId)!
		).value;
		for (const percentage of percentages) {
			const count = Math.round((all * percentage) / 100);
			if (count < 1 || count >= project.minimum) continue;
			return `“${figure.label}” shows ${percentage}%. If that is a share of “${other.label}”, a reader can work out that it means about ${count} ${count === 1 ? 'person' : 'people'}, which this report would withhold. In that case, leave it out.`;
		}
	}
	return null;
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

const PEOPLE =
	'people|persons?|participants?|clients?|residents?|members?|children|child|adults?|women|woman|men|man|girls?|boys?|families|family|refugees?|patients?|users?';
const COUNTED = `${PEOPLE}|volunteers?|households?|visits?|attendances?|sessions?|meals?|hours?|parcels?|calls?|events?`;
const MONTH =
	'(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
/** Dates, years and times are not claims about results, so they need no source. */
const NOT_A_CLAIM = new RegExp(
	[
		`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}\\b(?:\\s+\\d{4})?`,
		`\\b${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?`,
		'\\b\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}\\b',
		// “In 1950” is a year. “1950 people” is not.
		`\\b(?:19|20)\\d{2}(?:\\s*[-–/]\\s*(?:\\d{4}|\\d{2}))?\\b(?!\\s+(?:[a-z-]+\\s+)?(?:${COUNTED})\\b)`,
		'\\b\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)\\b',
		'\\b\\d{1,2}:\\d{2}\\b'
	].join('|'),
	'gi'
);
const NUMBER_WORD =
	'(?:ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty|hundreds?|thousands?|millions?|dozens?)';
const SMALL_WORD = '(?:one|two|three|four|five|six|seven|eight|nine)';
/** “12”, “£1,500”, “20%”, “20k”, “£3 million”, “twenty-five”. Words below ten are too common. */
const TYPED = new RegExp(
	[
		'(?<![\\w£.,])£?\\d+(?:,\\d{3})*(?:\\.\\d+)?(?:%|k|m|bn|\\s(?:thousand|million|billion))?(?!\\w)',
		`\\b(?:${SMALL_WORD}[\\s-])?${NUMBER_WORD}(?:(?:[\\s-]and)?[\\s-](?:${NUMBER_WORD}|${SMALL_WORD}))*\\b`
	].join('|'),
	'gi'
);
const FEW_PEOPLE = new RegExp(
	`\\b(one|two|three|four|[1-4])\\s+(?:[a-z-]+\\s+){0,2}?(${PEOPLE})\\b`,
	'i'
);

function typedNumbers(text: string): Segment[] {
	const skip = [...text.matchAll(NOT_A_CLAIM)]
		// “12 may return” is not a date.
		.filter((m) => !/\bmay\b/.test(m[0]))
		.map((m) => [m.index, m.index + m[0].length] as const);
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
		if (isPair(figure) || figure.kind === 'value') continue;
		const source = project.sources.find((s) => s.id === figure.sourceId)!;
		if (figure.kind === 'total') {
			if (withheld.has(figure.id)) values.add(totalOf(figure, source).value);
			continue;
		}
		const rows = breakdownRows(figure, source).flatMap(({ cells, reading }) =>
			reading.kind === 'number' ? [{ cells, value: reading.value }] : []
		);
		const hidden = rows.filter(({ cells }) => withheld.has(rowKey(figure, cells)));
		hidden.forEach(({ value }) => values.add(value));
		if (hidden.length === 1) values.add(add(rows.map(({ value }) => value)));
	}
	return values;
}

function plainText(paragraphs: Segment[][], figures: ShownFigure[], estimates: string[]): string {
	const text = paragraphs.map((segments) => segments.map((s) => s.text).join(''));
	const lines = figures.map((figure) =>
		figure.rows
			? [`${figure.label}:`, ...figure.rows.map((row) => `- ${row.label}: ${row.value}`)].join('\n')
			: `${figure.label}: ${figure.value}`
	);
	return [...text, ...lines, ...estimates].join('\n\n');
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
