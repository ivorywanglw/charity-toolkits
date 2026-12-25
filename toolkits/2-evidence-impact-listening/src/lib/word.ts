import {
	AlignmentType,
	Bookmark,
	Document,
	HeadingLevel,
	InternalHyperlink,
	Packer,
	Paragraph,
	Table,
	TableCell,
	TableLayoutType,
	TableRow,
	TextRun,
	WidthType
} from 'docx';
import type { Printable } from './document';

const cite = (note: number) =>
	new InternalHyperlink({
		anchor: `note-${note}`,
		children: [new TextRun({ text: `[${note}]`, superScript: true, color: '1F4E79' })]
	});

/** The space between the margins of an A4 page, in twentieths of a point. */
const COLUMNS = [6770, 2256];

const row = (cells: [string, string], header = false) =>
	new TableRow({
		tableHeader: header,
		children: cells.map(
			(text, i) =>
				new TableCell({
					width: { size: COLUMNS[i]!, type: WidthType.DXA },
					margins: { top: 60, bottom: 60, left: 80, right: 80 },
					children: [
						new Paragraph({
							spacing: { after: 0 },
							alignment: i === 0 ? AlignmentType.LEFT : AlignmentType.RIGHT,
							children: [new TextRun({ text, bold: header })]
						})
					]
				})
		)
	});

export function makeWord(report: Printable): Promise<Blob> {
	const children: (Paragraph | Table)[] = [
		new Paragraph({ text: report.heading, heading: HeadingLevel.TITLE }),
		...report.about.map((line) => new Paragraph({ text: line, spacing: { after: 40 } })),
		...(report.rounded ? [new Paragraph(report.rounded)] : [])
	];
	for (const answer of report.answers) {
		children.push(new Paragraph({ text: answer.prompt, heading: HeadingLevel.HEADING_1 }));
		for (const parts of answer.paragraphs) {
			children.push(
				new Paragraph({
					children: parts.flatMap((part) => [
						new TextRun(part.text),
						...('note' in part && part.note ? [cite(part.note)] : [])
					])
				})
			);
		}
		for (const figure of answer.figures) {
			const label = new TextRun({
				text: figure.rows ? figure.label : `${figure.label}: `,
				bold: !!figure.rows
			});
			const value = figure.rows ? [] : [new TextRun({ text: figure.value ?? '', bold: true })];
			children.push(
				new Paragraph({ keepNext: !!figure.rows, children: [label, ...value, cite(figure.note)] })
			);
			if (figure.rows) {
				children.push(
					new Table({
						// Google Docs ignores widths given as percentages.
						layout: TableLayoutType.FIXED,
						columnWidths: COLUMNS,
						width: { size: COLUMNS[0]! + COLUMNS[1]!, type: WidthType.DXA },
						rows: [
							row(['Group', 'Number'], true),
							...figure.rows.map((r) => row([r.label, r.value]))
						]
					}),
					new Paragraph('')
				);
			}
		}
		children.push(...answer.estimates.map((text) => new Paragraph(text)));
	}
	if (report.withheld) children.push(new Paragraph(report.withheld));
	if (report.notes.length > 0) {
		children.push(
			new Paragraph({ text: 'Where the figures come from', heading: HeadingLevel.HEADING_1 }),
			...report.notes.map(
				(note) =>
					new Paragraph({
						children: [
							new Bookmark({
								id: `note-${note.number}`,
								children: [new TextRun(`[${note.number}] `)]
							}),
							new TextRun({ text: `${note.label}. `, bold: true }),
							new TextRun(`${note.basis}.`)
						]
					})
			)
		);
	}
	if (report.typed) children.push(new Paragraph(report.typed));
	children.push(new Paragraph(report.checked));

	return Packer.toBlob(
		new Document({
			title: report.heading,
			creator: report.organisation,
			styles: {
				default: {
					document: {
						run: { font: 'Calibri', size: 22, language: { value: 'en-GB' } },
						paragraph: { spacing: { after: 140, line: 276 } }
					},
					title: { run: { size: 40, bold: true }, paragraph: { spacing: { after: 160 } } },
					heading1: {
						run: { size: 26, bold: true },
						paragraph: { spacing: { before: 320, after: 120 } }
					}
				}
			},
			sections: [{ children }]
		})
	);
}
