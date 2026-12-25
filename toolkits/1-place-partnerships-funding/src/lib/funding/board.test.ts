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
	parseBoard,
	setDeadline,
	type BoardItem
} from './board.ts';
import { boardExchange } from './board-exchange.ts';
import { deadlinesCalendar } from './deadlines-ics.ts';

const now = new Date('2026-12-25T10:00:00Z');
const later = (days: number) => new Date(now.getTime() + days * 86_400_000);
const item = (over: Partial<BoardItem> = {}): BoardItem => ({
	...newBoardItem(
		{ id: 'programme:one', title: 'Small grants', funder: 'A Trust', url: 'https://example.org/fund' },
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

describe('answers', () => {
	it('supersede the earlier record when they change', () => {
		const first = answerCheck(item(), 'open', yes, now, () => 'first');
		const second = answerCheck(first, 'open', { ...yes, answer: 'no' }, now, () => 'second');
		expect(second.checks.open).toMatchObject({ recordId: 'second', supersedes: 'first' });
		const cleared = answerCheck(second, 'open', { ...yes, answer: 'unknown' }, now);
		expect(cleared.checks.open).toMatchObject({ answer: 'unknown', supersedes: 'second' });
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
		const file = boardExchange([answerCheck(item(), 'open', yes, now)], owner, 'Fundraising manager', now);
		const bare = (state: string) => ({
			...file,
			records: file.records.map((r) => ({ ...r, state, evidence: [] }))
		});
		expect(validate(bare('withdrawn')), JSON.stringify(validate.errors)).toBe(true);
		expect(validate(bare('confirmed'))).toBe(false);
	});
});
