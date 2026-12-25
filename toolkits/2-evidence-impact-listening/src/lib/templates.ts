/**
 * The questions funders ask, in our own words, with a link to what each funder publishes.
 * Two questions with the same topic share one answer, so it is written once.
 */

export interface Question {
	id: string;
	/** Shared answers are stored by topic. A topic used once belongs to that report alone. */
	topic: string;
	prompt: string;
	hint?: string;
	/** Character limit in the funder's form, if it has one. */
	limit?: number;
}

export interface Template {
	id: string;
	name: string;
	about: string;
	/** Where the questions come from. Null for a person's own form. */
	basis: { title: string; url: string; checked: string } | null;
	questions: Question[];
}

export const TOPICS: Record<string, string> = {
	story: 'What the funding helped you do',
	people: 'How many people you reached',
	new_people: 'How many people were new',
	who: 'Who took part',
	volunteers: 'How many volunteers helped',
	volunteer_hours: 'Volunteer hours',
	difference: 'The difference you made',
	community: 'How your community was involved',
	learning: 'What you learned',
	challenges: 'What was difficult',
	changes: 'What you will change',
	spend: 'What you spent',
	underspend: 'Money left over',
	other_funding: 'Other funding this helped you get',
	case_study: 'An example of the difference you made',
	feedback: 'Feedback for the funder',
	more: 'Anything else'
};

export const TEMPLATES: Template[] = [
	{
		id: 'lottery-yearly-update',
		name: 'National Lottery Community Fund yearly update',
		about: 'Seven open questions. The Fund says you do not have to answer every one.',
		basis: {
			title: 'What we usually like to know in a progress update',
			url: 'https://www.tnlcommunityfund.org.uk/funding/funding-support/managing-your-funding/reporting-progress/what-we-usually-like-to-know-in-a-progress-update',
			checked: '2026-12-25'
		},
		questions: [
			{
				id: 'story',
				topic: 'story',
				prompt: 'What did the funding help you do this year?',
				hint: 'Use your own words, or the words of people you support.'
			},
			{
				id: 'community',
				topic: 'community',
				prompt: 'How has your community been involved?',
				hint: 'For example, how people changed the way you work, or how you joined up with others nearby.'
			},
			{
				id: 'difference',
				topic: 'difference',
				prompt: 'What difference are you making, and how do you know?',
				hint: 'The Fund asks for numbers and stories.'
			},
			{
				id: 'learning',
				topic: 'learning',
				prompt: 'What have you learned?',
				hint: 'Include what went well, what did not, and anything you did not expect.'
			},
			{
				id: 'changes',
				topic: 'changes',
				prompt: 'What are you changing as a result, and what are your plans for next year?'
			},
			{
				id: 'spend',
				topic: 'spend',
				prompt: 'What did you spend, against your budget?',
				hint: 'Give the budget, the amount spent and the difference. Keep running costs and one-off purchases separate.'
			},
			{
				id: 'final',
				topic: 'more',
				prompt: 'If this is your last update, is there anything else to share?',
				hint: 'Mention any money left over, and talk to your funding officer about it.'
			}
		]
	},
	{
		id: 'council-revenue-grant',
		name: 'Council revenue grant monitoring',
		about:
			'Mostly counts. Based on the example questions Nottinghamshire County Council publishes.',
		basis: {
			title: 'Revenue Fund: examples of monitoring questions',
			url: 'https://www.nottinghamshire.gov.uk/media/5081013/revenue-fund-examples-of-monitoring-questions-general.pdf',
			checked: '2026-12-25'
		},
		questions: [
			{
				id: 'people',
				topic: 'people',
				prompt: 'How many people benefited directly?',
				hint: 'Count each person once.'
			},
			{
				id: 'new-people',
				topic: 'new_people',
				prompt: 'How many of those people were new to the project?'
			},
			{
				id: 'volunteers',
				topic: 'volunteers',
				prompt: 'How many volunteers helped to deliver the project?',
				hint: 'Include trustees and people who helped for a short time.'
			},
			{
				id: 'volunteer-hours',
				topic: 'volunteer_hours',
				prompt: 'About how many hours did volunteers give?'
			},
			{
				id: 'new-volunteers',
				topic: 'new_volunteers',
				prompt: 'How many new volunteers did you recruit?'
			},
			{
				id: 'volunteer-progress',
				topic: 'volunteer_progress',
				prompt: 'How many volunteers moved on to paid work, study or another goal?'
			},
			{
				id: 'volunteer-value',
				topic: 'volunteer_value',
				prompt: 'What was the volunteers’ time worth?'
			},
			{
				id: 'underspend',
				topic: 'underspend',
				prompt: 'Have you spent the whole grant? If not, how much is left, and why?'
			},
			{
				id: 'other-funding',
				topic: 'other_funding',
				prompt: 'Did this grant help you get other funding? List each source and amount.'
			},
			{
				id: 'case-study',
				topic: 'case_study',
				prompt: 'Give a short example of the difference you made.',
				hint: 'Leave out names and anything else that could point to one person.'
			},
			{ id: 'more', topic: 'more', prompt: 'Is there anything else you want to tell us?' }
		]
	},
	{
		id: 'small-grant-end',
		name: 'Small grant end-of-project report',
		about: 'Short. Based on what Sported asks small sports groups to report.',
		basis: {
			title: 'Sported: grant reporting requirements',
			url: 'https://sported.org.uk/wp-content/uploads/2026/02/Grant-Reporting-Requirements.pdf',
			checked: '2026-12-25'
		},
		questions: [
			{ id: 'story', topic: 'story', prompt: 'Briefly, what did you use the grant for?' },
			{ id: 'spend', topic: 'spend', prompt: 'How was the money spent?' },
			{ id: 'people', topic: 'people', prompt: 'How many people did the project reach in total?' },
			{
				id: 'new-people',
				topic: 'new_people',
				prompt: 'How many new people took part because of the grant?'
			},
			{
				id: 'challenges',
				topic: 'challenges',
				prompt: 'What was difficult, in the project or in applying?'
			},
			{
				id: 'feedback',
				topic: 'feedback',
				prompt: 'What worked well in the grant process, and what could be better?'
			}
		]
	}
];

/** Turns a pasted list of questions into a template. Each line is one question. */
export function templateFromLines(name: string, lines: string): Template {
	const id = `own-${crypto.randomUUID()}`;
	const questions = lines
		.split('\n')
		.map((line) => line.replace(/^\s*(?:(?:q(?:uestion)?\s*)?\d+[.):]|[-•*])\s*/i, '').trim())
		.filter(Boolean)
		.map((prompt, i) => ({ id: `q${i + 1}`, topic: `${id}/q${i + 1}`, prompt }));
	return { id, name: name.trim(), about: 'Your own form.', basis: null, questions };
}
