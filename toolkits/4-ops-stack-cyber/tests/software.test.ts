import { describe, expect, it } from 'vitest';
import {
	findDeadlines,
	findOddities,
	findOffers,
	findOverlaps,
	findSpareSeats,
	findSupportEnds,
	totalSpend,
} from '../src/lib/software';
import type { Tool } from '../src/lib/state';
import { describeDeadline, describeOverlap, describeSupportEnd } from '../src/lib/summary';

const TODAY = '2026-12-25';

function tool(name: string, rest: Partial<Tool> = {}): Tool {
	return {
		id: name,
		name,
		job: null,
		annualCost: null,
		seatsPaid: null,
		seatsUsed: null,
		renews: '',
		cancelBy: '',
		...rest,
	};
}

describe('findOverlaps', () => {
	it('finds tools bought for the same job, and puts them first', () => {
		const overlaps = findOverlaps([
			tool('Zoom'),
			tool('Microsoft 365'),
			tool('Mailchimp'),
			tool('Brevo'),
		]);
		expect(overlaps[0]!.job).toBe('newsletter');
		expect(describeOverlap(overlaps[0]!)).toBe(
			'Mailchimp and Brevo may do the same job: email newsletters. Do you need both?',
		);
	});

	it('finds a tool that another one usually includes', () => {
		const overlaps = findOverlaps([tool('Zoom'), tool('Microsoft 365')]);
		expect(overlaps).toHaveLength(1);
		expect(describeOverlap(overlaps[0]!)).toBe(
			'Microsoft 365 usually includes video meetings. Do you still need Zoom as well?',
		);
	});

	it('counts two plans of one product as one', () => {
		expect(findOverlaps([tool('Zoom Pro'), tool('Zoom Workplace')])).toEqual([]);
	});

	it('remembers what a tool is normally for when the charity uses it for something else', () => {
		const overlaps = findOverlaps([tool('Mailchimp', { job: 'crm' }), tool('Brevo')]);
		expect(overlaps.find(({ job }) => job === 'newsletter')?.included[0]?.name).toBe('Mailchimp');
	});

	it('does not treat file storage as email', () => {
		const jobs = findOverlaps([tool('Google Drive'), tool('Outlook')]).map(({ job }) => job);
		expect(jobs).not.toContain('email');
	});

	it('names a product once when only another tool overlaps with it', () => {
		const [overlap] = findOverlaps([tool('Zoom'), tool('Zoom'), tool('Microsoft 365')]);
		expect(describeOverlap(overlap!)).toBe(
			'Microsoft 365 usually includes video meetings. Do you still need Zoom as well?',
		);
	});

	it('says nothing about jobs a suite includes but the charity bought no tool for', () => {
		expect(findOverlaps([tool('Microsoft 365'), tool('Xero')])).toEqual([]);
	});

	it('believes the charity about what a tool is for', () => {
		expect(findOverlaps([tool('Mailchimp', { job: 'crm' }), tool('Beacon')])[0]!.job).toBe('crm');
	});

	it('ignores tools with no job or an unlisted job', () => {
		const other = [tool('Thing A', { job: 'other' }), tool('Thing B', { job: 'other' })];
		expect(findOverlaps([...other, tool('Unknown'), tool('Unknown 2')])).toEqual([]);
	});
});

describe('findDeadlines', () => {
	it('uses the last date to cancel while there is still time', () => {
		const [found] = findDeadlines(
			[tool('Zoom', { renews: '2027-02-28', cancelBy: '2027-01-31' })],
			TODAY,
		);
		expect(found).toMatchObject({ kind: 'cancel', days: 37 });
		expect(describeDeadline(found!)).toBe('Zoom: last day to cancel is 31 January 2027.');
	});

	it('counts today as the last day to cancel', () => {
		const [found] = findDeadlines([tool('Zoom', { renews: '2027-02-28', cancelBy: TODAY })], TODAY);
		expect(found).toMatchObject({ kind: 'cancel', days: 0 });
	});

	it('keeps a passed date to cancel when there is no renewal date', () => {
		const [found] = findDeadlines([tool('Zoom', { cancelBy: '2026-12-01' })], TODAY);
		expect(describeDeadline(found!)).toBe(
			'Zoom: the last date to cancel you entered, 1 December 2026, has passed.',
		);
	});

	it('does not let a mistaken date to cancel hide the renewal', () => {
		const entry = tool('Zoom', { renews: '2027-01-10', cancelBy: '2027-03-31' });
		expect(findDeadlines([entry], TODAY)[0]).toMatchObject({ kind: 'renew', date: '2027-01-10' });
		expect(findOddities(entry)).toHaveLength(1);
	});

	it('falls back to the renewal once it is too late to cancel', () => {
		const [found] = findDeadlines(
			[tool('Zoom', { renews: '2027-02-28', cancelBy: '2026-12-24' })],
			TODAY,
		);
		expect(found).toMatchObject({ kind: 'renew', date: '2027-02-28' });
	});

	it('includes the 90th day and passed dates, soonest first, and nothing later', () => {
		const found = findDeadlines(
			[
				tool('Later', { renews: '2027-03-26' }),
				tool('Edge', { renews: '2027-03-25' }),
				tool('Passed', { renews: '2026-12-01' }),
				tool('None'),
			],
			TODAY,
		);
		expect(found.map(({ tool: t, days }) => [t.name, days])).toEqual([
			['Passed', -24],
			['Edge', 90],
		]);
	});
});

it('works out spare seats and their share of the cost', () => {
	const found = findSpareSeats([
		tool('Slack', { seatsPaid: 10, seatsUsed: 7, annualCost: 1000 }),
		tool('Asana', { seatsPaid: 5, seatsUsed: 4 }),
		tool('Full', { seatsPaid: 5, seatsUsed: 5 }),
		tool('Over', { seatsPaid: 5, seatsUsed: 6 }),
		tool('Unknown', { seatsPaid: 5 }),
	]);
	expect(found.map(({ tool: t, spare, yearlyCost }) => [t.name, spare, yearlyCost])).toEqual([
		['Slack', 3, 300],
		['Asana', 1, null],
	]);
});

it('offers charity prices only for tools that cost money and have an offer', () => {
	const names = findOffers([
		tool('Survey Monkey', { annualCost: 300 }),
		tool('Slack'),
		tool('Canva', { annualCost: 0 }),
		tool('QuickBooks', { annualCost: 200 }),
		tool('Made-up tool', { annualCost: 10 }),
	]).map(({ tool: t }) => t.name);
	expect(names).toEqual(['Survey Monkey', 'Slack']);
});

it('keeps an unknown cost apart from a free tool', () => {
	expect(
		totalSpend([tool('A', { annualCost: 0 }), tool('B'), tool('C', { annualCost: 99.5 })]),
	).toEqual({
		total: 99.5,
		unknown: 1,
	});
});

it('finds software whose security updates have stopped or stop within a year', () => {
	const found = findSupportEnds(
		['Windows Server 2016', 'Windows 11 Pro', 'Office 2021', 'Office 2024', 'Office 365'].map(
			(name) => tool(name),
		),
		TODAY,
	);
	expect(found.map(({ tool: t, ended }) => [t.name, ended])).toEqual([
		['Office 2021', true],
		['Windows Server 2016', false],
	]);
});

describe('old Windows and Office, however they are typed', () => {
	const ended = (name: string) =>
		findSupportEnds([tool(name)], TODAY)
			.map(({ product }) => product.id)
			.sort();

	it.each([
		['Windows 7', 'windows-7'],
		['Windows 8', 'windows-8'],
		['Windows 8.1 Pro', 'windows-8.1'],
		['Windows10', 'windows-10'],
		['Win 10', 'windows-10'],
		['win10 pro', 'windows-10'],
		['Windows Pro 10', 'windows-10'],
		['Windows 10 and 11', 'windows-10'],
		['Windows 11/10', 'windows-10'],
		['Windows 11 and Windows 10', 'windows-10'],
		['Windows 11/Windows 10', 'windows-10'],
		['Dell Windows 10', 'windows-10'],
		['Lenovo ThinkPad Windows 10 Pro', 'windows-10'],
		['Refurbished Windows 10 laptops', 'windows-10'],
		['Volunteer Windows 10 laptops', 'windows-10'],
		['Reception Windows 7', 'windows-7'],
		['Operating system Windows 10', 'windows-10'],
		['Laptops with Windows 7', 'windows-7'],
		['Windows 7 (old laptops)', 'windows-7'],
		['WinXP', 'windows-xp'],
		['File server Windows Server 2012', 'windows-server-2012'],
		['Server 2012 R2', 'windows-server-2012'],
		['File server 2012', 'windows-server-2012'],
		['Windows Server 2008 R2', 'windows-server-2008'],
		['Exchange Server 2013', 'exchange-server-2013'],
		['MSOffice2010', 'office-2010'],
		['Office 2010', 'office-2010'],
		['Microsoft Office (2010)', 'office-2010'],
		['MS Publisher 2019', 'publisher'],
		['Licences for Windows 10', 'windows-10'],
		['5 x Microsoft licences for Windows 10 Pro', 'windows-10'],
		['Extended security updates for Windows 10', 'windows-10'],
		['Dell laptops, licences for Windows 10', 'windows-10'],
		['Annual support for Office 2016', 'office-2016'],
		['Support contract for Windows 10', 'windows-10'],
		['Technical support plan for Windows 7', 'windows-7'],
		['Product key for Office 2016', 'office-2016'],
		['Licence fee for Windows 10', 'windows-10'],
		['Licensing cost for Windows 10', 'windows-10'],
		['Head office 2016 licences', 'office-2016'],
		['Head Office 2016 Pro Plus', 'office-2016'],
		['Branch Office 2016', 'office-2016'],
		['Student Exchange Server 2019', 'exchange-server-2019'],
		['Head office Windows 10', 'windows-10'],
		['Head office: Office 2016', 'office-2016'],
		['Stock room Windows 7', 'windows-7'],
	])('flags %s', (name, id) => expect(ended(name)).toEqual([id]));

	it('flags each product in one entry', () => {
		expect(ended('Windows 10 and Office 2016')).toEqual(['office-2016', 'windows-10']);
		expect(ended('Windows 7 and 10')).toEqual(['windows-10', 'windows-7']);
	});

	it.each([
		'Windows 11 - 10 licences',
		'Windows Pro, 10 licences',
		'Windows, 7 PCs',
		'Windows Server 2022 (7 users)',
		'Winter 10 appeal',
		'Office 365',
		'Affinity Publisher',
		'Publisher licence for songs',
		'WPS Office 2019',
		'Office chairs 2021',
		'SQL Server 2012',
		'Norton 360 for Windows 10 users',
		'Norton 360 (5 licences) for Windows 10',
		'Norton licences for Windows 10',
		'Double glazed windows 10',
		'Head office 2016 lease',
		'Stock Exchange 2019',
		'Needle exchange 2019',
	])('says nothing about %s', (name) => expect(ended(name)).toEqual([]));
});

it('does not offer paid updates that have stopped', () => {
	const say = (name: string, today: string) =>
		describeSupportEnd(findSupportEnds([tool(name)], today)[0]!);
	const server = 'Windows Server 2012 R2';
	expect(say(server, '2026-10-13')).toContain('the paid updates, which run until 13 October 2026');
	expect(say(server, '2026-10-14')).toBe(
		'Windows Server 2012 R2: free security updates for Windows Server 2012 stopped on 10 October 2023, and paid ones stopped on 13 October 2026. Replace it, or keep it off the internet.',
	);
	expect(say('Office 2021', TODAY)).toContain('Replace it, or keep it off the internet.');
	expect(say('Windows Server 2016', TODAY)).toContain('Paid updates run until 8 January 2030.');
});

it('questions only numbers and dates that cannot be right', () => {
	expect(findOddities(tool('Zoom', { seatsPaid: 3, seatsUsed: 40 }))).toEqual([
		'40 seats in use but only 3 paid for. Check both numbers.',
	]);
	expect(
		findOddities(
			tool('Zoom', { seatsPaid: 3, seatsUsed: 3, renews: '2027-01-01', cancelBy: '2027-01-01' }),
		),
	).toEqual([]);
});
