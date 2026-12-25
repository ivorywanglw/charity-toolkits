import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import schema from 'exchange-format/schema' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import { EMPTY_LOG, parseExportLog, type ExportLog } from '#lib/charity/exchange-log.js';
import {
	buildExchange,
	canExport,
	factsIn,
	followOn,
	noteChanges,
	noteRepairs,
	type ExchangeRecord
} from '#lib/charity/exchange.js';
import { exampleCharity } from '#lib/charity/example.js';
import {
	FILE_FORMAT,
	parseCharityJson,
	toCopy,
	toJson,
	type SavedCharity
} from '#lib/charity/parse.js';
import type { CharityData, Item } from '#lib/charity/types.js';
import { item, TODAY } from './helpers.js';

const ajv = new Ajv2020({ allErrors: true });
addFormats.default(ajv);
const matchesSchema = ajv.compile(schema);

const example = exampleCharity(TODAY);
const charity = (items: Item[]): CharityData => ({ ...example, items });

function run(
	data: CharityData,
	/** The export before this one. The data was edited in between. */
	last: { data: CharityData; log: ExportLog } = { data, log: EMPTY_LOG },
	confirmedBy: string | null = 'Secretary',
	now = new Date(last.log.exportedAt ?? '2026-12-25T09:00:00Z').getTime() + 3_600_000
) {
	let log = noteChanges(last.log, factsIn(last.data), factsIn(data));
	// As the browser stores it between two exports.
	log = parseExportLog(JSON.parse(JSON.stringify(log)));
	const result = buildExchange(data, log, {
		now: new Date(now),
		version: '0.1.0',
		confirmedBy
	});
	expect(matchesSchema(result.file), JSON.stringify(matchesSchema.errors, null, 1)).toBe(true);
	return { ...result, data };
}

const byAttribute = (records: ExchangeRecord[], attribute: string) =>
	records.filter((record) => record.kind === 'statement' && record.attribute === attribute);

const ofKind = ({ file }: ReturnType<typeof run>, kind: ExchangeRecord['kind']) =>
	file.records.filter((record) => record.kind === kind);

describe('buildExchange', () => {
	it('matches the shared schema, as a draft and when confirmed', () => {
		expect(run(example).file.records.every((record) => record.state === 'confirmed')).toBe(true);
		const draft = run(example, undefined, null).file.records;
		expect(draft.every((record) => record.state === 'proposed' && !record.confirmed_by)).toBe(true);
	});

	it('says who set each rule and when it needs a review', () => {
		const { records } = run(charity([item()])).file;
		expect(byAttribute(records, 'governance.rule_basis')).toMatchObject([
			{ value: 'board_policy' }
		]);
		expect(byAttribute(records, 'governance.review_due')).toMatchObject([
			{ value: '2027-06-01', as_of: '2026-06-01' }
		]);
	});

	it('keeps every record private to the charity, and names no person', () => {
		const { file } = run(example);
		expect(file.records.every((record) => record.visibility === 'owner')).toBe(true);
		const posts = file.records.flatMap((r) => (r.kind === 'commitment' ? [r.debtor?.post] : []));
		expect(posts).toEqual(['Safeguarding lead']);
	});

	it('repeats an unchanged record and points a changed one back', () => {
		const first = run(charity([item()]));
		const second = run(charity([item()]), first);
		expect(second.file.records).toEqual(first.file.records);

		const third = run(charity([item({ reviewEveryMonths: 24 })]), second);
		const [before] = byAttribute(first.file.records, 'governance.review_due');
		const [after] = byAttribute(third.file.records, 'governance.review_due');
		expect(after).toMatchObject({ value: '2028-06-01', supersedes: before!.id });
		expect(after!.id).not.toBe(before!.id);
	});

	it('turns a finished review into a completion of the planned one', () => {
		const planned = run(charity([item({ plannedMonth: '2027-02' })]));
		const commitment = planned.file.records.find((record) => record.kind === 'commitment')!;
		expect(commitment).toMatchObject({ due_date: '2027-02-28' });

		const reviewed = item({
			lastReviewedOn: '2027-02-10',
			history: [{ on: '2027-02-10', outcome: 'updated' }]
		});
		const done = run(charity([reviewed]), planned);
		const completion = {
			event: 'claims_completion',
			commitment_id: commitment.id,
			event_date: '2027-02-10'
		};
		expect(done.file.records).toContainEqual(expect.objectContaining(completion));
		expect(ofKind(done, 'commitment')).toEqual([]);

		// A second review does not change the date of the first, and next year's plan is a new one.
		const twice = {
			...reviewed,
			plannedMonth: '2029-02',
			history: [...reviewed.history, { on: '2028-02-15', outcome: 'no-change' as const }]
		};
		const later = run(charity([twice]), planned);
		expect(ofKind(later, 'chain_event')).toMatchObject([completion]);
		expect(ofKind(later, 'commitment')).toMatchObject([{ state: 'confirmed', supersedes: null }]);

		// The review took place, whatever happens to the document afterwards.
		const removed = run(charity([]), done);
		expect(ofKind(removed, 'chain_event')).toEqual(ofKind(done, 'chain_event'));
		expect(ofKind(removed, 'commitment')).toEqual([]);
	});

	it('withdraws a plan that was dropped, even when the document has been reviewed before', () => {
		const history = [{ on: '2026-06-01', outcome: 'updated' as const }];
		const planned = run(charity([item({ plannedMonth: '2027-02', history })]));
		const dropped = run(charity([item({ history })]), planned);
		expect(ofKind(dropped, 'commitment')).toMatchObject([
			{ state: 'withdrawn', supersedes: ofKind(planned, 'commitment')[0]!.id }
		]);
		expect(ofKind(dropped, 'chain_event')).toEqual([]);
	});

	it('withdraws a document that was removed, and keeps none of its words', () => {
		const words = { title: 'Grievance policy', says: 'Heard by three', ownerRole: 'Vice chair' };
		const before = run(charity([item({ ...words, plannedMonth: '2027-02' })]));
		expect(JSON.stringify(before.log)).not.toMatch(/Grievance|Heard|Vice/);

		const removed = run(charity([]), before);
		expect(removed.file.records).toHaveLength(3);
		expect(removed.file.records.every((record) => record.state === 'withdrawn')).toBe(true);
		expect(removed.file.records.map((record) => record.supersedes)).toEqual(
			before.file.records.map((record) => record.id)
		);
		expect(JSON.stringify(removed)).not.toMatch(/Grievance|Heard|Vice/);
		const nothing = { evidence: [], confirmed_by: null, confirmed_at: null };
		const noValue = { ...nothing, value: null, as_of: null };
		expect(removed.file.records).toMatchObject([
			{ ...noValue, attribute: 'governance.rule_basis' },
			{ ...noValue, attribute: 'governance.review_due' },
			{ ...nothing, debtor: null, creditor: null, consequent: null, due_text: null, due_date: null }
		]);
		expect(run(charity([]), removed).file.records).toEqual(removed.file.records);
		expect(canExport({ ...charity([]), exportLog: before.log })).toBe(true);
	});

	it('replaces the withdrawn records when a document returns', () => {
		const before = run(charity([item({ plannedMonth: '2027-02' })]));
		const removed = run(charity([]), before);
		const returned = run(charity([item({ plannedMonth: '2027-02' })]), removed).file.records;
		expect(returned.every((record) => record.state === 'confirmed')).toBe(true);
		expect(returned.map((record) => record.supersedes)).toEqual(
			removed.file.records.map((record) => record.id)
		);
	});

	it('keeps a confirmation when a later export names nobody, and adds one to a draft', () => {
		const confirmed = run(charity([item()]));
		expect(run(charity([item()]), confirmed, null).file.records).toEqual(confirmed.file.records);
		const draft = run(charity([item()]), undefined, null);
		const checked = run(charity([item()]), draft).file.records;
		expect(checked.every((record) => record.state === 'confirmed')).toBe(true);
		expect(checked.map((record) => record.supersedes)).toEqual(
			draft.file.records.map((record) => record.id)
		);
	});

	it('quotes what the charity typed, and names the board as the one owed a review', () => {
		const [basis, due, plan] = run(charity([item({ plannedMonth: '2027-02' })])).file.records;
		const quotes = (record: ExchangeRecord) => record.evidence.map(({ quote }) => quote);
		expect(basis).toMatchObject({ as_of: '2026-06-01' });
		expect(quotes(basis!)).toEqual([item().title, ...(item().says ? [item().says] : [])]);
		expect(quotes(due!)).toEqual([item().title, '2026-06-01', '12']);
		expect(quotes(plan!)).toEqual([item().title, '2027-02']);
		expect(plan).toMatchObject({ creditor: { post: 'Board of trustees' } });
	});

	it('remembers nothing that depends on the words, so that nobody can guess them back', () => {
		const logOf = (over: Partial<Item>) => {
			let next = 0;
			const newId = () => `00000000-0000-4000-8000-${String(next++).padStart(12, '0')}`;
			const data = charity([item({ plannedMonth: '2027-02', ...over })]);
			const options = { now: new Date('2026-12-25T10:00:00Z'), version: '0.1.0', newId };
			return buildExchange(data, EMPTY_LOG, { ...options, confirmedBy: 'Secretary' }).log;
		};
		const other = { title: 'Redundancy of the manager', says: 'One post', ownerRole: 'Chair' };
		expect(logOf({ ...other, lastReviewedOn: '2026-11-03' })).toEqual(logOf({}));
	});

	it('treats a log from before this rule as changed, and drops its hash', () => {
		const first = run(charity([item()]));
		const old = first.log.entries.map(({ changed: _, ...entry }) => ({ ...entry, hash: '1f' }));
		const log = parseExportLog({ ...first.log, entries: old });
		expect(JSON.stringify(log)).not.toContain('hash');
		const next = run(charity([item()]), { data: first.data, log }).file.records;
		expect(next.map((record) => record.supersedes)).toEqual(
			first.file.records.map((record) => record.id)
		);
	});

	describe('after a restore', () => {
		const kept = item({ id: 'kept' });
		const edited = item({ id: 'edited' });
		const gone = item({ id: 'gone' });
		const first = run(charity([kept, edited, gone]));

		/** Saves a copy and reads it back as the page does. */
		const restore = (saved: SavedCharity, edit = (text: string) => text) => {
			const text = edit(toCopy(saved));
			const result = parseCharityJson(text);
			if (!result.ok) throw new Error(result.error);
			return { ...result.data, exportLog: noteRepairs(text, result.data) };
		};
		const statesAfter = (saved: SavedCharity) => {
			const data = restore(saved);
			const { records } = run(data, { data, log: data.exportLog }).file;
			return records.map((record) => [
				record.kind === 'statement' && record.subject,
				record.supersedes ? record.state : 'same as before'
			]);
		};

		it('replaces what was edited, and withdraws what was removed, before the copy was saved', () => {
			const data = charity([kept, { ...edited, title: 'New title', reviewEveryMonths: 6 }]);
			const exportLog = noteChanges(first.log, factsIn(first.data), factsIn(data));
			expect(statesAfter({ ...data, exportLog })).toEqual([
				['document:kept', 'same as before'],
				['document:kept', 'same as before'],
				['document:edited', 'confirmed'],
				['document:edited', 'confirmed'],
				['document:gone', 'withdrawn'],
				['document:gone', 'withdrawn']
			]);
		});

		const saved: SavedCharity = { ...first.data, exportLog: first.log };
		const changedAfter = (edit: (text: string) => string) => [
			...new Set(restore(saved, edit).exportLog.entries.map((entry) => entry.changed))
		];

		it('replaces only what had to be repaired in a copy that nobody edited', () => {
			const repaired = { ...saved, items: [kept, { ...edited, says: '' }, gone] };
			const { entries } = noteRepairs(toCopy(saved), repaired);
			expect(entries.filter((entry) => entry.changed).map((entry) => entry.key)).toEqual([
				'edited/rule_basis'
			]);
		});

		it('replaces nothing when only the layout of the file has changed', () => {
			expect(changedAfter((text) => text)).toEqual([false]);
			expect(changedAfter((text) => JSON.stringify(JSON.parse(text)))).toEqual([false]);
			expect(changedAfter((text) => text.replaceAll('\n', '\r\n'))).toEqual([false]);
		});

		it.each([
			['a changed title', 'Safeguarding policy', 'Protection policy'],
			['a number removed', /"number": .*/, ''],
			['a role removed', /"ownerRole": .*/, ''],
			['a month that cannot be read', '"plannedMonth": null', '"plannedMonth": "May"'],
			['no checksum, as in older copies', /,\s*"checksum": .*/, '']
		])('replaces everything after an edit by hand: %s', (_, from, to) => {
			const edit = (text: string) => {
				expect(text).toMatch(from);
				return text.replace(from, to);
			};
			expect(changedAfter(edit)).toEqual([true]);
		});
	});

	describe('after a restore of a copy from before the last export', () => {
		const old = item({ plannedMonth: '2027-02' });
		const early = run(charity([old]));
		const saved = ({ data, log }: ReturnType<typeof run>): SavedCharity => ({
			...data,
			exportLog: log
		});
		const copy = saved(early);

		/** Edits and exports in this browser, restores the copy, and exports again. */
		const thirdFile = (items: Item[], from = copy) => {
			const second = run(charity(items), early);
			const log = followOn(from, saved(second));
			const third = run(from, { data: from, log });
			return { second: second.file.records, third: third.file.records, log: third.log };
		};
		const idsOf = (records: ExchangeRecord[]) => records.map(({ id }) => id);

		it('replaces the record in the second file, not the one in the first', () => {
			const { second, third } = thirdFile([{ ...old, title: 'New title' }]);
			expect(third.map((record) => record.supersedes)).toEqual(idsOf(second));
			expect(third.every((record) => !idsOf(early.file.records).includes(record.id))).toBe(true);
			expect(JSON.stringify(third)).not.toContain('New title');
		});

		it('repeats a record that did not change in between', () => {
			const { second, third } = thirdFile([{ ...old, plannedMonth: '2027-03' }]);
			expect(third.slice(0, 2)).toEqual(second.slice(0, 2));
			expect(third[2]).toMatchObject({ supersedes: second[2]!.id, due_date: '2027-02-28' });
		});

		it('brings a withdrawn record back under a new id', () => {
			const { second, third } = thirdFile([]);
			expect(second.every((record) => record.state === 'withdrawn')).toBe(true);
			expect(third.map((record) => record.supersedes)).toEqual(idsOf(second));
			expect(third.every((record) => record.state === 'confirmed')).toBe(true);
		});

		it('withdraws the records of a document that the copy does not have', () => {
			const { second, third } = thirdFile([old, item({ id: 'added' })]);
			expect(third.slice(0, 3)).toEqual(second.slice(0, 3));
			expect(third.slice(3)).toEqual([
				expect.objectContaining({ state: 'withdrawn', supersedes: second[3]!.id }),
				expect.objectContaining({ state: 'withdrawn', supersedes: second[4]!.id })
			]);
		});

		it('follows on from a planned review that was changed and then carried out', () => {
			const changed = run(charity([{ ...old, plannedMonth: '2027-03' }]), early);
			const done = { ...old, plannedMonth: null, lastReviewedOn: '2026-12-20' };
			const reviewedOn = (on: string) => ({
				...done,
				history: [{ on, outcome: 'updated' as const }]
			});
			const second = run(charity([reviewedOn('2026-12-20')]), changed);
			const claim = ofKind(second, 'chain_event')[0]!;

			const log = followOn(copy, saved(second));
			const third = run(copy, { data: copy, log });
			const [plan] = ofKind(third, 'commitment');
			expect(plan).toMatchObject({ supersedes: ofKind(changed, 'commitment')[0]!.id });
			expect(ofKind(third, 'chain_event')).toEqual([claim]);

			// The same key as the earlier claim, but another date and another plan.
			const fourth = run(charity([reviewedOn('2026-12-22')]), third);
			expect(ofKind(fourth, 'chain_event')).toEqual([
				expect.objectContaining({
					supersedes: claim.id,
					event_date: '2026-12-22',
					commitment_id: plan!.id
				})
			]);
		});

		it('claims a finished review once, on the last date given', () => {
			const reviewed = (on: string) =>
				charity([{ ...old, plannedMonth: null, history: [{ on, outcome: 'updated' as const }] }]);
			const second = run(reviewed('2026-12-01'), early);
			const [claim] = ofKind(second, 'chain_event');

			// The copy was saved after the review and before it was exported.
			const between = saved({
				...early,
				data: second.data,
				log: noteChanges(early.log, factsIn(early.data), factsIn(second.data))
			});
			const same = run(between, { data: between, log: followOn(between, saved(second)) });
			expect(ofKind(same, 'chain_event')).toEqual([claim]);

			// The copy was saved before the review, which is then recorded with another date.
			const other = run(reviewed('2026-12-02'), {
				data: copy,
				log: followOn(copy, saved(second))
			});
			expect(ofKind(other, 'chain_event')).toEqual([
				expect.objectContaining({ supersedes: claim!.id, event_date: '2026-12-02' })
			]);
		});

		const unplanned = { ...old, plannedMonth: null };
		it.each([
			['not exported', { ...charity([old]), exportLog: run(charity([unplanned])).log }],
			['withdrawn', saved(run(charity([unplanned]), early))]
		])('follows on from a finished plan that the copy had %s', (_, from) => {
			const replanned = charity([{ ...old, plannedMonth: '2027-03' }]);
			const planned = run(replanned, { data: from, log: from.exportLog });
			const [plan] = ofKind(planned, 'commitment');
			const history = [{ on: '2026-12-20', outcome: 'updated' as const }];
			const done = run(charity([{ ...unplanned, history }]), planned);

			const next = run(from, { data: from, log: followOn(from, saved(done)) });
			expect(next.file.records.map(({ id }) => id)).not.toContain(plan!.id);
			expect(ofKind(next, 'chain_event')).toEqual(ofKind(done, 'chain_event'));
			const again = run(charity([old]), next);
			expect([next, again].flatMap((file) => ofKind(file, 'commitment'))[0]).toMatchObject({
				state: 'confirmed',
				supersedes: plan!.id
			});
		});

		it('renews the records that another browser exported on its own', () => {
			const theirs = run(charity([old, item({ id: 'theirs' })]));
			const ours = run(charity([old]), {
				data: charity([old]),
				log: { ...EMPTY_LOG, exportedAt: theirs.log.exportedAt }
			});
			const next = run(theirs.data, {
				data: theirs.data,
				log: followOn(saved(theirs), saved(ours))
			});
			expect(next.file.records.slice(0, 3)).toEqual(ours.file.records);
			expect(next.file.records.slice(3).map((record) => record.supersedes)).toEqual(
				idsOf(theirs.file.records.slice(3))
			);
		});

		it('takes the history of the copy if this browser has none, an older one or another', () => {
			const { log } = thirdFile([{ ...old, title: 'New title' }]);
			const newer: SavedCharity = { ...copy, exportLog: log };
			expect(followOn(newer, copy)).toEqual(log);
			expect(followOn(copy, { ...copy, exportLog: EMPTY_LOG })).toEqual(copy.exportLog);
			expect(followOn(copy, copy)).toEqual(copy.exportLog);
			const other = run(
				charity([item({ id: 'other' })]),
				undefined,
				'Secretary',
				Date.parse('2027-01-01')
			);
			expect(followOn(copy, saved(other))).toEqual(copy.exportLog);
		});

		it('carries on with a copy that was saved before the first export', () => {
			const unexported: SavedCharity = { ...copy, exportLog: EMPTY_LOG };
			const { second, third } = thirdFile([old], unexported);
			expect(third).toEqual(second);
		});
	});

	it('drops a log that is damaged', () => {
		const { log } = run(charity([item()]));
		expect(parseExportLog(log)).toEqual(log);
		for (const damage of [{ id: 'x' }, { state: 'done' }, { outline: null }, { confirmedBy: 3 }])
			expect(
				parseExportLog({ ...log, entries: [{ ...log.entries[0], ...damage }] }).entries
			).toEqual([]);
	});

	it('gives the charity’s register number only when it is a valid one', () => {
		const owner = (number: string, registered: boolean | null = true) =>
			run({ ...example, profile: { ...example.profile, number, registered } }).file.owner.org_id;
		expect(owner('1069833')).toBe('GB-CHC-1069833');
		expect(owner('1,069,833')).toBe('GB-CHC-1069833');
		expect(owner('123')).toBeNull();
		expect(owner('01234567')).toBeNull();
		expect(owner('SC212345')).toBeNull();
		expect(owner('')).toBeNull();
		expect(owner('1069833', false)).toBeNull();
	});

	it('replaces reviews once if an earlier version read their charity from a company number', () => {
		const { log } = run(example);
		const reload = (text: string) => {
			const result = parseCharityJson(text);
			if (!result.ok) throw new Error(result.error);
			return result.data;
		};
		const kinds = ({ exportLog }: SavedCharity) =>
			new Set(exportLog.entries.filter((e) => e.changed).map((e) => e.outline.kind));
		const savedBefore = (number: string) =>
			JSON.stringify({
				format: FILE_FORMAT,
				...example,
				profile: { ...example.profile, number },
				exportLog: log
			});
		expect(kinds(reload(savedBefore('1234567')))).toEqual(new Set());

		// Only a planned review names the charity.
		const first = reload(savedBefore('01234567'));
		expect(kinds(first)).toEqual(new Set(['commitment']));
		// Not yet exported, so still to do after another reload.
		expect(kinds(reload(toJson(first)))).toEqual(new Set(['commitment']));

		const next = run(first, { data: first, log: first.exportLog });
		expect(kinds(reload(toJson({ ...first, exportLog: next.log })))).toEqual(new Set());
	});

	it('needs a name and a document', () => {
		expect(canExport(example)).toBe(true);
		expect(canExport({ ...example, items: [] })).toBe(false);
		expect(canExport({ ...example, profile: { ...example.profile, name: ' ' } })).toBe(false);
	});
});
