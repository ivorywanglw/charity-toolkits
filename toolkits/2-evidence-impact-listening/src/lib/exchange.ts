import { charityNumberOf } from './charity-number';
import {
	breakdownRows,
	format,
	isPair,
	isRounded,
	numberCells,
	published,
	ROUND_TO,
	totalOf,
	valueOf,
	type Measure
} from './figures';
import type { Project } from './project';
import { basisText, compared, valueText, type Report } from './report';
import type { Withheld } from './suppression';
import { cellAt, cellName, read, type CellRef, type Source } from './table';
import { TEMPLATES } from './templates';
import { countsPeople, rowKey } from './withholding';

/**
 * Writes the shared pilos.exchange/0.1 file (see packages/exchange-format). It describes only what
 * a checked report already shows.
 *
 * A record is never edited after it was exported. If a figure still says the same, its record is
 * repeated. If not, a new record names the one it replaces. A figure that is taken out and one that is
 * now withheld are both withdrawn in the same words, because a reader who could tell them apart would
 * know that a number became small.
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

/** What the data files have said so far. It is part of the saved work. */
export interface Exported {
	/** The id of the source that stands for the reports themselves, the same in every file. */
	listId: string | null;
	/** The last record of each fact, by report, by figure or by a row of a figure. */
	records: Record<string, ExportedRecord>;
}

export interface ExportedRecord {
	id: string;
	supersedes: string | null;
	/** Null once it is withdrawn. */
	confirmed: { by: string; at: string } | null;
	/** Ids of the templates whose files gave it. */
	reports: string[];
	/** What it said, to notice a change. Null when that no longer holds. */
	said: string | null;
}

interface Evidence {
	source_id: string;
	locator: string | null;
	quote: string;
}

interface Fact {
	content: object;
	evidence: Evidence[];
}

const LIST = 'Reports made with the impact report helper';

const reportSlot = (templateId: string) => `report:${templateId}`;
/** Rows keep their order in a figure when its file is replaced, and a position holds no words. */
const rowSlot = (figureId: string, row: number) => `${figureId}/${row}`;

/**
 * What the work says now, apart from anything withheld. A fact reads the same in every report that
 * shows it, so its evidence names no report.
 */
function factsIn(
	project: Project,
	withheld: ReadonlyMap<string, Withheld>,
	listId: string
): Map<string, Fact> {
	const facts = new Map<string, Fact>();
	const name = project.name.trim();

	for (const template of [...TEMPLATES, ...project.custom]) {
		const approval = project.approvals[template.id];
		if (!approval) continue;
		const title = [template.name, name, project.period.trim()].filter(Boolean).join(', ');
		facts.set(reportSlot(template.id), {
			content: {
				kind: 'chain_event',
				event: 'reports_progress',
				event_date: approval.at.slice(0, 10),
				commitment_id: null,
				summary: title
			},
			evidence: [{ source_id: listId, locator: 'Title of the report', quote: title }]
		});
	}

	const names = new Map<string, number>();
	/** A label in another script has no letters left, so several could end up with one name. */
	const attributeFor = (label: string) => {
		const words = slug(label, '_');
		const base = /^[a-z]/.test(words) ? words : `figure_${words || 'unnamed'}`;
		const uses = (names.get(base) ?? 0) + 1;
		names.set(base, uses);
		return `metric.${uses === 1 ? base : `${base}_${uses}`}`;
	};

	for (const figure of project.figures) {
		const state = (
			slot: string,
			attribute: string,
			value: number | string,
			unit: string,
			evidence: Evidence[]
		) =>
			facts.set(slot, {
				content: {
					kind: 'statement',
					subject: name ? `project:${slug(name, '-')}` : 'organisation',
					attribute,
					value,
					unit,
					as_of: null
				},
				evidence
			});
		const inReport = (quote: string): Evidence[] => [
			{ source_id: listId, locator: `“${figure.label}”: ${basisText(project, figure)}`, quote }
		];

		if (isPair(figure)) {
			const attribute = attributeFor(figure.label);
			if (withheld.has(figure.id)) continue;
			const { value, unit, measure, text } = compared(project, figure);
			state(figure.id, attribute, value, unitOf(measure, unit), inReport(text));
			continue;
		}
		const source = project.sources.find(({ id }) => id === figure.sourceId)!;
		/** People are quoted from the report, because the file has the exact number. */
		const quote = (cells: CellRef[], printed: string) =>
			countsPeople(figure)
				? inReport(printed)
				: numberCells({ cells }, source).map((cell) => evidenceFrom(source, cell));

		if (figure.kind === 'breakdown') {
			breakdownRows(figure, source).forEach(({ label, cells, reading }, i) => {
				const attribute = attributeFor(`${figure.label} ${label}`);
				if (reading.kind !== 'number' || withheld.has(rowKey(figure, cells))) return;
				const unit = unitOf(figure.measure, reading.unit);
				const shown = published(reading, figure.measure);
				const evidence = quote(cells, format(shown, figure.measure));
				state(rowSlot(figure.id, i), attribute, shown.value, unit, evidence);
			});
			continue;
		}
		const attribute = attributeFor(figure.label);
		if (withheld.has(figure.id)) continue;
		const text = valueText(project, figure, withheld);
		if (figure.kind === 'value') {
			// The file holds the hours and not the rate, so only the report can be quoted.
			state(figure.id, attribute, valueOf(figure, source), 'GBP', inReport(text));
		} else {
			const { value, unit } = published(totalOf(figure, source), figure.measure);
			state(figure.id, attribute, value, unitOf(figure.measure, unit), quote(figure.cells, text));
		}
	}
	return facts;
}

/** The same words for every withdrawn record, and none that a person typed. */
const WITHDRAWN: Fact = {
	content: {
		kind: 'statement',
		subject: 'organisation',
		attribute: 'metric.withdrawn',
		value: null,
		unit: null,
		as_of: null
	},
	evidence: []
};

const wordsOf = ({ content, evidence }: Fact) => JSON.stringify([content, evidence]);

/** Returns the file for a checked report, and what to keep so that the next file can follow it. */
export function buildExchange(
	project: Project,
	report: Report,
	withheld: ReadonlyMap<string, Withheld>,
	version: string
) {
	const { templateId } = report;
	const listId = project.exported.listId ?? crypto.randomUUID();
	const facts = factsIn(project, withheld, listId);
	const log = { ...project.exported.records };
	const records: object[] = [];
	const cited = new Set<string>();

	const write = (slot: string, record: ExportedRecord, { content, evidence }: Fact) => {
		log[slot] = record;
		evidence.forEach(({ source_id }) => cited.add(source_id));
		records.push({
			id: record.id,
			state: record.confirmed ? 'confirmed' : 'withdrawn',
			confirmed_by: record.confirmed?.by ?? null,
			confirmed_at: record.confirmed?.at ?? null,
			visibility: 'owner',
			supersedes: record.supersedes,
			...content,
			evidence
		});
	};
	const replaced = (old: ExportedRecord | undefined) => ({
		id: crypto.randomUUID(),
		supersedes: old?.id ?? null
	});

	// A file speaks for every figure that its report shows, and for what the report gave before.
	const shown = new Set(report.notes.map((note) => note.figureId));
	const isHere = (slot: string) =>
		slot === reportSlot(templateId) || shown.has(slot.split('/')[0]!);
	const withThis = (old?: ExportedRecord) => [...new Set([...(old?.reports ?? []), templateId])];
	const { role: by, at } = project.approvals[templateId]!;
	for (const [slot, fact] of facts) {
		if (!isHere(slot)) continue;
		const old = log[slot];
		const said = wordsOf(fact);
		const record =
			old?.confirmed && old.said === said ? old : { ...replaced(old), confirmed: { by, at }, said };
		write(slot, { ...record, reports: withThis(old) }, fact);
	}

	for (const [slot, old] of Object.entries(project.exported.records)) {
		const isGiven = facts.has(slot);
		if (isHere(slot) ? isGiven : !old.reports.includes(templateId)) continue;
		const others = old.reports.filter((id) => id !== templateId);
		// Taken out of this report only. Another one gave it too, and speaks for it.
		if (old.confirmed && isGiven && others.length > 0) {
			log[slot] = { ...old, reports: others };
			continue;
		}
		// Later files repeat a withdrawal, for a reader who missed the first one.
		const record = old.confirmed ? { ...replaced(old), confirmed: null, said: null } : old;
		write(slot, { ...record, reports: withThis(old) }, WITHDRAWN);
	}

	const isSafe =
		withheld.size === 0 && Object.values(log).every((record) => record.confirmed !== null);
	return {
		file: {
			format: 'pilos.exchange/0.1',
			exported_at: new Date().toISOString(),
			tool: { name: 'evidence-and-impact', version },
			owner: {
				name: project.organisation.trim(),
				org_id: charityNumberOf(project).id,
				post: null
			},
			sources: [
				...project.sources
					.filter((source) => cited.has(source.id))
					.map((source) => ({
						id: source.id,
						kind: 'spreadsheet',
						title: source.name,
						url: null,
						sha256: isSafe && !couldConfirmGuess(project, source) ? source.sha256 : null
					})),
				{ id: listId, kind: 'document', title: LIST, url: null, sha256: null }
			],
			records
		},
		exported: { listId, records: log } satisfies Exported
	};
}

/** For saved work, which must not keep what a data file said about a number that is now withheld. */
export function forgetChanged(project: Project, withheld: ReadonlyMap<string, Withheld>): Exported {
	const { listId, records } = project.exported;
	if (listId === null) return project.exported;
	const facts = factsIn(project, withheld, listId);
	const kept = Object.entries(records).map(([slot, record]) => {
		const fact = facts.get(slot);
		const isSame = fact !== undefined && wordsOf(fact) === record.said;
		return [slot, isSame ? record : { ...record, said: null }];
	});
	return { listId, records: Object.fromEntries(kept) };
}

/**
 * A fingerprint lets someone who knows the other cells test guesses at one. So it is left out when the
 * file has a small number, or a number of people that a report rounds. It is also left out once
 * anything is withdrawn. Otherwise it would go only when a number became small, and stay when a
 * figure was taken out.
 */
function couldConfirmGuess(project: Project, source: Source): boolean {
	const figures = [...project.figures, ...project.published.flatMap((report) => report.figures)];
	const isCounted = figures.some(
		(figure) => !isPair(figure) && figure.sourceId === source.id && countsPeople(figure)
	);
	return (
		isCounted ||
		source.rows.flat().some((cell) => {
			const reading = read(cell.value);
			return (
				reading.kind === 'withheld' ||
				(reading.kind === 'number' && reading.value > 0 && reading.value < project.minimum)
			);
		})
	);
}

/** No character position, which would show how many digits the cells before it have. */
function evidenceFrom(source: Source, ref: CellRef): Evidence {
	const { start, end } = cellAt(source, ref)!;
	return { source_id: source.id, locator: cellName(ref), quote: source.text.slice(start, end) };
}

function unitOf(measure: Measure, unit: string | null): string {
	if (unit === '%') return 'percent';
	if (unit === '£') return 'GBP';
	return isRounded(measure)
		? `${UNITS[measure]}, rounded to the nearest ${ROUND_TO}`
		: UNITS[measure];
}

function slug(text: string, joiner: string): string {
	return text
		.normalize('NFKD')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim()
		.replaceAll(' ', joiner);
}
