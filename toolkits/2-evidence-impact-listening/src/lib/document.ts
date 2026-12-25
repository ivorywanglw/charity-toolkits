import type { Approval } from './project';
import { ROUNDED, withheldNote, type Report } from './report';

/** The report as it is printed. Word and PDF are both made from this, so they always agree. */
export function printable(report: Report, approval: Approval) {
	const typed = [...new Set(report.typed)];
	return {
		heading: report.title,
		organisation: report.organisation,
		about: [
			report.organisation,
			report.project,
			report.period && `Reporting period: ${report.period}`
		].filter(Boolean),
		rounded: report.answers.some((answer) => answer.isRounded) ? ROUNDED : null,
		answers: report.answers
			.filter((answer) => answer.plain !== '')
			.map(({ prompt, paragraphs, figures, estimates = [] }) => ({
				prompt,
				paragraphs: paragraphs.map((segments) =>
					segments.map((segment) =>
						segment.kind === 'figure'
							? { text: segment.text, note: segment.note }
							: { text: segment.text }
					)
				),
				figures,
				estimates
			})),
		notes: report.notes.map(({ number, label, basis }) => ({ number, label, basis })),
		withheld: report.anyWithheld ? withheldNote(report) : null,
		typed: typed.length ? `Typed by hand, with no source in the data: ${typed.join(', ')}.` : null,
		checked: `Checked by: ${approval.role}, ${new Date(approval.at).toLocaleDateString('en-GB', { dateStyle: 'long' })}.`
	};
}

export type Printable = ReturnType<typeof printable>;
