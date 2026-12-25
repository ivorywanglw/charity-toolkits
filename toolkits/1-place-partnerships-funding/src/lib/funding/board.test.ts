import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import example from 'exchange-format/example';
import schema from 'exchange-format/schema';
import { describe, expect, it } from 'vitest';
import {
	answerCheck,
	BOARD_CHECK_KEYS,
	itemStage,
	newBoardItem,
	notesProblem,
	itemFromLead,
	parseBoard,
	parseWithdrawn,
	readdBoardItem,
	setDeadline,
	withdrawnItem,
	type BoardItem,
	type WithdrawnItem
} from './board.ts';
import { boardExchange, exchangeOwner, markExported } from './board-exchange.ts';
import { typedNumber } from './identifiers.ts';
import type { Opportunity } from './opportunities.ts';
import type { LiveFundingLead } from './live.ts';
import { deadlinesCalendar } from './deadlines-ics.ts';

const now = new Date('2026-12-25T10:00:00Z');
const later = (days: number) => new Date(now.getTime() + days * 86_400_000);
const item = (over: Partial<BoardItem> = {}): BoardItem => ({
	...newBoardItem(
		{
			id: 'programme:one',
			title: 'Small grants',
			funder: 'A Trust',
			url: 'https://example.org/fund'
		},
		now
	),
	...over
});
const yes = { answer: 'yes' as const, quote: 'We accept applications all year.', url: '' };
const allYes = (start: BoardItem) =>
	BOARD_CHECK_KEYS.reduce((board, key) => answerCheck(board, key, yes, now), start);

describe('itemStage', () => {
	it('is ready only when every check is a recent yes', () => {
		expect(itemStage(item(), now)).toBe('verify');
		const done = allYes(item());
		expect(itemStage(done, now)).toBe('ready');
		expect(itemStage(done, later(31))).toBe('verify');
	});

	it('is ruled out by one no, and past after its deadline', () => {
		const no = answerCheck(allYes(item()), 'income', { ...yes, answer: 'no' }, now);
		expect(itemStage(no, now)).toBe('ruled-out');
		expect(itemStage(item({ deadline: '2026-12-24' }), now)).toBe('past');
		expect(itemStage(item({ deadline: '2026-12-25' }), now)).toBe('verify');
	});
});

describe('notesProblem', () => {
	const programme = (over = {}) =>
		({
			id: 'one',
			status: 'open',
			reviewedAt: '2026-12-20',
			reviewWithinDays: 14,
			deadlineAt: null,
			...over
		}) as Opportunity;
	it('says when the notes saved with a programme are too old, or it has left the list', () => {
		expect(notesProblem(item(), [programme()], now)).toBeNull();
		expect(notesProblem(item(), [programme()], later(30))).toEqual({
			kind: 'old',
			readOn: '2026-12-20'
		});
		expect(notesProblem(item(), [], now)).toEqual({ kind: 'gone' });
		expect(notesProblem(item({ id: 'own:1' }), [], now)).toBeNull();
	});
});

describe('answers', () => {
	it('get a new record when they change', () => {
		const first = answerCheck(item(), 'open', yes, now, () => 'first');
		const second = answerCheck(first, 'open', { ...yes, answer: 'no' }, now, () => 'second');
		expect(second.checks.open).toMatchObject({ recordId: 'second', supersedes: null });
		expect(answerCheck(second, 'open', { ...yes, answer: 'unknown' }, now).checks.open).toEqual(
			item().checks.open
		);
	});

	it('a moved deadline has to be confirmed again', () => {
		const confirmed = answerCheck(item({ deadline: '2027-01-10' }), 'deadline', yes, now);
		expect(setDeadline(confirmed, '2027-02-10', now).checks.deadline.answer).toBe('unknown');
		expect(setDeadline(confirmed, '2027-01-10', now)).toBe(confirmed);
	});
});

describe('parseBoard', () => {
	it('round-trips saved items', () => {
		const board = [answerCheck(item({ deadline: '2027-01-10' }), 'open', yes, now)];
		expect(parseBoard(JSON.parse(JSON.stringify(board)))).toEqual(board);
	});
	it('drops broken items and answers with no date', () => {
		expect(parseBoard([null, { id: 'x' }, { ...item(), url: 'javascript:alert(1)' }])).toEqual([]);
		const undated = { ...item(), checks: { open: { answer: 'yes', quote: 'Open' } } };
		expect(parseBoard([undated])[0].checks.open.answer).toBe('unknown');
	});
});

describe('deadlinesCalendar', () => {
	it('includes dated items only, escapes text and folds long lines', () => {
		const ics = deadlinesCalendar(
			[item(), item({ id: 'b', title: `Arts, crafts; ${'é'.repeat(60)}`, deadline: '2027-01-31' })],
			now
		);
		expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
		expect(ics).toContain('DTSTART;VALUE=DATE:20270131\r\nDTEND;VALUE=DATE:20270201');
		expect(ics).toContain('SUMMARY:Unconfirmed: Arts\\, crafts\\;');
		const longest = Math.max(...ics.split('\r\n').map((l) => new TextEncoder().encode(l).length));
		expect(longest).toBeLessThanOrEqual(75);
	});
});

describe('boardExchange', () => {
	const ajv = new Ajv2020({ strict: false });
	addFormats.default(ajv);
	const validate = ajv.compile(schema);
	const owner = { name: 'Elm Street Centre', orgId: 'GB-CHC-1234567' };

	it('writes a valid file holding only confirmed answers with a quote', () => {
		let one = answerCheck(item({ deadline: '2027-01-31' }), 'open', yes, now);
		one = answerCheck(one, 'income', { ...yes, answer: 'no', quote: ' ' }, now);
		one = answerCheck(one, 'deadline', { ...yes, quote: 'Closes 31 January 2027.' }, now);
		const file = boardExchange([one, item({ id: 'untouched' })], owner, 'Fundraising manager', now);
		expect(validate(file), JSON.stringify(validate.errors)).toBe(true);
		expect(file.records.map((r) => [r.attribute, r.value])).toEqual([
			['funding.open_to_applications', true],
			['funding.deadline', '2027-01-31']
		]);
		expect(file.sources).toHaveLength(1);
	});

	it('accepts the shared example', () => {
		expect(validate(example), JSON.stringify(validate.errors)).toBe(true);
		const proposed = structuredClone(example);
		proposed.records.at(-1)!.state = 'proposed';
		proposed.records.at(-1)!.evidence = example.records[0].evidence;
		expect(validate(proposed), 'a live statement needs a value').toBe(false);
	});

	it('only a withdrawn record may leave out its evidence', () => {
		const file = boardExchange(
			[answerCheck(item(), 'open', yes, now)],
			owner,
			'Fundraising manager',
			now
		);
		const bare = (state: string) => ({
			...file,
			records: file.records.map((r) => ({ ...r, state, evidence: [] }))
		});
		expect(validate(bare('withdrawn')), JSON.stringify(validate.errors)).toBe(true);
		expect(validate(bare('confirmed'))).toBe(false);
	});
});

describe('correcting facts that were already exported', () => {
	const owner = { name: 'Elm Street Centre', orgId: null };
	const ids = ['first', 'second', 'third'];
	const answer = (
		from: BoardItem,
		n: number,
		change: { answer?: 'yes' | 'no' | 'unknown'; quote?: string }
	) => answerCheck(from, 'open', { ...yes, ...change }, now, () => ids[n]);
	const records = (items: WithdrawnItem[]) =>
		boardExchange(items, owner, 'Fundraiser', now).records;
	const exported = () => markExported([answer(item(), 0, {})], 'Fundraiser', now)[0];

	it('writes the same records and sources again, whatever role saves the next file', () => {
		const first = answerCheck(
			answerCheck(item(), 'open', yes, now),
			'area',
			{ ...yes, url: 'https://example.org/area' },
			now
		);
		const other = answerCheck(item({ id: 'programme:two', title: 'Same page' }), 'open', yes, now);
		const save = (items: WithdrawnItem[], role: string) =>
			boardExchange(items, owner, role, later(1));
		const before = save([first, other], 'Fundraiser');
		expect(new Set(before.sources.map((s) => s.id)).size).toBe(3);
		const kept = parseBoard(
			JSON.parse(JSON.stringify(markExported([first, other], 'Fundraiser', now)))
		);
		const after = save(kept, 'Trustee');
		expect(after.records).toEqual(before.records);
		expect(after.sources).toEqual(before.sources);

		const gone = withdrawnItem(kept[0], now)!;
		const withdrawal = save([gone, kept[1]], 'Trustee').records.slice(1);
		const again = save(
			[...markExported([gone], 'Trustee', now), kept[1]],
			'Volunteer'
		).records.slice(1);
		expect(withdrawal[0]).toMatchObject({ state: 'withdrawn', confirmed_by: 'Trustee' });
		expect(again).toEqual(withdrawal);
	});

	it('keeps none of the words of a removed programme', () => {
		const full = { ...exported(), amount: '£5,000', hints: { open: 'Open all year' } };
		const gone = withdrawnItem(full, now, () => 'second')!;
		const stored = JSON.stringify(markExported([gone], 'Fundraiser', now));
		for (const word of ['Small grants', 'A Trust', 'example.org', '5,000', 'all year'])
			expect(stored).not.toContain(word);
		expect(parseWithdrawn(JSON.parse(stored))).toEqual(markExported([gone], 'Fundraiser', now));
		expect(JSON.stringify(parseWithdrawn([{ ...full, checks: gone.checks }]))).not.toContain(
			'Small grants'
		);
	});

	it('never puts the address of a page found on the web into the ID', () => {
		const lead = {
			url: 'https://example.org/grant',
			title: 'Grant',
			host: 'example.org'
		} as LiveFundingLead;
		expect(itemFromLead(lead, now).id).not.toContain('example.org');
	});

	it('an answer nobody has exported is never named as replaced', () => {
		const second = answer(exported(), 1, { answer: 'no', quote: '' });
		const third = answer(second, 2, { answer: 'no', quote: 'We are closed.' });
		expect(records([third])).toMatchObject([
			{ id: 'third', state: 'confirmed', value: false, supersedes: 'first' }
		]);
	});

	it('an answer without a quote withdraws the exported one', () => {
		const second = answer(exported(), 1, { answer: 'no', quote: '' });
		const [record] = records([second]);
		expect(record).toMatchObject({
			id: 'second',
			state: 'withdrawn',
			value: null,
			evidence: [],
			supersedes: 'first'
		});
		const third = answer(markExported([second], 'Fundraiser', now)[0], 2, {});
		expect(records([third])).toMatchObject([
			{ id: 'third', state: 'confirmed', supersedes: 'second' }
		]);
	});

	it('clearing an exported answer withdraws it, once', () => {
		const cleared = answer(exported(), 1, { answer: 'unknown' });
		expect(records([cleared])).toMatchObject([
			{ id: 'second', state: 'withdrawn', supersedes: 'first' }
		]);
		expect(answer(cleared, 2, { answer: 'unknown' })).toEqual(cleared);
		expect(parseBoard(JSON.parse(JSON.stringify([cleared])))).toEqual([cleared]);
	});

	it('removing a programme withdraws its exported answers, even if it comes back', () => {
		expect(withdrawnItem(answer(item(), 0, {}), now)).toBeNull();
		const gone = withdrawnItem(exported(), now, () => 'second')!;
		expect(records([gone])).toMatchObject([
			{ id: 'second', state: 'withdrawn', supersedes: 'first' }
		]);
		const back = readdBoardItem(item(), markExported([gone], 'Fundraiser', now));
		expect(records([answer(back, 2, {})])).toMatchObject([{ id: 'third', supersedes: 'second' }]);
	});

	it('writes a valid file for every kind of correction', () => {
		const ajv = new Ajv2020({ strict: false });
		addFormats.default(ajv);
		const dated = markExported(
			[
				answerCheck(
					answerCheck(item({ deadline: '2027-01-31' }), 'deadline', yes, now),
					'open',
					yes,
					now
				)
			],
			'Fundraiser',
			now
		)[0];
		const file = boardExchange([withdrawnItem(dated, now)!], owner, 'Fundraiser', now);
		expect(file.records).toHaveLength(2);
		expect(ajv.validate(schema, file), JSON.stringify(ajv.errors)).toBe(true);
	});
});

describe('typedNumber', () => {
	it('accepts the long form that funders use', () => {
		expect(
			['GB-CHC-1164277', ' 1164277 ', 'gb-sc-SC012345', 'GB-NIC-100123'].map(typedNumber)
		).toEqual(['1164277', '1164277', 'SC012345', 'NIC100123']);
	});
	it('keeps every character, because a cut number could be read as another', () => {
		expect(typedNumber('GB–CHC–1,164,277')).toBe('GB–CHC–1,164,277');
	});
});

describe('exchangeOwner', () => {
	const settings = { orgName: 'Elm Trust', orgNumber: '555555', defaultCountry: 'ew' as const };
	const focus = { name: 'Marsh Lane', id: 'ew/1000001' };
	it('takes the name and the register number from the same place', () => {
		expect(exchangeOwner(settings, focus)).toEqual({ name: 'Elm Trust', orgId: 'GB-CHC-555555' });
		expect(exchangeOwner({ ...settings, orgNumber: '' }, focus)).toEqual({
			name: 'Elm Trust',
			orgId: null
		});
		expect(exchangeOwner({ ...settings, orgName: '', orgNumber: '' }, focus)).toEqual({
			name: 'Marsh Lane',
			orgId: 'GB-CHC-1000001'
		});
		expect(exchangeOwner({ ...settings, orgName: '' }, focus)).toEqual({ name: '', orgId: null });
		expect(exchangeOwner({ ...settings, orgName: '' }, { ...focus, id: 'ew/555555' }).orgId).toBe(
			'GB-CHC-555555'
		);
	});
	it('writes a register number only in the shared form', () => {
		const orgId = (orgNumber: string) => exchangeOwner({ ...settings, orgNumber }, null).orgId;
		expect(['12', '0', 'nonsense', '1 069 833', 'SC 038144', '219432-49'].map(orgId)).toEqual([
			null,
			null,
			null,
			'GB-CHC-1069833',
			'GB-SC-SC038144',
			'GB-CHC-219432-49'
		]);
		expect(
			exchangeOwner({ ...settings, orgNumber: 'SC012345', defaultCountry: 'sc' }, null).orgId
		).toBe('GB-SC-SC012345');
	});
	it('reads a number that names its own register, whichever register is chosen', () => {
		for (const defaultCountry of ['ew', 'sc', 'ni'] as const) {
			const orgId = (orgNumber: string) =>
				exchangeOwner({ ...settings, orgNumber, defaultCountry }, null).orgId;
			expect([orgId('NIC100166'), orgId('SC012345')], defaultCountry).toEqual([
				'GB-NIC-100166',
				'GB-SC-SC012345'
			]);
		}
		const search = { id: 'ni/100166', name: 'Ash Trust' };
		expect(exchangeOwner({ ...settings, orgName: '', orgNumber: 'NIC100166' }, search)).toEqual({
			name: 'Ash Trust',
			orgId: 'GB-NIC-100166'
		});
	});
	it('never turns a company number into another charity', () => {
		for (const orgNumber of ['01234567', '01069833', 'GB-CHC-01234567'])
			expect(exchangeOwner({ ...settings, orgNumber }, null).orgId).toBeNull();
		// The search finds charity 1234567 for this number, and that is not this charity either.
		const found = { id: 'ew/1234567', name: 'Someone Else' };
		expect(exchangeOwner({ ...settings, orgName: '', orgNumber: '01234567' }, found)).toEqual({
			name: '',
			orgId: null
		});
	});
	it('drops the number when someone types another name', () => {
		expect(exchangeOwner(settings, focus, 'Oak Trust')).toEqual({ name: 'Oak Trust', orgId: null });
		expect(exchangeOwner(settings, focus, ' Elm Trust ').orgId).toBe('GB-CHC-555555');
	});
});
