import type { Figure, Measure } from './figures';
import { emptyProject, openCsv, type Answer, type Project } from './project';
import { atLivingWage } from './volunteering';

/** Invented data, so that people can see a finished report before using their own files. */

const ACTIVITY = `Riverside Youth Project: April 2025 to March 2026 (invented data)

Age group,People,New people,Attendances
Under 11,38,21,402
11 to 15,64,30,811
16 to 18,41,18,390
19 to 25,19,11,126
Over 25,3,2,14
Total,165,82,"1,743"
`;

const DELIVERY = `Measure,Number
Sessions run,96
Volunteers who helped,14
Hours volunteers gave,"1,120"
Young people who answered the survey,92
Young people who said they feel more confident,71
`;

const SPENDING = `Budget line,Budget,Spent
Staff,"£18,000","£17,640"
Venue,"£4,200","£4,200"
Equipment,"£1,500","£1,185.50"
Food and travel,"£2,300","£2,412"
Total,"£26,000","£25,437.50"
`;

export async function exampleProject(): Promise<Project> {
	const open = async (name: string, text: string) =>
		(await openCsv(name, new TextEncoder().encode(text))).source;
	const activity = await open('activity-summary.csv', ACTIVITY);
	const delivery = await open('delivery-summary.csv', DELIVERY);
	const spending = await open('spending-summary.csv', SPENDING);

	const cell = (row: number, col: number) => ({ row: row - 1, col: col - 1 });
	const total = (
		id: string,
		label: string,
		measure: Measure,
		source: { id: string },
		row: number,
		col: number
	): Figure => ({
		id,
		label,
		kind: 'total',
		measure,
		sourceId: source.id,
		cells: [cell(row, col)]
	});
	const figures: Figure[] = [
		total('people', 'People supported', 'people', activity, 9, 2),
		total('new', 'New people', 'people', activity, 9, 3),
		total('attendances', 'Attendances', 'attendances', activity, 9, 4),
		{
			id: 'ages',
			label: 'People by age group',
			kind: 'breakdown',
			measure: 'people',
			sourceId: activity.id,
			cells: [4, 5, 6, 7, 8].map((row) => cell(row, 2))
		},
		total('sessions', 'Sessions run', 'activity', delivery, 2, 2),
		total('volunteers', 'Volunteers', 'volunteers', delivery, 3, 2),
		total('hours', 'Volunteer hours', 'hours', delivery, 4, 2),
		{
			id: 'value',
			label: 'Value of volunteer time',
			kind: 'value',
			measure: 'hours',
			sourceId: delivery.id,
			cells: [cell(4, 2)],
			rates: atLivingWage({ cells: [cell(4, 2)] }, delivery, new Map([['B4', '2025-04-01']])).rates
		},
		total('surveyed', 'Survey answers', 'people', delivery, 5, 2),
		total('confident', 'Feel more confident', 'people', delivery, 6, 2),
		{
			id: 'share',
			label: 'Share more confident',
			kind: 'share',
			partId: 'confident',
			wholeId: 'surveyed'
		},
		total('budget', 'Budget', 'money', spending, 6, 2),
		total('spent', 'Spent', 'money', spending, 6, 3),
		{ id: 'left', label: 'Left over', kind: 'difference', partId: 'budget', wholeId: 'spent' }
	];
	const answer = (text: string, ...ids: string[]): Answer => ({ text, figures: ids });

	return {
		...emptyProject(),
		organisation: 'Riverside Youth Project (invented)',
		name: 'After-school programme',
		period: 'April 2025 to March 2026',
		sources: [activity, delivery, spending],
		figures,
		reports: ['lottery-yearly-update', 'council-revenue-grant'],
		answers: {
			story: answer(
				'We ran {Sessions run} after-school sessions for {People supported} young people. Of these, {New people} had not been to the project before.'
			),
			people: answer('', 'people', 'ages'),
			new_people: answer('', 'new'),
			difference: answer(
				'We asked young people how they felt at the end of each term. {Survey answers} answered, and {Share more confident} of them said they feel more confident than when they joined.'
			),
			volunteers: answer('', 'volunteers'),
			volunteer_hours: answer('', 'hours'),
			volunteer_value: answer('', 'value'),
			spend: answer(
				'We spent {Spent} of our {Budget} budget. Food and travel cost a little more than planned, because more young people came each week.'
			),
			underspend: answer('We have {Left over} left.'),
			learning: answer(
				'Older teenagers came more often once sessions started at 6pm, so we moved two of our four weekly sessions.'
			)
		}
	};
}
