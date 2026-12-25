import { describe, expect, it } from 'vitest';
import { cleanItem } from '#lib/charity/clean.js';
import { decodeCsv, readCsv, writeCsv } from '#lib/charity/csv.js';
import { exampleCharity } from '#lib/charity/example.js';
import { parseCharityJson, toJson } from '#lib/charity/parse.js';
import { personalDataIn } from '#lib/charity/personal-data.js';
import { LIMITS } from '#lib/charity/types.js';
import { FIRST_STEPS } from '#lib/induction/content.js';
import { buildInductionPage, MAX_ITEMS } from '#lib/induction/page.js';
import { item, TODAY } from './helpers.js';

const example = exampleCharity(TODAY);

describe('a saved copy', () => {
	it('opens again unchanged', () => {
		expect(parseCharityJson(toJson(example))).toEqual({
			ok: true,
			data: example,
			notes: []
		});
	});

	const broken = (change: (data: Record<string, any>) => void) => {
		const data = JSON.parse(toJson(example));
		change(data);
		return parseCharityJson(JSON.stringify(data));
	};

	it.each([
		['another file', broken((data) => (data.format = 'something-else'))],
		['a document without a title', broken((data) => (data.items[2].title = ' '))],
		['a repeated id', broken((data) => (data.items[1].id = data.items[0].id))],
		[
			'more documents than the limit',
			broken((data) => {
				data.items = Array.from({ length: LIMITS.items + 1 }, (_, i) => item({ id: `i${i}` }));
			})
		],
		['text that is not JSON', parseCharityJson('{')]
	])('refuses %s', (_, result) => {
		expect(result.ok).toBe(false);
	});

	it('cuts text that is longer than the forms accept', () => {
		const result = broken((data) => (data.items[0].says = 'x'.repeat(LIMITS.says + 50)));
		expect(result.ok && result.data.items[0]!.says).toHaveLength(LIMITS.says);
		expect(result.ok && result.notes).toEqual([
			'“Constitution”: “What it says” was cut to 120 characters.'
		]);
	});

	it('says when a review date cannot be read', () => {
		const result = broken((data) => {
			data.items[0].lastReviewedOn = '31/03/2026';
			data.items[0].history = [
				{ on: '2026-02-30', outcome: 'updated' },
				{ on: '2026-03-31', outcome: 'updated' }
			];
		});
		expect(result.ok && result.data.items[0]).toMatchObject({
			lastReviewedOn: null,
			history: [{ on: '2026-03-31' }]
		});
		expect(result.ok && result.notes).toEqual([
			'“Constitution”: the date of the last review cannot be read, so it was left blank.',
			'“Constitution”: recorded reviews that cannot be read were left out: 1.'
		]);
	});

	it('drops values of the wrong kind', () => {
		const result = broken((data) => {
			data.items[0].lastReviewedOn = '2026-02-30';
			data.items[0].plannedMonth = 'soon';
			data.items[0].effort = 9;
			data.items[0].topicId = 'constructor';
			data.profile.structure = 'toString';
		});
		expect(result.ok && result.data.items[0]).toMatchObject({
			lastReviewedOn: null,
			plannedMonth: null,
			effort: 1,
			topicId: null
		});
		expect(result.ok && result.data.profile.structure).toBeNull();
	});
});

describe('readCsv', () => {
	it('reads back what writeCsv wrote', () => {
		let next = 0;
		const written = [
			...example.items,
			item({ title: 'Old rules', reviewEveryMonths: null, onInductionPage: false })
		];
		const { items, notes } = readCsv(writeCsv(written), [], TODAY, () => `new-${next++}`);
		expect(notes).toEqual([]);
		const same = (list: typeof items) => list.map(({ id: _id, plannedMonth: _p, ...rest }) => rest);
		expect(same(items)).toEqual(same(written));
	});

	it('takes a list with titles and UK dates only', () => {
		const { items } = readCsv('title,LAST REVIEWED\nRisk register,3/4/2026\n', [], TODAY);
		expect(items).toMatchObject([
			{ title: 'Risk register', lastReviewedOn: '2026-04-03', reviewEveryMonths: 24 }
		]);
	});

	it('says what it left out or changed', () => {
		const csv = [
			'Title,Type,Topic,Owner role,Last reviewed',
			',policy,,,',
			'Safeguarding policy,,,,',
			'Reserves,Rulebook,Gardening,Mrs Jones,sometime'
		].join('\n');
		const { items, notes } = readCsv(csv, [item()], TODAY);
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({ kind: 'policy', topicId: null, ownerRole: '' });
		expect(notes).toHaveLength(7);
	});

	it('leaves out a future review, contact details and what is too long', () => {
		const { items, notes } = readCsv(
			`Title,Last reviewed,What it says\n${'x'.repeat(90)},01/03/2030,Ring 020 7946 0018`,
			[],
			TODAY
		);
		expect(items[0]).toMatchObject({ title: 'x'.repeat(80), lastReviewedOn: null, says: '' });
		expect(notes).toHaveLength(4);
	});

	it('reads what Excel saves as plain CSV', () => {
		const windows = Uint8Array.from([0xa3, 0x35, 0x92]).buffer;
		expect(decodeCsv(windows)).toBe('£5’');
		expect(decodeCsv(new TextEncoder().encode('£5’').buffer as ArrayBuffer)).toBe('£5’');
	});

	it('takes a document on the governing document topic for one, unless told otherwise', () => {
		const kinds = readCsv(
			'Title,Topic,Type\nConstitution,Your governing document,\nStanding orders,Your governing document,Board policy',
			[],
			TODAY
		).items.map(({ kind }) => kind);
		expect(kinds).toEqual(['governing-document', 'policy']);
	});

	it('stops at the limit and says so', () => {
		const full = Array.from({ length: LIMITS.items - 1 }, (_, i) =>
			item({ id: `i${i}`, title: `Document ${i}` })
		);
		const { items, notes } = readCsv('Title\nOne\nTwo\nThree', full, TODAY);
		expect(items.map(({ title }) => title)).toEqual(['One']);
		expect(notes[0]).toContain('the list is full');
	});

	it('needs a title column', () => {
		expect(readCsv('Name\nRisk register', [], TODAY)).toMatchObject({ items: [] });
	});

	it('stops a cell from running as a formula', () => {
		const formula = item({ title: '=HYPERLINK("x")' });
		const csv = writeCsv([formula]);
		expect(csv).toContain(`'=HYPERLINK`);
		expect(readCsv(csv, [], TODAY).items[0]!.title).toBe(formula.title);
		expect(readCsv(csv, [formula], TODAY).items).toEqual([]);
	});
});

describe('cleanItem', () => {
	const notesOn = (location: string) => cleanItem(item({ location }), TODAY).notes;
	const reviews = (...dates: string[]) => dates.map((on) => ({ on, outcome: 'updated' as const }));

	it('falls back to the latest past review, wherever it is in the list', () => {
		const history = reviews('2026-05-01', '2024-01-01');
		const cleaned = cleanItem(item({ lastReviewedOn: '2062-01-01', history }), TODAY);
		expect(cleaned.item).toMatchObject({ lastReviewedOn: '2026-05-01', history });
		expect(cleaned.notes).toEqual([
			'the last review is in the future, so we used the latest one recorded, 1 May 2026.'
		]);
	});

	it('leaves the last review blank when no past one is recorded', () => {
		const cleaned = cleanItem(item({ lastReviewedOn: '2062-01-01' }), TODAY);
		expect(cleaned.item.lastReviewedOn).toBeNull();
		expect(cleaned.notes).toEqual([
			'the last review is in the future, so its date was left blank.'
		]);
	});

	it('says when it leaves out recorded reviews', () => {
		const history = reviews('2026-06-01', '2062-01-01');
		const cleaned = cleanItem(item({ history }), TODAY);
		expect(cleaned.item.history).toEqual(reviews('2026-06-01'));
		expect(cleaned.notes).toEqual(['recorded reviews dated in the future were left out: 1.']);
	});

	it('flags contact details in where a document is kept, but not a web address', () => {
		expect(notesOn('Ask jo@example.org')).toEqual([
			'where it is kept holds an email address. Please change it.'
		]);
		expect(notesOn('https://example.org/u/jo@example.org/02079460018')).toEqual([]);
		expect(notesOn('Shared drive, Policies folder')).toEqual([]);
	});
});

describe('personalDataIn', () => {
	it.each([
		'jo@example.org',
		'020 7946 0018',
		'+44 20 7946 0018',
		'Mrs Example',
		'Dr. Example',
		'Prof Example',
		'Mr Lead',
		'CLLR Khan',
		'REV Smith',
		'MISS Jones',
		'SIR John',
		'MR EXAMPLE',
		'DR JANE EXAMPLE',
		'mr example',
		'0044 7700 900123',
		'07700.900.123'
	])('notices %s', (text) => expect(personalDataIn(text)).not.toBeNull());

	it.each([
		'Treasurer',
		'Safeguarding lead',
		'Agreed on 2026-12-01, over £1,000',
		'Chair and MD',
		'Trustees who miss three meetings are removed.',
		'Risk register 2025-04-01 - 2026-03-31',
		'DR Plan',
		'DR PLAN',
		'DR policy',
		'DR and backup policy',
		'MS Teams policy',
		'MS Office licences',
		'MX Records'
	])('accepts %s', (text) => expect(personalDataIn(text)).toBeNull());
});

describe('buildInductionPage', () => {
	it('puts what binds the trustees first and leaves out guides', () => {
		const { items } = buildInductionPage(example, TODAY);
		expect(items[0]).toMatchObject({ binding: true, item: { title: 'Constitution' } });
		expect(items.map((entry) => entry.item.kind)).not.toContain('resource');
		expect(items.filter((entry) => entry.overdue)).toHaveLength(2);
	});

	it('puts the newest decision first', () => {
		const decision = (id: string, lastReviewedOn: string) =>
			item({ id, kind: 'decision', lastReviewedOn });
		const items = [decision('old', '2025-01-01'), decision('new', '2026-01-01')];
		const page = buildInductionPage({ ...example, items }, TODAY);
		expect(page.items.map((entry) => entry.item.id)).toEqual(['new', 'old']);
	});

	it('names what does not fit', () => {
		const items = Array.from({ length: MAX_ITEMS + 2 }, (_, i) =>
			item({ id: `i${i}`, title: `Policy ${String(i).padStart(2, '0')}` })
		);
		const page = buildInductionPage({ ...example, items }, TODAY);
		expect(page.items).toHaveLength(MAX_ITEMS);
		expect(page.leftOut).toEqual(['Policy 08', 'Policy 09']);
	});

	it('lists each role once, the busiest first', () => {
		expect(buildInductionPage(example, TODAY).contacts).toEqual([
			'Treasurer',
			'Chair',
			'Secretary',
			'Safeguarding lead',
			'Volunteer coordinator'
		]);
		expect(FIRST_STEPS.length).toBeLessThanOrEqual(6);
	});
});
