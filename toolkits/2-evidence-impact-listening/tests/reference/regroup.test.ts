import { describe, expect, it } from 'vitest';
import { ETHNIC_HEADINGS, regroupAges, regroupEthnicity } from '../../src/data/reference/regroup';
import groups from '../../src/data/reference/ethnic-groups.json';

/** “Under 16: 0-4 + 5-9”, so that a test reads like the table it makes. */
const shown = (names: string[], { rows }: ReturnType<typeof regroupAges>) =>
	rows.map(({ label, parts }) => `${label}: ${parts.map((part) => names[part]).join(' + ')}`);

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
			{ part: 3, why: '“16-18” belongs in “16-24”, which cannot be filled.' },
			{ part: 4, why: expect.stringContaining('It overlaps “16-24”, “25 to 64” and “65+”') }
		]);
	});

	it('leaves a funder’s group empty when a neighbour takes some of its ages', () => {
		const names = ['Under 10', '10-17', '18-64', '65+'];
		const result = regroupAges(names, ['0-15', '16-24', '25-64', '65-74', '75+']);
		expect(result.rows).toEqual([]);
		expect(result.unfilled[0]).toEqual({
			label: '0-15',
			why: 'Your file counts “10-17” as one group, and it cannot be split.'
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

	it('says which ages the file does not cover, and does not call them zero', () => {
		const names = ['5-10', '11-15', '65-74', '75-84'];
		const result = regroupAges(names, ['0-15', '16-64', '65+']);
		expect(result.rows).toEqual([
			{ label: '0-15', parts: [0, 1], note: 'Your file has no row for ages 0 to 4.' },
			{ label: '65+', parts: [2, 3], note: 'Your file has no row for ages 85 and over.' }
		]);
		expect(result.unfilled).toEqual([
			{ label: '16-64', why: expect.stringContaining('not the same as zero') }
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
			'Unknown: Unknown',
			'Prefer not to say: Prefer not to say + Not recorded'
		]);
	});

	it('does not guess the ages behind a word', () => {
		const result = regroupAges(['Children', '18+'], ['Under 18', '18+']);
		expect(result.rows.map(({ label }) => label)).toEqual(['18+']);
		expect(result.unplaced).toEqual([{ part: 0, why: expect.stringContaining('which ages') }]);
	});

	/** Every person must be in one place, whatever the two sets of groups are. */
	it('puts every row in exactly one place for 500 random pairs of groupings', () => {
		let seed = 7;
		const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		const bands = () => {
			const edges = [...new Set(Array.from({ length: 1 + random(7) }, () => 1 + random(90)))];
			edges.sort((a, b) => a - b);
			return [0, ...edges].map((from, i) =>
				edges[i] === undefined
					? `${from}+`
					: from + 1 === edges[i]
						? null
						: `${from}-${edges[i] - 1}`
			);
		};
		for (let n = 0; n < 500; n += 1) {
			const names = bands().filter((name) => name !== null);
			const wanted = bands().filter((name) => name !== null);
			const { rows, unfilled, unplaced } = regroupAges(names, wanted);
			const placed = [...rows.flatMap(({ parts }) => parts), ...unplaced.map(({ part }) => part)];
			expect(placed.sort((a, b) => a - b)).toEqual(names.map((_, part) => part));
			expect([...rows, ...unfilled].map(({ label }) => label).sort()).toEqual([...wanted].sort());
		}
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

	it('gives every name in the list one meaning', () => {
		for (const heading of groups.headings) {
			for (const name of [
				heading.name,
				...heading.also,
				...heading.groups.flatMap((g) => g.also)
			]) {
				expect([name, regroupEthnicity([name]).rows[0]?.label]).toEqual([name, heading.name]);
			}
		}
		expect(ETHNIC_HEADINGS).toHaveLength(5);
	});
});
