import { codePoints } from './csv';
import {
	breakdownRows,
	format,
	isPair,
	numberCells,
	rowCells,
	totalOf,
	valueOf,
	type BreakdownFigure,
	type Figure,
	type Measure,
	type TotalFigure
} from './figures';
import type { Approval, Project } from './project';
import { basisText, valueText, type Report } from './report';
import type { Withheld } from './suppression';
import { cellAt, cellName, read, type CellRef, type Source } from './table';
import { countsPeople, rowKey } from './withholding';

/**
 * Writes the shared pilos.exchange/0.1 file (see packages/exchange-format). It describes only what
 * the checked reports already show. A cell that a report does not print is never quoted: the parts
 * of a published total can include a count that is withheld.
 */

const UNITS: Record<Measure, string> = {
	people: 'people',
	attendances: 'attendances',
	volunteers: 'volunteers or staff',
	activity: 'activities',
	money: 'GBP',
	hours: 'hours or days',
	other: 'count'
};

interface Evidence {
	source_id: string;
	locator: string | null;
	quote: string;
}

export function buildExchange(
	project: Project,
	checked: { report: Report; approval: Approval }[],
	withheld: ReadonlyMap<string, Withheld>,
	version: string
) {
	const figures = new Map(project.figures.map((figure) => [figure.id, figure]));
	const sourceOf = (id: string) => project.sources.find((source) => source.id === id)!;
	const printed = printedCells(
		checked.map(({ report }) => report),
		figures,
		withheld
	);
	const quoted = new Set<string>();
	const isSafe = (source: Source) =>
		withheld.size === 0 && !hasSmallNumber(source, project.minimum);
	const quote = (source: Source, cell: CellRef) => evidenceFrom(source, cell, isSafe(source));
	const done = new Set<string>();
	const sources: object[] = [];
	const records: object[] = [];

	for (const { report, approval } of checked) {
		const document = crypto.randomUUID();
		const title = [report.title, report.project, report.period].filter(Boolean).join(', ');
		sources.push({ id: document, kind: 'document', title, url: null, sha256: null });
		const names = new Map<string, number>();
		/** A label in another script has no letters left, so several could end up with one name. */
		const uniqueName = (label: string) => {
			const words = slug(label, '_');
			const name = /^[a-z]/.test(words) ? words : `figure_${words || 'unnamed'}`;
			const uses = (names.get(name) ?? 0) + 1;
			names.set(name, uses);
			return uses === 1 ? name : `${name}_${uses}`;
		};
		const base = () => ({
			id: crypto.randomUUID(),
			state: 'confirmed',
			confirmed_by: approval.role,
			confirmed_at: approval.at,
			visibility: 'owner',
			supersedes: null
		});
		records.push({
			...base(),
			kind: 'chain_event',
			event: 'reports_progress',
			event_date: approval.at.slice(0, 10),
			commitment_id: null,
			summary: title,
			evidence: [{ source_id: document, locator: 'title', quote: title }]
		});

		const statement = (label: string, value: number | string, unit: string, evidence: Evidence[]) =>
			records.push({
				...base(),
				kind: 'statement',
				subject: report.project ? `project:${slug(report.project, '-')}` : 'organisation',
				attribute: `metric.${uniqueName(label)}`,
				value,
				unit,
				as_of: null,
				evidence
			});

		for (const note of report.notes) {
			const figure = figures.get(note.figureId)!;
			if (done.has(figure.id)) continue;
			done.add(figure.id);
			const inReport = (text: string): Evidence => ({
				source_id: document,
				locator: `Figure ${note.number}. ${basisText(project, figure)}`,
				quote: text
			});
			/** Quotes the cells that were added, or only the report if one of them is not printed. */
			const quoteAll = (
				from: TotalFigure | BreakdownFigure,
				source: Source,
				all: CellRef[],
				text: string
			) => {
				const cells = numberCells({ ...from, cells: all }, source);
				if (countsPeople(from) && !cells.every((cell) => printed.has(key(source, cell)))) {
					return [inReport(text)];
				}
				quoted.add(source.id);
				return cells.map((cell) => quote(source, cell));
			};

			if (figure.kind === 'breakdown') {
				const source = sourceOf(figure.sourceId);
				for (const { label, cells, reading } of breakdownRows(figure, source)) {
					if (reading.kind !== 'number' || withheld.has(rowKey(figure, cells))) continue;
					statement(
						`${figure.label} ${label}`,
						reading.value,
						unitOf(figure.measure, reading.unit),
						quoteAll(figure, source, cells, format(reading, figure.measure))
					);
				}
				continue;
			}
			if (withheld.has(figure.id)) continue;
			if (figure.kind === 'value') {
				// The file holds the hours and not the rate, so only the report can be quoted.
				const text = valueText(project, figure, withheld);
				statement(figure.label, valueOf(figure, sourceOf(figure.sourceId)), 'GBP', [
					inReport(text)
				]);
				continue;
			}
			if (isPair(figure)) {
				const fromReport = inReport(valueText(project, figure, withheld));
				const part = figures.get(figure.partId) as TotalFigure;
				const unit = figure.kind === 'share' ? 'percent' : UNITS[part.measure];
				statement(figure.label, fromReport.quote, unit, [fromReport]);
				continue;
			}
			const source = sourceOf(figure.sourceId);
			const amount = totalOf(figure, source);
			statement(
				figure.label,
				amount.value,
				unitOf(figure.measure, amount.unit),
				quoteAll(figure, source, figure.cells, valueText(project, figure, withheld))
			);
		}
	}

	return {
		format: 'pilos.exchange/0.1',
		exported_at: new Date().toISOString(),
		tool: { name: 'evidence-and-impact', version },
		owner: { name: project.organisation.trim(), org_id: null, post: null },
		sources: [
			...project.sources
				.filter((source) => quoted.has(source.id))
				.map((source) => ({
					id: source.id,
					kind: 'spreadsheet',
					title: source.name,
					url: null,
					sha256: isSafe(source) ? source.sha256 : null
				})),
			...sources
		],
		records
	};
}

const key = (source: Source, cell: CellRef) => `${source.id}:${cellName(cell)}`;

/** Cells whose own value appears in a checked report. */
function printedCells(
	reports: Report[],
	figures: Map<string, Figure>,
	withheld: ReadonlyMap<string, Withheld>
): Set<string> {
	const printed = new Set<string>();
	for (const { figureId } of reports.flatMap((report) => report.notes)) {
		const figure = figures.get(figureId)!;
		if (isPair(figure) || figure.kind === 'value') continue;
		const rows = figure.kind === 'breakdown' ? rowCells(figure) : [figure.cells];
		for (const cells of rows) {
			const itemKey = figure.kind === 'breakdown' ? rowKey(figure, cells) : figure.id;
			if (cells.length !== 1 || withheld.has(itemKey)) continue;
			printed.add(`${figure.sourceId}:${cellName(cells[0]!)}`);
		}
	}
	return printed;
}

/**
 * A fingerprint lets someone who knows the other cells test guesses at a small one. The positions of
 * the cells either side show how many digits it has. Both are left out if the file has a small number.
 */
function hasSmallNumber(source: Source, minimum: number): boolean {
	return source.rows.flat().some((cell) => {
		const reading = read(cell.value);
		return (
			reading.kind === 'withheld' ||
			(reading.kind === 'number' && reading.value > 0 && reading.value < minimum)
		);
	});
}

/** Positions count characters in the decoded file, from 0, with the end not included. */
function evidenceFrom(source: Source, ref: CellRef, withPosition: boolean): Evidence {
	const { start, end } = cellAt(source, ref)!;
	const from = codePoints(source.text, start);
	const to = codePoints(source.text, end);
	return {
		source_id: source.id,
		locator: withPosition ? `${cellName(ref)} (characters ${from} to ${to})` : cellName(ref),
		quote: source.text.slice(start, end)
	};
}

function unitOf(measure: Measure, unit: string | null): string {
	if (unit === '%') return 'percent';
	return unit === '£' ? 'GBP' : UNITS[measure];
}

function slug(text: string, joiner: string): string {
	return text
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim()
		.replaceAll(' ', joiner);
}
