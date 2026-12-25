import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../client/settings.ts';
import { answerCheck, newBoardItem, withdrawnItem } from '../funding/board.ts';
import { boardExchange, markExported } from '../funding/board-exchange.ts';
import { parseProject } from '../funding/project.ts';
import { describeWork, parseWork, readCopy, writeCopy, type Work } from './copy.ts';
import { workspace } from './workspace.svelte.ts';

const now = new Date('2026-12-25T10:00:00Z');
const yes = { answer: 'yes', quote: 'We are open.', url: '' } as const;
const programme = (id: string) =>
	newBoardItem({ id, title: id, funder: 'A Trust', url: 'https://example.org/' }, now);
const exported = (id: string) =>
	markExported([answerCheck(programme(id), 'open', yes, now)], 'Trustee', now)[0];
const peer = {
	id: 'ew/1000001',
	name: 'Marsh Lane Youth Club',
	number: '1000001',
	purpose: 'Youth football',
	income: 82000,
	sizeBand: '',
	postcode: null,
	lat: null,
	lng: null,
	area: null,
	href: 'https://example.org/1000001',
	website: null,
	whoHelps: ['Children'],
	whatDoes: [],
	accountsTo: '2026-03-31',
	warning: null,
	asOf: '2026-12-25'
};
const work: Work = {
	settings: { ...DEFAULT_SETTINGS, orgName: 'Elm Trust', defaultRadius: 10 },
	project: { ...parseProject(null), amount: 8000 },
	shortlist: [peer],
	board: [exported('one'), programme('two')],
	withdrawn: [withdrawnItem(exported('gone'), now)!],
	saved: [
		{ id: 'w', name: 'Youth', savedAt: now.toISOString(), query: 'q=youth', shortlist: [peer] }
	]
};
const change = (edit: (copy: any) => void) => {
	const copy = JSON.parse(writeCopy(work, now));
	edit(copy);
	return JSON.stringify(copy);
};

describe('a copy of the work', () => {
	it('brings all of it back, with what later exports need', () => {
		const { savedOn, work: back } = readCopy(writeCopy(work, now));
		expect(back).toEqual(work);
		expect(savedOn).toBe(now.toISOString());
		const file = (from: Work) =>
			boardExchange([...from.board, ...from.withdrawn], { name: 'Elm', orgId: null }, 'Other', now);
		expect(file(back)).toEqual(file(work));
	});

	it('can always be read again, whatever odd things the browser held', () => {
		const odd = { ...work, board: [{ ...programme('long'), title: 'x'.repeat(5000), extra: 1 }] };
		expect(() => readCopy(writeCopy(odd, now))).not.toThrow();
		const empty = parseWork({});
		expect(readCopy(writeCopy(empty, now)).work).toEqual(empty);
	});

	it.each([
		['cut short', writeCopy(work, now).slice(0, -40)],
		['without its board', change((c) => delete c.board)],
		['with a programme that lost its address', change((c) => delete c.board[0].url)],
		['with an answer that nobody can give', change((c) => (c.board[0].checks.open.answer = 'x'))],
		['with a broken shortlist', change((c) => (c.shortlist = 'none'))],
		['without its date', change((c) => delete c.savedOn)]
	])('is refused when it is %s', (_, text) => expect(() => readCopy(text)).toThrow(/damaged/));

	it.each(['null', '[]', '{}', '{"schema":"pilos.exchange/0.1","records":[]}'])(
		'is refused when it comes from somewhere else: %s',
		(text) => expect(() => readCopy(text)).toThrow('not a copy from this toolkit')
	);

	// People may have nothing left but an old copy. When one of these stops opening, convert it in
	// readCopy. Never edit the file or this list.
	const first = readFileSync('tests/fixtures/copy-format-1.json', 'utf8');
	it.each(
		Object.entries({
			defaultRadius: [1, 3, 5, 10, 15, 25],
			defaultCountry: ['ew', 'sc', 'ni'],
			defaultSort: ['match', 'distance', 'income'],
			defaultRegisteredAfter: ['', '1', '3', '5', '10', '20'],
			mapBasemap: ['modern', 'osm'],
			defaultMapRegion: ['uk', 'london', 'manchester', 'bristol', 'birmingham']
		})
	)('opens every copy of the first format: %s', (setting, choices) => {
		for (const choice of choices) {
			const copy = JSON.parse(first);
			copy.settings[setting] = choice;
			const { work: back } = readCopy(JSON.stringify(copy));
			expect(describeWork(back)).toBe(describeWork(work));
			expect(back.settings).toMatchObject({ orgName: 'Elm Trust', [setting]: choice });
		}
	});

	describe('that somebody edited', () => {
		const exchange = (from: Work, role: string) =>
			boardExchange([...from.board, ...from.withdrawn], { name: 'Elm', orgId: null }, role, now);

		it('gets new records that replace the exported ones', () => {
			const before = exchange(work, 'Trustee');
			const withdrawn = markExported(work.withdrawn, 'Trustee', now);
			const copy = JSON.parse(writeCopy({ ...work, withdrawn }, now));
			copy.board[0].checks.open.quote = 'We are closed.';
			copy.board[0].title = 'Another name';
			const { work: back, edited } = readCopy(JSON.stringify(copy));
			expect(edited).toBe(true);
			const after = exchange(back, 'Fundraiser');
			expect(after.records.map((r) => r.supersedes)).toEqual(before.records.map((r) => r.id));
			expect(after.records.map((r) => r.state)).toEqual(before.records.map((r) => r.state));
			expect(after.records[0]).toMatchObject({
				confirmed_by: 'Fundraiser',
				evidence: [{ quote: 'We are closed.', source_id: after.sources[0].id }]
			});
			expect(after.sources[0]).toMatchObject({ title: 'Another name' });
			expect(after.sources[0].id).not.toBe(before.sources[0].id);
		});

		it('cites the right page when two answers came from one page and one address changed', () => {
			const page = { ...yes, url: 'https://example.org/rules' };
			const one = answerCheck(programme('one'), 'open', page, now);
			const both = answerCheck(answerCheck(one, 'area', page, now), 'costs', page, now);
			const copy = JSON.parse(writeCopy({ ...work, board: [both] }, now));
			copy.board[0].checks.area.url = 'https://example.org/area';
			const { records, sources } = exchange(readCopy(JSON.stringify(copy)).work, 'Trustee');
			const cited = records
				.filter((r) => r.state === 'confirmed')
				.map((r) => sources.find((s) => s.id === r.evidence[0].source_id)?.url);
			expect(cited).toEqual([page.url, 'https://example.org/area', page.url]);
			expect(sources).toHaveLength(2);
		});

		it('is noticed also when no file has carried its answers yet', () => {
			const pending = {
				...work,
				board: [answerCheck(programme('two'), 'open', yes, now)],
				withdrawn: []
			};
			const copy = JSON.parse(writeCopy(pending, now));
			copy.board[0].checks.open.quote = 'We are closed.';
			const [first] = exchange(pending, 'Trustee').records;
			const [second] = exchange(readCopy(JSON.stringify(copy)).work, 'Trustee').records;
			expect(second.id).not.toBe(first.id);
			expect(second.supersedes).toBeNull();
		});

		it('is not suspected when only the spacing changed', () => {
			const { work: back, edited } = readCopy(JSON.stringify(JSON.parse(writeCopy(work, now))));
			expect(edited).toBe(false);
			expect(back).toEqual(work);
		});
	});

	it('says what it holds', () => {
		expect(describeWork(work)).toBe(
			'2 programmes on the board, 1 shortlisted charity, 1 saved workspace and 1 removed programme that an earlier file named'
		);
		expect(describeWork({ ...work, withdrawn: [] })).toBe(
			'2 programmes on the board, 1 shortlisted charity and 1 saved workspace'
		);
	});
});

describe('restoring', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	/** Storage with room for this many characters. */
	function browser(room: number) {
		const held = new Map<string, string>();
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => held.get(key) ?? null,
			setItem: (key: string, value: string) => {
				const used = [...held].reduce((n, [k, v]) => (k === key ? n : n + v.length), 0);
				if (used + value.length > room) throw new Error('QuotaExceededError');
				held.set(key, value);
			},
			removeItem: (key: string) => void held.delete(key)
		});
		return held;
	}

	it('replaces what is here', () => {
		browser(1e6);
		workspace.board = [programme('old')];
		expect(workspace.restore(work)).toBe(true);
		expect(workspace.work).toEqual(work);
	});

	it('carries on from the last file of facts, unless the copy is about another charity', () => {
		vi.useFakeTimers({ now: now.getTime() + 60_000 });
		browser(1e6);
		workspace.restore(work);
		const changed = { ...yes, quote: 'Changed.' };
		workspace.updateBoard(answerCheck(workspace.board[0], 'open', changed, new Date()));
		workspace.boardExported('Trustee');
		const last = workspace.board[0].checks.open.recordId;

		workspace.restore(work);
		const { open } = workspace.board[0].checks;
		expect(open).toMatchObject({ quote: yes.quote, supersedes: last });
		expect(workspace.settings).toEqual(work.settings);

		const other = {
			...work,
			settings: { ...work.settings, orgName: 'Oak Trust' },
			board: [exported('three')],
			withdrawn: []
		};
		workspace.restore(other);
		expect(workspace.work).toEqual(other);
	});

	it('changes nothing when the browser has no room', () => {
		const held = browser(1500);
		workspace.board = [programme('old')];
		const before = new Map(held);
		const shown = workspace.work;
		expect(workspace.restore(work)).toBe(false);
		expect(new Map(held)).toEqual(before);
		expect(workspace.work).toEqual(shown);
	});
});
