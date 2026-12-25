import { describe, expect, it } from 'vitest';
import {
	answerCheck,
	newBoardItem,
	parseBoard,
	parseWithdrawn,
	readdBoardItem,
	withdrawnItem,
	type Board,
	type BoardItem
} from './board.ts';
import { boardExchange, markExported } from './board-exchange.ts';
import { carryOn, sameWork } from './board-restore.ts';

const at = (hour: number) => new Date(Date.UTC(2026, 11, 25, hour));
const programme = (id: string) =>
	newBoardItem({ id, title: id, funder: 'A Trust', url: 'https://example.org/' }, at(0));
const says = (item: BoardItem, quote: string, hour: number) =>
	answerCheck(item, 'open', { answer: quote ? 'yes' : 'unknown', quote, url: '' }, at(hour));
const board = (...items: BoardItem[]): Board => ({ board: items, withdrawn: [] });
const remove = ({ board, withdrawn }: Board, hour: number): Board => ({
	board: [],
	withdrawn: [...withdrawn, ...board.flatMap((item) => withdrawnItem(item, at(hour)) ?? [])]
});

/** Someone who keeps every file. It fails when a file repeats a record that another one replaced. */
function reader() {
	const current = new Map<string, unknown>();
	const replaced = new Set<string>();
	return {
		current,
		/** Exports the board, hands over the file, and returns the board as the browser stores it. */
		receive({ board, withdrawn }: Board, hour: number, role = 'Trustee'): Board {
			const owner = { name: 'Elm Trust', orgId: null };
			const { records } = boardExchange([...board, ...withdrawn], owner, role, at(hour));
			for (const record of records) {
				expect(replaced, 'a replaced record came back').not.toContain(record.id);
				if (current.has(record.id)) expect(record).toEqual(current.get(record.id));
				else if (record.supersedes) {
					expect([...current.keys()], 'it replaces the latest record').toContain(record.supersedes);
					current.delete(record.supersedes);
					replaced.add(record.supersedes);
				}
				current.set(record.id, record);
			}
			expect([...current.keys()].sort(), 'nothing is left behind').toEqual(
				records.map((r) => r.id).sort()
			);
			return {
				board: markExported(board, role, at(hour)),
				withdrawn: markExported(withdrawn, role, at(hour))
			};
		}
	};
}
const states = (from: { current: Map<string, any> }) =>
	[...from.current.values()].map((r) => `${r.subject} ${r.state} ${r.evidence[0]?.quote ?? ''}`);

describe('restoring an older copy', () => {
	it('replaces the record in the last file, not the one in the copy', () => {
		const them = reader();
		const copy = them.receive(board(says(programme('one'), 'Open.', 1)), 2);
		const here = them.receive(board(says(copy.board[0], 'Open in May.', 3)), 4);
		const back = carryOn(copy, here, at(5));
		expect(back.board[0].checks.open).toMatchObject({
			quote: 'Open.',
			checkedAt: at(1).toISOString(),
			confirmedBy: 'Trustee'
		});
		them.receive(back, 6);
		expect(states(them)).toEqual(['one confirmed Open.']);
	});

	it('gives a record that was withdrawn since then a new ID', () => {
		const them = reader();
		const copy = them.receive(board(says(programme('one'), 'Open.', 1)), 2);
		const here = them.receive(remove(copy, 3), 4);
		const back = carryOn(copy, here, at(5));
		expect(back.withdrawn).toEqual([]);
		them.receive(back, 6);
		expect(states(them)).toEqual(['one confirmed Open.']);
	});

	it('withdraws what was first exported after the copy, and keeps none of its words', () => {
		const them = reader();
		const copy = board(programme('one'));
		const here = them.receive(
			board(says(programme('one'), 'Open.', 1), says(programme('two'), 'Secret words.', 1)),
			2
		);
		const back = carryOn(copy, here, at(3));
		expect(JSON.stringify(back)).not.toMatch(/Secret|Open\./);
		them.receive(back, 4);
		expect(states(them)).toEqual(['one withdrawn ', 'two withdrawn ']);
	});

	it('keeps a withdrawal that the copy does not know about', () => {
		const them = reader();
		const here = them.receive(board(says(programme('one'), 'Open.', 1)), 2);
		them.receive(carryOn(board(), remove(here, 3), at(4)), 5);
		expect(states(them)).toEqual(['one withdrawn ']);
	});

	it('keeps the role that the first file named', () => {
		const them = reader();
		const copy = board(says(programme('one'), 'Open.', 1));
		const here = them.receive(copy, 2, 'Trustee');
		const back = carryOn(copy, here, at(3));
		expect(back).toEqual(here);
		them.receive(back, 4, 'Fundraiser');
	});

	it('still works when the answer here was never exported', () => {
		const them = reader();
		const copy = them.receive(board(says(programme('one'), 'Open.', 1)), 2);
		const next = them.receive(board(says(copy.board[0], 'Open in May.', 3)), 4);
		const here = board(says(next.board[0], 'Open in June.', 5));
		them.receive(carryOn(copy, here, at(6)), 7);
		expect(states(them)).toEqual(['one confirmed Open.']);
	});

	it('carries on through an old copy, a newer one and storage', () => {
		const them = reader();
		const store = (kept: Board): Board => {
			const raw = JSON.parse(JSON.stringify(kept));
			return { board: parseBoard(raw.board), withdrawn: parseWithdrawn(raw.withdrawn) };
		};
		const old = store(them.receive(board(says(programme('one'), 'Open.', 1)), 2));
		const newer = store(them.receive(board(says(old.board[0], 'Open in May.', 3)), 4));
		const afterOld = store(them.receive(carryOn(old, newer, at(5)), 6));
		const afterNewer = store(them.receive(carryOn(newer, afterOld, at(7)), 8));
		const gone = store(them.receive(remove(afterNewer, 9), 10));
		const again = readdBoardItem(programme('one'), gone.withdrawn);
		them.receive(board(says(again, 'Open again.', 11)), 12);
		expect(states(them)).toEqual(['one confirmed Open again.']);
	});
});

describe('restoring a copy that is ahead of this browser', () => {
	const them = reader();
	const first = them.receive(board(says(programme('one'), 'Open.', 1)), 2);
	const copy = them.receive(board(says(first.board[0], 'Open in May.', 3)), 4);

	it('takes it as it is in a browser without a history', () => {
		expect(carryOn(copy, board(), at(5))).toEqual(copy);
		expect(carryOn(copy, board(says(programme('one'), 'Open.', 4)), at(5))).toEqual(copy);
	});

	it('takes it as it is after the browser went back to an earlier state', () => {
		expect(carryOn(copy, first, at(5))).toEqual(copy);
	});
});

describe('sameWork', () => {
	const named = (orgName: string, orgNumber = '', item = says(programme('one'), 'Open.', 1)) => ({
		settings: { orgName, orgNumber, defaultCountry: 'ew' as const },
		...board(item)
	});

	it('goes by the charity number, then by the name', () => {
		const [first, second] = ['1000001', '1000002'];
		expect(sameWork(named('Elm Trust', first), named('Elm Centre', '1 000 001'))).toBe(true);
		expect(sameWork(named('Elm Trust', first), named('Elm Trust', second))).toBe(false);
		expect(sameWork(named('Elm Trust', first), named('elm trust '))).toBe(true);
		// A number that cannot be read says nothing about the charity.
		expect(sameWork(named('Elm Trust', first), named('Elm Trust', '01234567'))).toBe(true);
		expect(sameWork(named(''), named(''))).toBe(true);
		expect(sameWork(named('Elm Trust'), named('Oak Trust'))).toBe(false);
	});

	it('takes a copy without a name as saved before someone filled it in', () => {
		expect(sameWork(named(''), named('Elm Trust'))).toBe(true);
		expect(sameWork(named('Oak Trust'), named(''))).toBe(false);
	});

	it('knows its own records after the charity corrected its name', () => {
		const item = markExported([says(programme('one'), 'Open.', 1)], 'Trustee', at(2))[0];
		const copy = named('Elm Trust', '', item);
		expect(sameWork(copy, named('The Elm Trust', '', says(item, 'Changed.', 3)))).toBe(true);
		const removed = { ...named('The Elm Trust'), ...remove(copy, 3) };
		expect(sameWork(copy, removed)).toBe(true);
	});
});
