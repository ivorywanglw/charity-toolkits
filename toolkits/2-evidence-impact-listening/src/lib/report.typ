// The report arrives as data in /report.json, so nothing a person typed is read as Typst code.
#let report = json("/report.json")

#set document(title: report.heading, author: report.organisation)
#set page(
	paper: "a4",
	margin: (x: 2.3cm, top: 2.2cm, bottom: 2.2cm),
	footer: context [
		#set text(size: 9pt, fill: luma(80))
		#report.organisation #h(1fr) Page #counter(page).display() of #counter(page).final().first()
	],
)
#set text(font: "Source Sans 3", size: 11pt, lang: "en", region: "GB")
#set par(leading: 0.68em, spacing: 1em)
#show heading.where(level: 1): set text(size: 20pt)
#show heading.where(level: 2): set text(size: 13pt)
#show heading.where(level: 2): set block(above: 1.9em, below: 0.8em, sticky: true)

#let cite-note(n) = super(link(label("note-" + str(n)), "[" + str(n) + "]"))

#title[#report.heading]
#for line in report.about [#line \ ]

#for answer in report.answers {
	heading(level: 2, answer.prompt)
	if answer.paragraphs.len() == 0 and answer.figures.len() == 0 {
		text(fill: luma(80))[No answer given.]
	}
	for paragraph in answer.paragraphs {
		par(for part in paragraph {
			part.text
			if "note" in part { cite-note(part.note) }
		})
	}
	for figure in answer.figures {
		if "rows" in figure {
			block(above: 1.2em, breakable: figure.rows.len() > 20, {
				par[*#figure.label* #cite-note(figure.note)]
				table(
					columns: (1fr, auto),
					align: (left, right),
					stroke: (x, y) => (bottom: 0.5pt + luma(180)),
					inset: (x: 4pt, y: 6pt),
					table.header([*Group*], [*Number*]),
					..figure.rows.map(row => (row.label, row.value)).flatten(),
				)
			})
		} else {
			par[#figure.label: *#figure.value* #cite-note(figure.note)]
		}
	}
}

#if report.withheld != none {
	block(above: 2em, inset: 10pt, stroke: 0.5pt + luma(150), width: 100%, report.withheld)
}

#if report.notes.len() > 0 {
	heading(level: 2)[Where the figures come from]
	for note in report.notes [
		#block(below: 0.9em, breakable: false)[
			[#note.number] *#note.label*. #note.basis.
			#label("note-" + str(note.number))
		]
	]
}
#if report.typed != none { par(report.typed) }
#par(report.checked)
