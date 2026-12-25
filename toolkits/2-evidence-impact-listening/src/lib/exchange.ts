import { codePoints } from './csv';
import {
	breakdownRows,
	isPair,
	isProtected,
	numberCells,
	totalOf,
	type Figure,
	type Measure,
	type TotalFigure
} from './figures';
import type { Approval, Project } from './project';
import { basisText, rowKey, valueText, type Report } from './report';
import type { Withheld } from './suppression';
import { cellAt, cellName, type CellRef, type Source } from './table';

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
	const done = new Set<string>();
	const sources: object[] = [];
	const records: object[] = [];

	for (const { report, approval } of checked) {
		const document = crypto.randomUUID();
		const title = [report.title, report.project, report.period].filter(Boolean).join(', ');
		sources.push({ id: document, kind: 'document', title, url: null, sha256: null });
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
				attribute: `metric.${attribute(label)}`,
				value,
				unit,
				as_of: null,
				evidence
			});

		for (const note of report.notes) {
			const figure = figures.get(note.figureId)!;
			if (done.has(figure.id)) continue;
			done.add(figure.id);

			if (figure.kind === 'breakdown') {
				const source = sourceOf(figure.sourceId);
				for (const { label, cell, reading } of breakdownRows(figure, source)) {
					if (reading.kind !== 'number' || withheld.has(rowKey(figure, cell))) continue;
					quoted.add(source.id);
					statement(
						`${figure.label} ${label}`,
						reading.value,
						unitOf(figure.measure, reading.unit),
						[quote(source, cell)]
					);
				}
				continue;
			}
			if (withheld.has(figure.id)) continue;
			const fromReport: Evidence = {
				source_id: document,
				locator: `Figure ${note.number}. ${basisText(project, figure)}`,
				quote: valueText(project, figure, withheld)
			};
			if (isPair(figure)) {
				const part = figures.get(figure.partId) as TotalFigure;
				const unit = figure.kind === 'share' ? 'percent' : UNITS[part.measure];
				statement(figure.label, fromReport.quote, unit, [fromReport]);
				continue;
			}
			const source = sourceOf(figure.sourceId);
			const cells = numberCells(figure, source);
			const canQuote =
				!isProtected(figure) || cells.every((cell) => printed.has(key(source, cell)));
			if (canQuote) quoted.add(source.id);
			const amount = totalOf(figure, source);
			statement(
				figure.label,
				amount.value,
				unitOf(figure.measure, amount.unit),
				canQuote ? cells.map((cell) => quote(source, cell)) : [fromReport]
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
					// Someone who knew every other cell could use the fingerprint to test guesses at a
					// withheld one, so it is left out whenever something is withheld.
					sha256: withheld.size === 0 ? source.sha256 : null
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
		if (isPair(figure)) continue;
		for (const cell of figure.cells) {
			const shown =
				figure.kind === 'breakdown'
					? !withheld.has(rowKey(figure, cell))
					: figure.cells.length === 1 && !withheld.has(figure.id);
			if (shown) printed.add(`${figure.sourceId}:${cellName(cell)}`);
		}
	}
	return printed;
}

/** Positions count characters in the decoded file, from 0, with the end not included. */
function quote(source: Source, ref: CellRef): Evidence {
	const { start, end } = cellAt(source, ref)!;
	const from = codePoints(source.text, start);
	const to = codePoints(source.text, end);
	return {
		source_id: source.id,
		locator: `${cellName(ref)} (characters ${from} to ${to})`,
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

function attribute(label: string): string {
	const name = slug(label, '_');
	return /^[a-z]/.test(name) ? name : `figure_${name || 'unnamed'}`;
}
