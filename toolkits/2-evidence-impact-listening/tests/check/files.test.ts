import { describe, expect, it } from 'vitest';
import { checkFile, checkTotals, readTables } from '../../src/data/check';
import { cellName } from '../../src/lib/table';
import { at, open } from './source';

/** Every file here is invented. The list says which problems a person should see. */
const FILES: { name: string; csv: string; heading?: number; problems: string[] }[] = [
	{
		name: 'a tidy table',
		csv: 'Activity,Sessions,Attendances,Volunteer hours,Cost\nLunch club,48,610,192,"£1,204.50"\nChoir,40,380,40,£310.00\nWalking group,22,141,44,£0.00\nTotal,110,"1,131",276,"£1,514.50"',
		problems: []
	},
	{
		name: 'years as headings under a title',
		csv: 'Activity totals\n\nActivity,2024,2025,2026\nLunch club,10,12,14\nChoir,8,9,11\nTotal,18,21,25',
		heading: 3,
		problems: []
	},
	{
		name: 'section titles inside the table',
		csv: 'Activity,Sessions,People\nOlder people,,\nLunch club,12,40\nChoir,8,22\nYoung people,,\nYouth club,30,51',
		problems: []
	},
	{
		name: 'a list of measures whose names start with “Total”',
		csv: 'Measure,Value\nTotal sessions,48\nTotal people,112\nTotal volunteers,12\nHours,300',
		problems: []
	},
	{
		name: 'a total label in a different column from the names',
		csv: 'Ref,Activity,Sessions\n1,Lunch club,12\n2,Choir,8\nTotal,,20',
		problems: []
	},
	{
		name: 'a first row whose numbers are all hidden',
		csv: 'Area,Women,Men,Other\nLeeds,<5,<5,<5\nYork,48,20,14\nEveryone,51,24,18',
		heading: 1,
		problems: []
	},
	{
		name: 'pounds rounded for display',
		csv: 'Item,Cost\nRent,£12\nFood,£12\nTotal,£25',
		problems: []
	},
	{
		name: 'a wrong total of people is not excused as rounding',
		csv: 'Item,Sessions\nLunch club,12\nChoir,12\nTotal,25',
		problems: ['total_differs']
	},
	{
		name: 'a hidden small number that explains the total',
		csv: 'Group,People\nUnder 18,12\n18 to 64,<5\n65+,25\nTotal,40',
		heading: 1,
		problems: []
	},
	{
		name: '“Total people” as a measure beside sessions',
		csv: 'Activity,Sessions,Hours,Total people\nLunch club,12,24,40\nChoir,8,16,22',
		problems: []
	},
	{
		name: 'a people total lower than its parts, as it should be',
		csv: 'Activity,Sessions,People\nLunch club,12,40\nChoir,8,22\nTotal,20,51',
		problems: []
	},
	{
		name: 'a people total that is only a sum',
		csv: 'Activity,Sessions,People\nLunch club,12,40\nChoir,8,22\nTotal,20,62',
		problems: ['people_total_is_a_sum']
	},
	{
		name: 'age groups do add up',
		csv: 'Age group,People\n0-15,10\n16-24,12\n25-64,9\n65+,11\nNot known,3\nTotal,45',
		problems: []
	},
	{
		name: 'the wards people live in do add up',
		csv: 'Ward,Unique participants,% of total\nNorth,31,22%\nSouth,44,31%\nElsewhere,67,47%\nTotal,142,100%',
		problems: []
	},
	{
		name: 'targets that were passed, under two title lines',
		csv: 'Elm Street Centre (invented),,,\nImpact data 2026-27,,,\n,,,\nOutput,Target,Actual,% of target\nPeople supported,150,142,95%\nVolunteers recruited,20,23,115%\nMeals served,"2,400","2,615",109%',
		heading: 4,
		problems: []
	},
	{
		name: 'an “All activities” row with averages and unique people',
		csv: 'Activity,Location,Number of sessions,Total attendances,Average attendance,Unique attendees\nLunch club,Main hall,48,610,12.7,64\nChoir,Main hall,40,380,9.5,31\nWalking group,Park,22,141,6.4,25\nAll activities,,110,1131,10.3,97',
		problems: []
	},
	{
		name: 'a budget with brackets for overspends',
		csv: 'Budget heading,Budget,Actual,Variance\nStaff,"£24,000","£23,410",£590\nRent,"£6,000","£6,000",£0\nMaterials,"£1,500","£1,822",(£322)\nTotal,"£31,500","£31,232",£268',
		problems: []
	},
	{
		name: 'answers to a survey',
		csv: 'Question,Strongly agree,Agree,Neither,Disagree,Strongly disagree,Responses\nI feel less lonely,20,14,6,2,0,42\nI learned something,18,20,3,1,0,42',
		problems: []
	},
	{
		name: 'age groups that share an age',
		csv: 'Age group,People\n0-16,10\n16-24,12\n25-64,9\n65+,11\nTotal,42',
		problems: ['age_bands_overlap']
	},
	{
		name: 'age groups Excel turned into dates',
		csv: 'Age,People\n0-4,10\n05-Oct,12\nNov-17,9\n18-24,11\n25+,8',
		problems: ['age_group_as_date']
	},
	{
		name: 'quarters among months',
		csv: 'Month,Visits\nApril,10\nMay,12\nJune,9\nQ1,31\nJuly,8\nAugust,7\nSeptember,9\nQ2,24\nTotal,55',
		problems: ['quarters_among_months']
	},
	{
		name: 'a month left out',
		csv: 'Month,Visits\nApril,10\nMay,12\nJuly,9\nAugust,11',
		problems: ['missing_month']
	},
	{
		name: 'months across the top with one left out',
		csv: 'Activity,Apr-26,May-26,Jul-26\nLunch club,10,12,9\nChoir,4,5,6',
		problems: ['missing_month']
	},
	{
		name: 'dates in two orders and one that does not exist',
		csv: 'Date,Event,Visits\n03/04/2026,Open day,40\n04/25/2026,Fair,12\n31/06/2026,Walk,9',
		problems: ['impossible_date', 'month_first']
	},
	{
		name: 'dashes and words for zero',
		csv: 'Item,Spent\nRent,£100\nFood, £-   \nTravel, -   \nBooks,-\nPens,£3',
		problems: ['dash_for_zero', 'zero_in_words', 'dash']
	},
	{
		name: 'things typed where numbers should be',
		csv: 'Activity,People,Sessions\nLunch club,~40,12\nChoir,#REF!,8\nArt,tbc,9\nYoga,12 people,4\nWalk,nil,3\nChess,under 5,6\nBingo,22,########\nQuiz,31,4\nDarts,19,3\nPool,20,3\nSwim,17,3\nRun,18,2',
		problems: [
			'approximate',
			'column_too_narrow',
			'formula_error',
			'number_with_words',
			'waiting_for_number',
			'zero_in_words'
		]
	},
	{
		name: 'group headings over the headings',
		csv: ',Q1,,Q2,\nActivity,Sessions,People,Sessions,People\nLunch club,3,20,4,22\nChoir,4,11,5,12',
		heading: 2,
		problems: []
	},
	{
		name: 'the same heading twice with nothing to tell them apart',
		csv: 'Activity,Sessions,Sessions\nLunch club,3,20\nChoir,4,11',
		problems: ['same_heading']
	},
	{
		name: 'details of the grant above the table and a note below',
		csv: 'Organisation,Elm Street Centre (invented)\nGrant reference,20123\n\nActivity,Sessions,People\nLunch club,12,40\nChoir,8,22\nNote: March is provisional,,',
		heading: 4,
		problems: []
	},
	{
		name: 'two tables in one sheet',
		csv: 'Activity,Sessions,People\nLunch club,12,40\nChoir,8,22\n\nWhere people live,People,Share\nNorth,30,60%\nSouth,20,40%',
		heading: 1,
		problems: ['several_tables']
	},
	{
		name: 'headings printed again on the next page',
		csv: 'Activity,Sessions\nLunch club,12\nChoir,8\nActivity,Sessions\nArt,5\nYoga,9',
		problems: ['repeated_headings']
	},
	{
		name: 'people and attendances the wrong way round',
		csv: 'Activity,Attendances,People\nLunch club,40,310\nChoir,22,150',
		problems: ['more_people_than_possible']
	},
	{
		name: 'a copied row and a second spelling',
		csv: 'Activity,Sessions\nLunch club,12\nChoir,8\nLunch club,12\nLunch Clubs,9',
		problems: ['copied_row', 'similar_names']
	},
	{
		name: 'the same name with two different numbers',
		csv: 'Activity,Sessions\nLunch club,12\nChoir,8\nLunch club,14',
		problems: ['same_name_twice']
	},
	{
		name: 'site names left blank by merged cells',
		csv: 'Site,Activity,Sessions\nNorth,Lunch,12\n,Choir,8\nSouth,Lunch,3\n,Choir,2',
		problems: ['blank_under_group']
	},
	{
		name: 'a gap among the numbers',
		csv: 'Activity,Sessions,People\nLunch club,12,40\nChoir,8,\nArt,5,9',
		problems: ['missing_numbers']
	},
	{
		name: 'percentages mixed with counts',
		csv: 'Outcome,Result\nLess lonely,68%\nMore confident,41\nMade friends,90%\nWould come again,95%',
		problems: ['mixed_units']
	},
	{
		name: 'a row for each person, with names',
		csv: 'Name,Age,Gender,Sessions\nInvented One,34,F,3\nInvented Two,41,M,6',
		problems: ['one_row_per_person']
	},
	{
		name: 'a row for each person, with codes in place of names',
		csv: 'Client ID,Sessions attended\nC001,3\nC002,6\nC003,1',
		problems: ['one_row_per_person']
	},
	{
		name: 'a list of people with nothing in it but words',
		csv: 'Participant,Age,Ethnicity,Condition\nP001,25-34,White,Asthma\nP002,45-54,Black,None',
		problems: ['one_row_per_person', 'no_numbers']
	},
	{
		name: 'a register that says who came',
		csv: 'Name,Attended\nInvented One,Yes\nInvented Two,No',
		problems: ['one_row_per_person', 'no_numbers']
	},
	{
		name: 'a register with a tick for each date',
		csv: 'Name,3 Jan 2026,10 Jan 2026\nInvented One,✓,\nInvented Two,✓,✓',
		problems: ['one_row_per_person', 'no_numbers']
	},
	{
		name: 'a file about one person',
		csv: 'Name,Age,Gender,Sessions\nInvented One,34,F,3',
		problems: ['one_row_per_person']
	},
	{
		name: 'clubs under the heading “Name”, which are not people',
		csv: 'Name,3 Jan 2026,10 Jan 2026\nLunch club,12,15\nWalking group,8,1',
		problems: []
	},
	{
		name: 'places under the heading “Name”, with a yes or no for each',
		csv: 'Name,Step-free,Sessions\nInvented Hall,Yes,12\nInvented Library,No,8',
		problems: []
	},
	{
		name: 'a count under the heading “Participant”',
		csv: 'Activity,Participant\nLunch club,12\nChoir,25\nArt,40',
		problems: []
	},
	{
		name: 'one row of totals with a count of members',
		csv: 'Area,Member number\nNorth,45',
		problems: []
	},
	{
		name: 'totals by gender and age, which is not a list of people',
		csv: 'Gender,Age group,People\nWomen,18-64,30\nWomen,65+,41\nMen,18-64,12\nMen,65+,19',
		problems: []
	}
];

describe('checkFile', () => {
	it.each(FILES)('$name', ({ csv, heading, problems }) => {
		const source = open(csv);
		if (heading) expect(source.headingRow + 1).toBe(heading);
		expect(
			checkFile(source)
				.map(({ code }) => code)
				.sort()
		).toEqual([...problems].sort());
	});

	it('never repeats what a row about a person says', () => {
		const messages = checkFile(open('Name,Age,Gender\nInvented One,34,F\nInvented Two,41,M'));
		expect(JSON.stringify(messages)).not.toMatch(/Invented|34|41/);
	});
});

describe('totals', () => {
	const totals = (csv: string) => {
		const source = open(csv);
		return checkTotals(source).map(({ total, verdict }) => `${cellName(total)} ${verdict}`);
	};

	it('compares subtotals and a grand total with the right rows', () => {
		expect(
			totals(
				'Activity,Sessions\nArt,3\nChoir,4\nSubtotal,7\nYoga,5\nChess,6\nSubtotal,11\nGrand total,18'
			)
		).toEqual(['B4 matches', 'B7 matches', 'B8 matches']);
	});

	it('compares a wrong running subtotal with the nearest sum', () => {
		const source = open(
			'Activity,Sessions\nArt,40\nChoir,22\nSub-total,62\nYoga,10\nSub-total,75\nChess,5\nBingo,6'
		);
		const wrong = checkFile(source).filter(({ code }) => code === 'total_differs');
		expect(wrong.map(({ message }) => message)).toEqual([
			expect.stringContaining('B6 says 75, but the cells it covers add up to 72')
		]);
	});

	it('finds the columns a total covers', () => {
		expect(totals('Activity,Sessions,Women,Men,Total\nArt,3,10,5,15\nChoir,4,8,8,17')).toEqual([
			'E2 matches',
			'E3 differs'
		]);
	});

	it('says when a gap could explain the difference', () => {
		expect(totals('Activity,Sessions\nArt,3\nChoir,tbc\nYoga,5\nTotal,12')).toEqual(['B5 gap']);
	});

	it('keeps cells without a number apart, even when the rest adds up', () => {
		const [check] = checkTotals(open('Activity,Sessions\nArt,3\nChoir,\nYoga,5\nTotal,8'));
		expect(check).toMatchObject({ matches: true, parts: at('B2', 'B4'), without: at('B3') });
	});

	it('treats a last row with no name as a total when it adds up', () => {
		const { tables } = readTables(open('Activity,Sessions,Hours\nLunch,12,24\nChoir,8,16\n,20,40'));
		expect([...tables[0]!.totals]).toEqual([3]);
	});
});

describe('headings', () => {
	it.each([
		['Site,<5,5-11,12+\nNorth,3,9,12\nSouth,6,8,14', 1],
		['Report,2026\nActivity,Meals\nLunch club,2010\nChoir,1985', 2],
		['Activity,Sessions\nLunch club,tbc\nChoir,8\nArt,5', 1],
		['12,40\n8,22', 1]
	])('%#', (csv, heading) => {
		expect(open(csv).headingRow + 1).toBe(heading);
	});
});
