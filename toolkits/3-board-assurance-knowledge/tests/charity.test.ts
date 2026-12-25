import { describe, expect, it } from 'vitest';
import { readCsv, writeCsv } from '#lib/charity/csv.js';
import { exampleCharity } from '#lib/charity/example.js';
import { parseCharityJson, toJson } from '#lib/charity/parse.js';
import { personalDataIn } from '#lib/charity/personal-data.js';
import { FIRST_STEPS } from '#lib/induction/content.js';
import { buildInductionPage, MAX_ITEMS } from '#lib/induction/page.js';
import { item, TODAY } from './helpers.js';

const example = exampleCharity(TODAY);

describe('a saved copy', () => {
	it('opens again unchanged', () => {
		expect(parseCharityJson(toJson(example))).toEqual({ ok: true, data: example });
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
		['text that is not JSON', parseCharityJson('{')]
	])('refuses %s', (_, result) => {
		expect(result.ok).toBe(false);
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
		const { items, notes } = readCsv(writeCsv(example.items), [], () => `new-${next++}`);
		expect(notes).toEqual([]);
		const same = (list: typeof items) => list.map(({ id: _id, plannedMonth: _p, ...rest }) => rest);
		expect(same(items)).toEqual(same(example.items));
	});

	it('takes a list with titles and UK dates only', () => {
		const { items } = readCsv('title,LAST REVIEWED\nRisk register,3/4/2026\n', []);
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
		const { items, notes } = readCsv(csv, [item()]);
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({ kind: 'policy', topicId: null, ownerRole: '' });
		expect(notes).toHaveLength(7);
	});

	it('needs a title column', () => {
		expect(readCsv('Name\nRisk register', [])).toMatchObject({ items: [] });
	});

	it('stops a cell from running as a formula', () => {
		expect(writeCsv([item({ title: '=HYPERLINK("x")' })])).toContain(`'=HYPERLINK`);
	});
});

describe('personalDataIn', () => {
	it.each(['jo@example.org', '020 7946 0018', '+44 20 7946 0018', 'Mrs Example', 'Dr. Example'])(
		'notices %s',
		(text) => expect(personalDataIn(text)).not.toBeNull()
	);

	it.each(['Treasurer', 'Safeguarding lead', 'Agreed on 2026-12-01, over £1,000', 'Chair and MD'])(
		'accepts %s',
		(text) => expect(personalDataIn(text)).toBeNull()
	);
});

describe('buildInductionPage', () => {
	it('puts what binds the trustees first and leaves out guides', () => {
		const { items } = buildInductionPage(example, TODAY);
		expect(items[0]).toMatchObject({ binding: true, item: { title: 'Constitution' } });
		expect(items.map((entry) => entry.item.kind)).not.toContain('resource');
		expect(items.filter((entry) => entry.overdue)).toHaveLength(2);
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
