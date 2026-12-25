import { describe, expect, it } from 'vitest';
import {
	agesToCount,
	dividedBy,
	ETHNIC_HEADINGS,
	regroupAges,
	regroupEthnicity
} from '../../src/data/reference/regroup';
import groups from '../../src/data/reference/ethnic-groups.json';

/** “Under 16: 0-4 + 5-9”, so that a test reads like the table it makes. */
const shown = (names: string[], { rows }: ReturnType<typeof regroupAges>) =>
	rows.map(({ label, parts }) => `${label}: ${parts.map((part) => names[part]).join(' + ')}`);

const times = <T>(n: number, make: () => T): T[] => Array.from({ length: n }, make);

function seeded(seed: number) {
	return (n: number) => (seed = (seed * 48271) % 2147483647) % n;
}

describe('regroupAges', () => {
	const file = ['0-4', '5-9', '10-15', '16-18', '19+', 'Prefer not to say'];

	it('merges whole groups and never splits one', () => {
		const result = regroupAges(file, ['Under 16', '16-24', '25 to 64', '65+']);
		expect(shown(file, result)).toEqual([
			'Under 16: 0-4 + 5-9 + 10-15',
			'Not stated: Prefer not to say'
		]);
		expect(result.unfilled.map(({ label }) => label)).toEqual(['16-24', '25 to 64', '65+']);
		expect(result.unplaced).toEqual([
			{ part: 3, ask: false, why: '“16-18” belongs in “16-24”, which cannot be filled.' },
			{
				part: 4,
				ask: false,
				why: expect.stringContaining('It overlaps “16-24”, “25 to 64” and “65+”')
			}
		]);
	});

	it('leaves a funder’s group empty when a neighbour takes some of its ages', () => {
		const names = ['Under 10', '10-17', '18-64', '65+'];
		const result = regroupAges(names, ['0-15', '16-24', '25-64', '65-74', '75+']);
		expect(result.rows).toEqual([]);
		expect(result.unfilled[0]).toEqual({
			label: '0-15',
			why: 'The file counts “10-17” as one group, and it cannot be split.'
		});
	});

	it('treats a shared edge as an overlap, because someone aged 16 could be in either', () => {
		const names = ['11-16', '17-25'];
		const result = regroupAges(names, ['Under 16', '16-25']);
		expect(result.rows).toEqual([]);
	});

	it('merges two groups that share an edge when the funder wants both together', () => {
		const names = ['11-16', '16-24', '25+'];
		expect(shown(names, regroupAges(names, ['11-24', '25+']))).toEqual([
			'11-24: 11-16 + 16-24',
			'25+: 25+'
		]);
	});

	it('does not add a subtotal to the groups inside it', () => {
		const names = ['Under 11', '11-17', 'Under 18', '18+'];
		const result = regroupAges(names, ['0-17', '18 and over']);
		expect(shown(names, result)).toEqual(['18 and over: 18+']);
		expect(result.unfilled).toEqual([{ label: '0-17', why: expect.stringContaining('twice') }]);
		expect(result.unplaced.map(({ part }) => part)).toEqual([0, 1, 2]);
	});

	it.each([
		[['65', '65+'], '65+'],
		[['16', '16-17'], '16-24'],
		[['Under 1', '0-4'], '0-15'],
		[['11-16', '16-24', '16'], '11-24']
	])('does not count people twice when one of %j is inside another', (names, wanted) => {
		const result = regroupAges(names, [wanted]);
		expect(result.rows).toEqual([]);
		expect(result.twice).toContain('twice');
	});

	it('reads ages after a word for people, but not school years or rooms', () => {
		const names = ['Children 0-17', 'Adults 18+', 'Years 7-9', 'Room 10-12'];
		const result = regroupAges(names, ['Under 18', '18 and over']);
		expect(shown(names, result)).toEqual(['Under 18: Children 0-17', '18 and over: Adults 18+']);
		expect(result.unplaced.map(({ part, ask }) => [part, ask])).toEqual([
			[2, true],
			[3, true]
		]);
	});

	it('knows that rows named only by a word for an age divide people by age', () => {
		expect(dividedBy(['Children', 'Adults', '65+'])).toBe('age');
		expect(dividedBy(['Lunch club', 'Choir', 'Children'])).toBeNull();
	});

	it('says which ages the file does not cover, and does not call them zero', () => {
		const names = ['5-10', '11-15', '65-74', '75-84'];
		const result = regroupAges(names, ['0-15', '16-64', '65+']);
		expect(result.rows).toEqual([
			{ label: '0-15', parts: [0, 1], note: 'The chosen rows leave out ages 0 to 4.' },
			{ label: '65+', parts: [2, 3], note: 'The chosen rows leave out ages 85 and over.' }
		]);
		expect(result.unfilled).toEqual([
			{ label: '16-64', why: 'None of the chosen rows is for this group.' }
		]);
	});

	it('reads the ways real forms write ages', () => {
		const wanted = ['Children (0-5 years)', 'Children (6- 11 years)', 'Adults (60 plus)'];
		const names = ['Under 6', '6 to 11', '60-69', '70 and over'];
		expect(shown(names, regroupAges(names, wanted))).toEqual([
			'Children (0-5 years): Under 6',
			'Children (6- 11 years): 6 to 11',
			'Adults (60 plus): 60-69 + 70 and over'
		]);
	});

	it('keeps “prefer not to say” apart from “unknown” when the funder does', () => {
		const names = ['0-15', '16+', 'Unknown', 'Prefer not to say', 'Not recorded'];
		const wanted = ['Under 16', '16 and over', 'Prefer not to say', 'Unknown'];
		expect(shown(names, regroupAges(names, wanted)).slice(2)).toEqual([
			'Prefer not to say: Prefer not to say + Not recorded',
			'Unknown: Unknown'
		]);
	});

	it('reads single ages, but not a number that cannot be one', () => {
		const names = ['14', 'Age 15', '16 years', '2026'];
		const result = regroupAges(names, ['Under 16', '16-24']);
		expect(shown(names, result)).toEqual(['Under 16: 14 + Age 15', '16-24: 16 years']);
		expect(result.unplaced.map(({ part }) => part)).toEqual([3]);
	});

	it('asks about ages given as a word, and puts them where the person says', () => {
		const names = ['Children', '18+'];
		const asked = regroupAges(names, ['Under 18', '18+']);
		expect(asked.rows.map(({ label }) => label)).toEqual(['18+']);
		expect(asked.unplaced).toEqual([
			{ part: 0, ask: true, why: expect.stringContaining('which ages') }
		]);
		const told = regroupAges(names, ['Under 18', '18+'], new Map([[0, 'Under 18']]));
		expect(shown(names, told)).toEqual(['Under 18: Children', '18+: 18+']);
	});

	it('does not let a person place a row that would have to be split', () => {
		const names = ['0-17', '18+'];
		const told = regroupAges(names, ['0-15', '16+'], new Map([[0, '0-15']]));
		expect(told.rows).toEqual([]);
	});

	/**
	 * Invents 200 people, counts them with one set of groups and asks for another. Each filled row has
	 * to equal the count that the people themselves would give.
	 */
	it('gives the true count in every row it fills, for 1,000 random pairs of groupings', () => {
		const random = seeded(7);
		const bands = () => {
			const edges = [...new Set(times(1 + random(9), () => 5 * (1 + random(17))))].sort(
				(a, b) => a - b
			);
			return [0, ...edges]
				.map((from, i) => ({ from, to: edges[i] === undefined ? Infinity : edges[i] - 1 }))
				.filter(({ from, to }) => from !== to && random(12) > 0);
		};
		const name = ({ from, to }: { from: number; to: number }) =>
			to === Infinity ? `${from}+` : `${from}-${to}`;
		let filled = 0;
		for (let n = 0; n < 1000; n += 1) {
			const [file, form] = [bands(), bands()];
			const names = file.map(name);
			const { rows, unfilled, unplaced } = regroupAges(names, form.map(name));
			// People whose age has no row are not in the file, so no figure can include them.
			const people = times(200, () => random(100)).filter((age) =>
				file.some(({ from, to }) => age >= from && age <= to)
			);
			const count = (band: { from: number; to: number }) =>
				people.filter((age) => age >= band.from && age <= band.to).length;
			for (const { label, parts } of rows) {
				filled += 1;
				const sum = parts.reduce((total, part) => total + count(file[part]!), 0);
				expect([label, sum]).toEqual([label, count(form.find((band) => name(band) === label)!)]);
			}
			const placed = [...rows.flatMap(({ parts }) => parts), ...unplaced.map(({ part }) => part)];
			expect(placed.sort((a, b) => a - b)).toEqual(names.map((_, part) => part));
			expect(rows.length + unfilled.length).toBe(form.length);
		}
		expect(filled).toBeGreaterThan(500);
	});
});

/** The age groups on four real forms. The links are in src/data/README.md. */
const FORMS = {
	newham: ['0-15', '16-24', '25-34', '35-44', '45-54', '55-64', '65-74', '75+'],
	gla: ['Under 16', '16-24', '25 to 34', '35 to 49', '50 to 64', '65+'],
	cripplegate: ['0-5', '6-11', '12-16', '17-24', '25-59', '60 plus'],
	childrenInNeed: ['0-4', '5-9', '10-15', '16-18', '19 and over']
};

describe('real forms', () => {
	const forms = Object.values(FORMS);

	it('can seldom turn one funder’s ages into another’s', () => {
		const pairs = forms.flatMap((file) =>
			forms.filter((form) => form !== file).map((form) => [file, form] as const)
		);
		const filled = pairs.reduce((n, [file, form]) => n + regroupAges(file, form).rows.length, 0);
		const asked = pairs.reduce((n, [, form]) => n + form.length, 0);
		expect([filled, asked]).toEqual([9, 75]);
	});

	it('fills all four forms, with no gaps, from the ages it says to count in', () => {
		const ages = agesToCount(...forms);
		expect(ages).toEqual([
			'0-4',
			'5',
			'6-9',
			'10-11',
			'12-15',
			'16',
			'17-18',
			'19-24',
			'25-34',
			'35-44',
			'45-49',
			'50-54',
			'55-59',
			'60-64',
			'65-74',
			'75+'
		]);
		for (const form of forms) {
			const { rows, unplaced } = regroupAges(ages, form);
			expect(rows.map(({ label, note }) => [label, note])).toEqual(form.map((l) => [l, undefined]));
			expect(unplaced).toEqual([]);
		}
	});

	it('says to count in the funder’s own groups when there is one funder', () => {
		expect(agesToCount(['Under 16', '16-24', '25+'])).toEqual(['0-15', '16-24', '25+']);
		expect(agesToCount(['11-18'])).toEqual(['0-10', '11-18', '19+']);
	});
});

describe('regroupEthnicity', () => {
	it('puts all 19 Census groups under their five headings', () => {
		const names = groups.headings.flatMap((heading) => heading.groups.map(({ name }) => name));
		expect(names).toHaveLength(19);
		const { rows, unfilled, unplaced } = regroupEthnicity(names);
		expect(rows.map(({ label, parts }) => [label, parts.map((part) => names[part])])).toEqual(
			groups.headings.map(({ name, groups: inside }) => [name, inside.map((g) => g.name)])
		);
		expect([...unfilled, ...unplaced]).toEqual([]);
	});

	it.each([
		['English / Welsh / Scottish / Northern Irish / British', 'White'],
		['White (British)', 'White'],
		['White: Any other White background, please describe', 'White'],
		['White other', 'White'],
		['Chinese', 'Asian or Asian British'],
		['Asian / Asian British', 'Asian or Asian British'],
		['Asian or Asian British - Indian', 'Asian or Asian British'],
		['Black, African, Caribbean or Black British', 'Black, Black British, Caribbean or African'],
		['Black African', 'Black, Black British, Caribbean or African'],
		['White and Black African', 'Mixed or multiple ethnic groups'],
		['White & Asian', 'Mixed or multiple ethnic groups'],
		['Mixed / Multiple ethnic groups', 'Mixed or multiple ethnic groups'],
		['Arab', 'Other ethnic group'],
		['Other ethnic group', 'Other ethnic group']
	])('reads “%s”', (name, heading) => {
		expect(regroupEthnicity([name]).rows).toEqual([{ label: heading, parts: [0] }]);
	});

	it.each(['Latin American', 'BAME', 'British', 'Eastern European', 'Jewish', 'Women'])(
		'asks about “%s” and does not guess',
		(name) => {
			const { rows, unplaced } = regroupEthnicity([name]);
			expect(rows).toEqual([]);
			expect(unplaced).toHaveLength(1);
		}
	);

	it('does not add a heading to the groups inside it', () => {
		const { rows, unplaced } = regroupEthnicity(['Asian', 'Indian', 'Chinese', 'White British']);
		expect(rows).toEqual([{ label: 'White', parts: [3] }]);
		expect(unplaced.map(({ part }) => part)).toEqual([0, 1, 2]);
	});

	it('tells “Other ethnic group” from “Any other ethnic group” when a file has both', () => {
		expect(regroupEthnicity(['Arab', 'Any other ethnic group']).rows).toEqual([
			{ label: 'Other ethnic group', parts: [0, 1] }
		]);
		const both = regroupEthnicity(['Other ethnic group', 'Arab', 'Any other ethnic group']);
		expect(both.rows).toEqual([]);
	});

	it('fills the groups a funder lists in its own words', () => {
		const names = ['White British', 'Irish', 'White other', 'Indian', 'Chinese', 'Black African'];
		const wanted = [
			'Asian / Asian British',
			'Black / Black British',
			'Mixed ethnic background',
			'White (British)',
			'White (other)',
			'Other ethnic background'
		];
		const result = regroupEthnicity(names, wanted);
		expect(shown(names, result)).toEqual([
			'Asian / Asian British: Indian + Chinese',
			'Black / Black British: Black African',
			'White (British): White British',
			'White (other): Irish + White other'
		]);
		expect(result.unfilled.map(({ label }) => label)).toEqual([
			'Mixed ethnic background',
			'Other ethnic background'
		]);
	});

	it('does not split a heading into the groups inside it', () => {
		const { rows, unplaced } = regroupEthnicity(['Asian', 'White'], ['Indian', 'White']);
		expect(rows).toEqual([{ label: 'White', parts: [1] }]);
		expect(unplaced).toEqual([
			{ part: 0, ask: false, why: '“Asian” covers more people than “Indian” does.' }
		]);
	});

	it('knows that “White other” may hold Irish people when the file has no Irish row', () => {
		const wanted = ['White British', 'Irish', 'Any other White background'];
		const { rows, unfilled } = regroupEthnicity(['White British', 'White other'], wanted);
		expect(rows.map(({ label }) => label)).toEqual(['White British']);
		expect(unfilled.map(({ label }) => label)).toEqual(['Irish', 'Any other White background']);
	});

	it('adds parts of one Census group together', () => {
		const names = ['White English', 'White Welsh', 'White Eastern European', 'White other'];
		const result = regroupEthnicity(names, ['White British', 'Any other White background']);
		expect(shown(names, result)).toEqual([
			'White British: White English + White Welsh',
			'Any other White background: White Eastern European + White other'
		]);
		expect(result.twice).toBeNull();
	});

	it.each([
		['White British', 'White English'],
		['White European', 'White Eastern European'],
		['Gypsy, Roma or Traveller', 'Roma'],
		['Gypsy or Traveller', 'Irish Traveller']
	])('does not add “%s” to “%s”, which may be part of it', (whole, part) => {
		const { rows, twice } = regroupEthnicity([whole, part]);
		expect(rows).toEqual([]);
		expect(twice).toContain('cover some of the same people');
	});

	it.each([
		['White British', ['White English', 'White Welsh']],
		['White British', ['White English']],
		['Gypsy, Roma or Traveller', ['Gypsy or Irish Traveller', 'Roma']]
	])('does not say that “%s” is only %j', (name, wanted) => {
		expect(regroupEthnicity([name], wanted).rows).toEqual([]);
		expect(regroupEthnicity(wanted, [name]).rows).toEqual([
			{ label: name, parts: wanted.map((_, i) => i) }
		]);
	});

	it('puts a name it does not know where the person says', () => {
		const names = ['Latin American', 'White'];
		const told = regroupEthnicity(names, ETHNIC_HEADINGS, new Map([[0, 'Other ethnic group']]));
		expect(shown(names, told)).toEqual(['White: White', 'Other ethnic group: Latin American']);
	});

	/** The same proof as for ages, with files and forms at different levels of detail. */
	it('gives the true count in every row it fills, for 1,000 random files and forms', () => {
		const random = seeded(11);
		/** A group’s own name also stands for the people in it who are in none of its parts. */
		const kinds = (group: { name: string; parts?: string[] }) => [
			group.name,
			...(group.parts ?? []).filter((name) => name !== 'White European')
		];
		const all = groups.headings.flatMap((h) => h.groups.flatMap(kinds));
		/** Each heading appears whole, in full, or as some groups and “any other”. */
		const listing = () =>
			groups.headings.flatMap((heading) => {
				const inside = heading.groups.map(kinds);
				const rest = inside.find(([name]) => /^any other/i.test(name!))!;
				const style = random(4);
				if (style === 0) return [];
				if (style === 1) return [{ label: heading.name, holds: inside.flat() }];
				const own = inside.filter((group) => group !== rest && (style === 2 || random(2) > 0));
				const apart = rest.slice(1).filter(() => random(2) > 0);
				return [
					...own.flatMap((group) => {
						const parts = group.slice(1).filter(() => random(3) > 0);
						return parts.length > 0 && random(2) > 0
							? parts.map((label) => ({ label, holds: [label] }))
							: [{ label: group[0]!, holds: group }];
					}),
					...apart.map((label) => ({ label, holds: [label] })),
					{
						label: rest[0]!,
						holds: inside
							.filter((group) => !own.includes(group))
							.flat()
							.filter((kind) => !apart.includes(kind))
					}
				];
			});
		let filled = 0;
		for (let n = 0; n < 1000; n += 1) {
			const [file, form] = [listing(), listing()];
			const { rows } = regroupEthnicity(
				file.map(({ label }) => label),
				form.map(({ label }) => label)
			);
			const people = times(200, () => all[random(all.length)]!).filter((group) =>
				file.some(({ holds }) => holds.includes(group))
			);
			const count = (holds: string[]) => people.filter((group) => holds.includes(group)).length;
			for (const { label, parts } of rows) {
				filled += 1;
				const sum = parts.reduce((total, part) => total + count(file[part]!.holds), 0);
				expect([label, sum]).toEqual([
					label,
					count(form.find((entry) => entry.label === label)!.holds)
				]);
			}
		}
		expect(filled).toBeGreaterThan(1000);
	});

	it('gives every name in the list one meaning', () => {
		for (const heading of groups.headings) {
			for (const name of [
				heading.name,
				...heading.also,
				...heading.groups.flatMap((g) => [...g.also, ...((g as { parts?: string[] }).parts ?? [])]),
				...((heading as { joined?: { name: string }[] }).joined ?? []).map(({ name }) => name)
			]) {
				expect([name, regroupEthnicity([name]).rows[0]?.label]).toEqual([name, heading.name]);
			}
		}
		expect(ETHNIC_HEADINGS).toHaveLength(5);
	});
});
