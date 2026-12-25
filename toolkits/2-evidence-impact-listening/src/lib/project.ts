import type { CharityRegister } from 'identifiers';
import { REGISTERS } from './charity-number';
import type { Cover } from './covers';
import { FileProblem, decode, readCsv } from './csv';
import type { Exported } from './exchange';
import { findInRows, type FileFinding } from './identifiers';
import { hoursWithoutRate, isPair, isRate, rowCells, type Figure } from './figures';
import { guessHeadingRow, guessLabelCol, listsPeople } from '../data/check';
import { cellName, type CellRef, type Source } from './table';
import { TEMPLATES, type Template } from './templates';
import type { Published } from './withholding';

export interface Answer {
	/** Figures are written into the text as {label}. */
	text: string;
	/** Ids of figures shown under the text. */
	figures: string[];
}

export interface Approval {
	/** A role such as “Programme manager”. Never a name. */
	role: string;
	at: string;
	/** Fingerprint of the report that was checked. A later change makes it out of date. */
	digest: string;
}

export interface Project {
	organisation: string;
	/** The number on a charity register, as typed. It is optional and may be wrong. */
	charityNumber: string;
	register: CharityRegister | '';
	name: string;
	period: string;
	/** Counts of people below this are withheld. Never lower than 5. */
	minimum: number;
	sources: Source[];
	figures: Figure[];
	/** Ids of the built-in or custom templates in use. */
	reports: string[];
	custom: Template[];
	/** Shared answers, by topic, so the same point is written once. */
	answers: Record<string, Answer>;
	/** Answers for one funder only, by “template/question”. */
	overrides: Record<string, Answer>;
	approvals: Record<string, Approval>;
	/** Reports that were downloaded or copied, and so can no longer be changed. */
	published: Published[];
	/** Which rows of one table another one splits up, where the numbers alone cannot say. */
	covers: Cover[];
	/** Files that were replaced or removed, kept while a sent report still depends on them. */
	earlier: Source[];
	/** What the data files have said, so that the next one can replace it. */
	exported: Exported;
}

export const LOWEST_MINIMUM = 5;

export function emptyProject(): Project {
	return {
		organisation: '',
		charityNumber: '',
		register: '',
		name: '',
		period: '',
		minimum: LOWEST_MINIMUM,
		sources: [],
		figures: [],
		reports: [],
		custom: [],
		answers: {},
		overrides: {},
		approvals: {},
		published: [],
		covers: [],
		earlier: [],
		exported: { listId: null, records: {} }
	};
}

export function templatesInUse(project: Pick<Project, 'reports' | 'custom'>): Template[] {
	return [...TEMPLATES, ...project.custom].filter((t) => project.reports.includes(t.id));
}

export async function sha256(data: Uint8Array | string): Promise<string> {
	const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
	const hash = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
	return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export interface OpenedFile {
	source: Source;
	findings: FileFinding[];
}

export async function openCsv(name: string, bytes: Uint8Array): Promise<OpenedFile> {
	const text = decode(bytes);
	const rows = readCsv(text);
	const headingRow = guessHeadingRow(rows);
	const source: Source = {
		id: crypto.randomUUID(),
		name,
		sha256: await sha256(bytes),
		text,
		rows,
		headingRow,
		labelCol: guessLabelCol(rows, headingRow)
	};
	return { source, findings: personalDetails(source) };
}

function personalDetails(source: Source): FileFinding[] {
	const findings = findInRows(source.rows, source.headingRow);
	if (listsPeople(source)) {
		findings.push({ what: 'a row for each person', level: 'stop', where: 'the table', count: 1 });
	}
	return findings;
}

const FORMAT = 'evidence-and-impact/1';

/** The working file keeps the whole project, including withheld numbers, on the person's computer. */
export function saveProject(project: Project): string {
	const withoutRows = (all: Source[]) => all.map(({ rows: _, ...source }) => source);
	const sources = withoutRows(project.sources);
	const earlier = withoutRows(project.earlier);
	return JSON.stringify({ format: FORMAT, ...project, sources, earlier }, null, '\t');
}

export function loadProject(json: string): Project {
	const wrong = new FileProblem('This is not a working file saved from this tool.');
	let data: Record<string, unknown>;
	try {
		data = JSON.parse(json);
	} catch {
		throw wrong;
	}
	if (!isRecord(data) || data.format !== FORMAT) throw wrong;
	const { format: _, ...rest } = data;
	const project = { ...emptyProject(), ...rest } as Project;
	try {
		const withRows = (all: Source[]) =>
			all.map((source) => ({ ...source, rows: readCsv(source.text) }));
		const sources = withRows(project.sources);
		const earlier = withRows(project.earlier);
		const loaded = {
			...project,
			sources,
			earlier,
			minimum: Math.max(LOWEST_MINIMUM, Number(project.minimum) || 0)
		};
		assertComplete(loaded);
		// The file could have been edited since it was saved, so it gets the same checks as a new one.
		const holdsPeople = [...sources, ...earlier].some((source) =>
			personalDetails(source).some((finding) => finding.level === 'stop')
		);
		if (!holdsPeople) return loaded;
	} catch {
		throw new FileProblem('This working file is damaged, so it cannot be opened.');
	}
	throw new FileProblem(
		'This working file seems to hold details about individual people, so it was not opened.'
	);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Checks the links between parts, because everything after this relies on them. */
function assertComplete(project: Project) {
	const ok = (condition: boolean) => {
		if (!condition) throw new Error('damaged');
	};
	const isAnswer = (a: unknown) =>
		isRecord(a) &&
		typeof a.text === 'string' &&
		Array.isArray(a.figures) &&
		a.figures.every((id) => ids.has(id));
	const ids = new Map(project.figures.map((figure) => [figure.id, figure]));
	const files = [...project.sources, ...project.earlier];
	const current = new Map(project.sources.map((source) => [source.id, source]));
	const all = new Map(files.map((source) => [source.id, source]));

	for (const text of [project.organisation, project.charityNumber, project.name, project.period])
		ok(typeof text === 'string');
	ok(project.register === '' || REGISTERS.some(({ id }) => id === project.register));
	for (const source of files) {
		ok([source.id, source.name, source.sha256].every((v) => typeof v === 'string'));
		ok([source.headingRow, source.labelCol].every((n) => Number.isInteger(n) && n >= 0));
	}
	const checkFigure = (
		figure: Figure,
		among: Map<string, Figure>,
		sources: Map<string, Source>
	) => {
		ok(typeof figure.label === 'string');
		if (isPair(figure)) {
			ok(among.get(figure.partId)?.kind === 'total' && among.get(figure.wholeId)?.kind === 'total');
		} else {
			const source = sources.get(figure.sourceId);
			ok(['total', 'breakdown', 'value'].includes(figure.kind) && source !== undefined);
			ok(
				figure.cells.length > 0 &&
					figure.cells.every((c) => source!.rows[c.row]?.[c.col] !== undefined)
			);
			if (figure.kind === 'breakdown' && figure.groups) {
				ok(figure.groups.every(({ label }) => typeof label === 'string'));
				// A cell left out or used twice would leave people out, or count them twice.
				const names = (cells: CellRef[]) => cells.map(cellName).sort().join();
				ok(names(rowCells(figure).flat()) === names(figure.cells));
			}
			if (figure.kind === 'value') {
				const priced = figure.rates.flatMap((rate) => rate.cells).map(cellName);
				const own = new Set(figure.cells.map(cellName));
				ok(figure.measure === 'hours' && hoursWithoutRate(figure, source!).length === 0);
				ok(new Set(priced).size === priced.length && priced.every((name) => own.has(name)));
				ok(figure.rates.every(({ pounds, basis }) => isRate(pounds) && /\S/.test(basis)));
			}
		}
	};
	project.figures.forEach((figure) => checkFigure(figure, ids, current));
	const isCells = (cells: unknown) =>
		Array.isArray(cells) &&
		cells.every((c) => isRecord(c) && Number.isInteger(c.row) && Number.isInteger(c.col));
	for (const { part, whole, rows } of project.covers) {
		ok(
			[part, whole].every(({ sourceId, cells }) => typeof sourceId === 'string' && isCells(cells))
		);
		ok(isCells(rows));
	}
	const templates = new Set([...TEMPLATES, ...project.custom].map((t) => t.id));
	ok(project.reports.every((id) => templates.has(id)));
	for (const template of project.custom) {
		ok(typeof template.name === 'string');
		ok(
			template.questions.every((q) => typeof q.prompt === 'string' && typeof q.topic === 'string')
		);
	}
	ok(isRecord(project.answers) && Object.values(project.answers).every(isAnswer));
	ok(isRecord(project.overrides) && Object.values(project.overrides).every(isAnswer));
	ok(isRecord(project.approvals) && Array.isArray(project.published));
	for (const report of project.published) {
		ok([report.id, report.title, report.at].every((v) => typeof v === 'string'));
		ok(isRecord(report.shown) && Array.isArray(report.figures));
		const figures = new Map(report.figures.map((figure) => [figure.id, figure]));
		report.figures.forEach((figure) => checkFigure(figure, figures, all));
	}
	const isText = (text: unknown) => typeof text === 'string';
	const isId = (id: unknown) => isText(id) && UUID.test(id as string);
	const isWho = ({ role, at }: { role: string; at: string }) =>
		isText(role) && /\S/.test(role) && new Date(at).toISOString() === at;
	ok(Object.values(project.approvals).every((a) => isWho(a) && isText(a.digest)));
	const { listId, records } = project.exported;
	ok(isRecord(records) && (isId(listId) || Object.keys(records).length === 0));
	for (const { id, supersedes, confirmed, reports, said } of Object.values(records)) {
		ok(isId(id) && (supersedes === null || isId(supersedes)));
		ok(confirmed === null || isWho({ role: confirmed.by, at: confirmed.at }));
		ok(reports.every(isText) && (said === null || isText(said)));
	}
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
