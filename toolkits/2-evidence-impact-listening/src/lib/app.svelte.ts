import { untrack } from 'svelte';
import { breakdownRows, isPair, totalOf, type Figure } from './figures';
import {
	emptyProject,
	loadProject,
	saveProject,
	templatesInUse,
	type Answer,
	type Project
} from './project';
import { findCovers } from './covers';
import { forgetChanged } from './exchange';
import { forgetSent, removeFile, replaceFile } from './replace';
import { buildReport, figuresShown, type Report } from './report';
import type { Source } from './table';
import { addSent, decideWithheld, rowKey } from './withholding';
import type { Question, Template } from './templates';
import { answerFor, answerKey } from './report';

export type Step = 'data' | 'figures' | 'answers' | 'check';

/** Everything the screens share. Nothing here is written to browser storage. */
class App {
	project = $state<Project>(emptyProject());
	step = $state<Step>('data');
	/** The figure whose source is open, if any. */
	tracing = $state<string | null>(null);

	#saved = saveProject(emptyProject());

	templates = $derived(templatesInUse(this.project));
	shown = $derived(figuresShown(this.project));
	/** Changes only when something that affects withholding does, not on every key press. */
	#basis = $derived(
		JSON.stringify([
			this.shown.map((figure) => figure.id),
			this.project.figures,
			this.project.minimum,
			this.project.published,
			this.project.covers,
			this.project.earlier.map((source) => source.id),
			this.project.sources.map((source) => [source.id, source.headingRow, source.labelCol])
		])
	);
	withheld = $derived.by(() => {
		void this.#basis;
		return untrack(() => decideWithheld(this.project, this.shown));
	});
	/** Which tables split up others, where the person has to say. */
	covers = $derived.by(() => {
		void this.#basis;
		return untrack(() => findCovers(this.project, this.shown));
	});
	reports = $derived(
		new Map<string, Report>(
			this.templates.map((t) => [t.id, buildReport(this.project, t, this.withheld, this.covers)])
		)
	);

	figure(id: string): Figure | undefined {
		return this.project.figures.find((figure) => figure.id === id);
	}

	source(id: string) {
		return this.project.sources.find((source) => source.id === id)!;
	}

	/** Figures and answers that would be lost with this file. */
	figuresFrom(sourceId: string): Figure[] {
		return this.project.figures.filter((f) => !isPair(f) && f.sourceId === sourceId);
	}

	planReplacement(sourceId: string, next: Source) {
		return replaceFile($state.snapshot(this.project) as Project, sourceId, next);
	}

	/** Puts a newer version of a file in place, and keeps every figure that is still in it. */
	replaceSource(sourceId: string, next: Source) {
		const plan = this.planReplacement(sourceId, next);
		const used = new Set(this.figuresFrom(sourceId).map((figure) => figure.id));
		const usesFile = (id: string) => {
			const figure = this.figure(id)!;
			return (
				used.has(id) || (isPair(figure) && (used.has(figure.partId) || used.has(figure.wholeId)))
			);
		};
		for (const report of this.reports.values()) {
			const approval = this.project.approvals[report.templateId];
			// Even if every number is the same, a person has not seen it come from this file.
			if (approval && report.notes.some((note) => usesFile(note.figureId))) approval.digest = '';
		}
		for (const { id } of plan.lost) this.removeFigure(id);
		this.#take(plan.project);
	}

	/** A download or a copied answer may be sent, so from now on its numbers count as public. */
	markPublished({ templateId, title, notes }: Report) {
		const figureIds = notes.map((note) => note.figureId);
		const project = $state.snapshot(this.project) as Project;
		this.#take(addSent(project, { templateId, title, figureIds }, this.withheld));
	}

	forgetSent(id: string) {
		this.#take(forgetSent($state.snapshot(this.project) as Project, id));
	}

	removeSource(sourceId: string) {
		for (const figure of this.figuresFrom(sourceId)) this.removeFigure(figure.id);
		this.#take(removeFile($state.snapshot(this.project) as Project, sourceId));
	}

	/** Takes files, figures and sent reports from a changed copy, and leaves the answers alone. */
	#take({ sources, earlier, figures, published }: Project) {
		Object.assign(this.project, { sources, earlier, figures, published });
	}

	removeFigure(id: string) {
		const dependents = this.project.figures.filter(
			(f) => isPair(f) && (f.partId === id || f.wholeId === id)
		);
		const gone = new Set([id, ...dependents.map((f) => f.id)]);
		this.project.figures = this.project.figures.filter((f) => !gone.has(f.id));
		for (const answer of this.#answers()) {
			answer.figures = answer.figures.filter((figureId) => !gone.has(figureId));
		}
	}

	renameFigure(id: string, label: string) {
		const figure = this.figure(id);
		if (!figure || figure.label === label) return;
		for (const answer of this.#answers()) {
			answer.text = answer.text.replaceAll(`{${figure.label}}`, `{${label}}`);
		}
		figure.label = label;
	}

	/** Says why a label cannot be used, or returns null. Answers refer to figures by label. */
	labelProblem(label: string, exceptId?: string): string | null {
		const text = label.trim();
		if (!text) return 'Give this figure a name.';
		if (/[{}]/.test(text)) return 'A name cannot contain { or }.';
		const taken = this.project.figures.some((f) => f.id !== exceptId && f.label === text);
		return taken ? 'Another figure already has this name.' : null;
	}

	#answers(): Answer[] {
		return [...Object.values(this.project.answers), ...Object.values(this.project.overrides)];
	}

	/** Changes an answer, creating the shared one if there is none yet. */
	edit(template: Template, question: Question, change: Partial<Answer>) {
		const next = { ...answerFor(this.project, template, question), ...change };
		const key = answerKey(template, question);
		if (this.project.overrides[key]) this.project.overrides[key] = next;
		else this.project.answers[question.topic] = next;
	}

	/** Other chosen reports that use the same shared answer. */
	sharedWith(template: Template, question: Question): Template[] {
		return this.templates.filter(
			(other) =>
				other.id !== template.id &&
				other.questions.some(
					(q) => q.topic === question.topic && !this.project.overrides[answerKey(other, q)]
				)
		);
	}

	hasWork(): boolean {
		return saveProject(this.project) !== this.#saved;
	}

	save(): string {
		const work = $state.snapshot(this.project) as Project;
		this.project.exported = forgetChanged(work, this.withheld);
		this.#saved = saveProject(this.project);
		return this.#saved;
	}

	open(json: string) {
		this.replace(loadProject(json));
		this.#saved = saveProject(this.project);
	}

	replace(project: Project) {
		this.project = project;
		this.tracing = null;
		this.#saved = saveProject(project);
	}

	/** Withheld numbers in one report, with the real value for the person checking it. */
	withheldIn(report: Report) {
		return report.notes.flatMap(({ figureId }) => {
			const figure = this.figure(figureId)!;
			if (figure.kind === 'breakdown') {
				return breakdownRows(figure, this.source(figure.sourceId)).flatMap((row) => {
					const reason = this.withheld.get(rowKey(figure, row.cells));
					if (!reason || row.reading.kind !== 'number') return [];
					return [{ label: `${row.label} (${figure.label})`, value: row.reading.value, reason }];
				});
			}
			const reason = this.withheld.get(figure.id);
			if (!reason) return [];
			const value =
				figure.kind === 'total' ? totalOf(figure, this.source(figure.sourceId)).value : null;
			return [{ label: figure.label, value, reason }];
		});
	}
}

export const app = new App();

export function download(name: string, content: Blob | string, type = 'application/json') {
	const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
	const link = document.createElement('a');
	link.href = URL.createObjectURL(blob);
	link.download = name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

export function fileName(...parts: string[]): string {
	const words = parts.map((part) => part.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, ''));
	return words.filter(Boolean).join('-').toLowerCase().slice(0, 80) || 'report';
}
