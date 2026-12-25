/** Our wording throughout. Each line names the guidance it rests on. */

export type Role = 'trustee' | 'chair' | 'treasurer';

interface Line {
	text: string;
	section: string;
}

export const ROLES: Record<Role, { label: string; heading: string | null; lines: Line[] }> = {
	trustee: { label: 'Trustee', heading: null, lines: [] },
	chair: {
		label: 'Chair',
		heading: 'As chair, you usually also',
		lines: [
			{ text: 'plan and run board meetings, and see that they are recorded', section: 'cc3#s12-2' },
			{ text: 'lead on trustees meeting their duties', section: 'cc3#s12-2' },
			{ text: 'link the board with staff', section: 'cc3#s12-2' }
		]
	},
	treasurer: {
		label: 'Treasurer',
		heading: 'As treasurer, you usually also',
		lines: [
			{ text: 'see that proper accounts are kept', section: 'cc3#s12-1' },
			{ text: 'review how the money is going and tell the board', section: 'cc3#s12-1' },
			{ text: 'check that financial controls work', section: 'cc3#s12-1' }
		]
	}
};

/** Adapted from trustee-guide's 90-day checklist (MIT, see THIRD-PARTY-NOTICES.md). */
export const FIRST_STEPS: Line[] = [
	{
		text: 'Check that you are eligible and sign the eligibility declaration',
		section: 'cc3#before-you-start---make-sure-you-are-eligible-to-be-a-charity-trustee'
	},
	{
		text: 'Read the governing document',
		section: 'welcome#understand-your-charitys-purposes'
	},
	{
		text: 'Declare any interests that could conflict with the role',
		section: 'conflicts#declare-conflicts-of-interest-step-1'
	},
	{
		text: 'Read the latest accounts and budget, and ask how payments are approved',
		section: 'welcome#find-out-how-your-charity-works'
	},
	{
		text: 'Read the safeguarding policy and learn how to raise a concern',
		section: 'safeguarding#have-suitable-policies-and-practices-in-place'
	},
	{
		text: 'Check that the Commission’s register shows you as a trustee',
		section: 'welcome#what-charities-need-to-send-us'
	}
];
