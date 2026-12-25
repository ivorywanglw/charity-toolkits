/**
 * The published half of the rule matrix, for charities in England and Wales.
 *
 * `quote` is the Charity Commission's text under the Open Government Licence v3.0.
 * Everything else here is our own wording. A rule's layer follows CC3 section 1.1:
 * "must" is a legal or regulatory requirement, "should" is good practice that the
 * Commission expects. validate.ts fails the build if a quote or its label is wrong, or if
 * a "must" comes from guidance that does not define the word and no caution says so.
 *
 * The duty titles and one-line summaries started from trustee-guide (MIT, see
 * THIRD-PARTY-NOTICES.md).
 */
import type { Duty, Topic } from './types.js';

export const DUTIES: Duty[] = [
	{
		number: 1,
		title: 'Carry out your charity’s purposes for the public benefit',
		plain: 'Everything the charity does must serve the purposes in its governing document.',
		section: 'cc3#ensure-your-charity-is-carrying-out-its-purposes-for-the-public-benefit'
	},
	{
		number: 2,
		title: 'Comply with your governing document and the law',
		plain: 'Follow the charity’s own rules and every law that applies to it.',
		section: 'cc3#comply-with-your-charitys-governing-document-and-the-law'
	},
	{
		number: 3,
		title: 'Act in your charity’s best interests',
		plain: 'Decide what is best for the charity, and keep your own interests out of it.',
		section: 'cc3#act-in-your-charitys-best-interests'
	},
	{
		number: 4,
		title: 'Manage your charity’s resources responsibly',
		plain: 'Look after its money, property, people and data, and avoid undue risk.',
		section: 'cc3#manage-your-charitys-resources-responsibly'
	},
	{
		number: 5,
		title: 'Act with reasonable care and skill',
		plain: 'Use what you know, take advice when you need it and give the role enough time.',
		section: 'cc3#act-with-reasonable-care-and-skill'
	},
	{
		number: 6,
		title: 'Ensure your charity is accountable',
		plain: 'Report on time and be able to show that the charity is well run.',
		section: 'cc3#ensure-your-charity-is-accountable'
	}
];

/**
 * The eight principles of the 2025 Charity Governance Code. Names only: the Code is
 * "All rights reserved", so its wording and outcomes must not be copied here.
 */
export const GOVERNANCE_CODE = {
	title: 'Charity Governance Code',
	url: 'https://charitygovernancecode.org/',
	principles: [
		'Foundation',
		'Organisational purpose',
		'Leadership',
		'Ethics and culture',
		'Decision making',
		'Managing resources and risks',
		'Equity, diversity and inclusion',
		'Board effectiveness'
	]
} as const;

/** In the order that trustees seem to need them: the 2026 trustee survey found most wrong answers on paying trustees and financial controls. */
export const TOPICS: Topic[] = [
	{
		id: 'conflicts',
		title: 'Conflicts of interest',
		situations: [
			'A trustee’s employer, friend or relative could benefit',
			'A trustee also sits on another board we work with'
		],
		alsoCalled: ['nepotism', 'relative on the board', 'bias'],
		duty: 3,
		codePrinciples: [1],
		rules: [
			{
				id: 'declare-conflicts',
				layer: 'law',
				plain: 'Declare any conflict of interest or loyalty.',
				section: 'cc3#s6-3',
				quote: [
					'This means you and your co-trustees:',
					'should identify, and must declare conflicts of interest (or loyalty)'
				]
			},
			{
				id: 'neutralise-conflicts',
				layer: 'law',
				plain: 'Stop the conflict from affecting the decision.',
				section: 'cc3#s6-3',
				quote: [
					'This means you and your co-trustees:',
					'must prevent the conflict of interest (or loyalty) from affecting the decision'
				]
			},
			{
				id: 'register-of-interests',
				layer: 'good-practice',
				plain: 'Keep a register of interests. Update it when trustees join, and every year.',
				section: 'cc29#policy',
				quote: [
					'Your policy should:',
					'include a list of the information you will collect when new trustees join the charity, and annually, to keep your register updated. Ask about potential conflicts of interest before you appoint trustees. In some cases, it will be appropriate not to appoint a person likely to be affected by frequent or serious conflicts'
				]
			},
			{
				id: 'conflicts-policy',
				layer: 'good-practice',
				plain: 'Have a policy, so that every conflict of interest is handled the same way.',
				section: 'cc29#policy',
				quote: [
					'You should have a conflict of interest policy to help you:',
					'be consistent in how you manage conflicts'
				]
			}
		],
		boardDecides: [
			'What to do about gifts and hospitality',
			'How often trustees update the register'
		],
		usualDocuments: ['Conflicts of interest policy', 'Register of interests'],
		reviewEveryMonths: 12,
		reviewBasis: { section: 'cc29#policy', quote: 'and annually, to keep your register updated' }
	},
	{
		id: 'trustee-payments',
		title: 'Paying trustees and expenses',
		situations: ['We want to pay a trustee for work', 'A trustee is claiming expenses'],
		alsoCalled: ['salary', 'wages', 'fee', 'mileage', 'receipts'],
		duty: 3,
		codePrinciples: [4],
		rules: [
			{
				id: 'no-unauthorised-benefit',
				layer: 'law',
				plain:
					'Take no payment or benefit unless it is authorised and clearly in the charity’s interests. This includes people financially connected to you, such as a partner.',
				section: 'cc3#act-in-your-charitys-best-interests',
				quote: [
					'You must:',
					'not receive any benefit from the charity unless it is properly authorised and is clearly in the charity’s interests; this also includes anyone who is financially connected to you, such as a partner, dependent child or business partner'
				]
			},
			{
				id: 'pay-by-the-rules',
				layer: 'law',
				plain: 'Follow the legal rules before you pay a trustee or somebody connected to one.',
				section: 'cc3#s6-6',
				quote: [
					'If your charity is looking to pay a trustee or a connected person, you must follow the legal rules.'
				],
				caution:
					'CC3 section 6.6 gives three tests: the charity has legal authority to pay, paying is in its best interests, and the conflict is managed. Employing a trustee counts too.'
			},
			{
				id: 'written-agreement',
				layer: 'law',
				plain: 'Sign a written agreement before a trustee supplies goods or services for pay.',
				section: 'cc11-services#there-must-be-a-written-agreement',
				quote: [
					'Before you receive the goods or service, you must enter into a written agreement with the trustee or connected person.'
				],
				caution:
					'The guide, CC11, does not define “must”. This is one of its six conditions for paying under section 185 of the Charities Act 2011. Other rules apply if you use a power in your governing document.'
			},
			{
				id: 'jobs-for-trustees',
				layer: 'law',
				plain:
					'Get the Commission’s authority before you employ a trustee who resigns to take the job.',
				section: 'cc11-employment#formertrustee',
				quote: [
					'Unless your governing document contains a clear power, you must get authority from the Charity Commission where:',
					'the trustee has resigned as a trustee, or has agreed to resign, but after you offered them the job'
				],
				caution:
					'Resigning before the offer does not avoid this if the trustee helped to create the job, describe it or set its pay. You do not need it if your governing document clearly gives you this power. The guide, CC11, does not define “must”.'
			},
			{
				id: 'property-with-trustees',
				layer: 'law',
				plain:
					'Get the Commission’s permission before you sell or lease property to or from a trustee, somebody close to one, or an employee.',
				section: 'cc3#s7-5',
				quote: [
					'You must get permission from the Commission to sell or lease property to or from a trustee, someone closely connected to a trustee, or an employee of the charity.'
				]
			},
			{
				id: 'expenses-policy',
				layer: 'good-practice',
				plain: 'Have a policy on what trustees can claim, and how.',
				section: 'expenses#claiming-expenses',
				quote: [
					'Your charity should have a policy that sets out:',
					'what trustees can claim, and how'
				]
			}
		],
		boardDecides: ['Which claims need approval, and any limits', 'Who approves a claim'],
		usualDocuments: ['Trustee expenses policy'],
		reviewEveryMonths: 24
	},
	{
		id: 'money',
		title: 'Money and reserves',
		situations: [
			'One person can make payments alone',
			'We are not sure how much to keep in reserve'
		],
		alsoCalled: ['bank account', 'cheque', 'fraud', 'theft', 'stolen', 'controls', 'savings'],
		duty: 4,
		codePrinciples: [6, 3],
		rules: [
			{
				id: 'assets-for-purposes',
				layer: 'law',
				plain: 'Use the charity’s assets only for its purposes.',
				section: 'cc3#manage-your-charitys-resources-responsibly',
				quote: [
					'You and your co-trustees must:',
					'make sure the charity’s assets are only used to support or carry out its purposes'
				]
			},
			{
				id: 'keep-accounting-records',
				layer: 'law',
				plain: 'Keep accounting records for at least six years.',
				section: 'cc3#s5-2',
				quote: [
					'Trustees must arrange for accounting books and records (including cash books, invoices and receipts) to be kept for at least 6 years.'
				]
			},
			{
				id: 'two-people',
				layer: 'good-practice',
				plain: 'Involve more than one person in taking in and paying out money.',
				section: 'cc3#avoid-mistakes---do-not-rely-too-much-on-individuals',
				quote: [
					'All charities should have appropriate financial controls which ensure that more than one person is involved in receiving income and authorising expenditure.'
				]
			},
			{
				id: 'online-banking',
				layer: 'good-practice',
				plain:
					'Set up the bank account so that one person makes a payment and another approves it.',
				section: 'cc8#online-banking',
				quote: [
					'You should use a dual-authorisation system for your bank or building society accounts.'
				]
			},
			{
				id: 'budget',
				layer: 'good-practice',
				plain: 'Set a budget and check spending against it.',
				section: 'cc3#s7-4',
				quote: ['You should:', 'set a budget and keep track of it']
			},
			{
				id: 'reserves-policy',
				layer: 'good-practice',
				plain: 'Have a reserves policy that suits the charity.',
				section: 'cc3#s7-4',
				quote: ['You should:', 'have an appropriate reserves policy']
			}
		],
		boardDecides: [
			'How much to hold in reserve, and why',
			'Who can approve what, up to which amount'
		],
		usualDocuments: ['Financial controls policy', 'Reserves policy'],
		reviewEveryMonths: 12,
		reviewBasis: {
			section: 'cc8#reviewing-and-monitoring-your-internal-financial-controls',
			quote: 'Do this at least once a year and always:'
		}
	},
	{
		id: 'decisions',
		title: 'Making decisions together',
		situations: [
			'A trustee disagrees with a decision',
			'We need to decide something between meetings'
		],
		alsoCalled: ['vote', 'quorum', 'minutes', 'meeting', 'agm', 'email decision'],
		duty: 3,
		codePrinciples: [5],
		rules: [
			{
				id: 'act-jointly',
				layer: 'law',
				plain: 'Decide together, as a board.',
				section: 'cc3#avoid-mistakes---be-prepared-to-challenge-assumptions',
				quote: ['Trustees must act collectively (jointly).']
			},
			{
				id: 'be-informed',
				layer: 'law',
				plain: 'Get the information and advice you need before deciding.',
				section: 'cc3#s6-2',
				quote: [
					'When you and your co-trustees make decisions about your charity, you must:',
					'make sure you are sufficiently informed, taking any advice you need'
				]
			},
			{
				id: 'stand-by-decisions',
				layer: 'law',
				plain: 'Keep to a valid decision once it is made, even if you disagreed.',
				section: 'cc3#avoid-mistakes---be-prepared-to-challenge-assumptions',
				quote: [
					'once the trustees have made a decision, they must all comply with it, including any who disagree.'
				],
				caution:
					'You can ask for your disagreement to be minuted. If you think the decision breaks a duty, raise it with the chair or the other trustees, then with the Commission.'
			},
			{
				id: 'nobody-directs',
				layer: 'good-practice',
				plain: 'Let nobody direct the board or push a decision through.',
				section: 'cc3#avoid-mistakes---be-prepared-to-challenge-assumptions',
				quote: [
					'No one should be able to direct the trustees or drive decisions through without sufficient consideration.'
				]
			},
			{
				id: 'record-decisions',
				layer: 'good-practice',
				plain: 'Write down how you reached the bigger decisions.',
				section: 'cc3#s6-2',
				quote: [
					'You should record how you made more significant decisions in case you need to review or explain them in the future.'
				]
			}
		],
		boardDecides: [
			'How often to meet, beyond any minimum in the governing document',
			'What board papers look like and when they go out'
		],
		usualDocuments: ['Board meeting rules', 'Decision log'],
		reviewEveryMonths: 24
	},
	{
		id: 'joining-the-board',
		title: 'Who can be a trustee',
		situations: ['A new trustee is joining', 'A trustee is leaving or has stopped coming'],
		alsoCalled: [
			'resign',
			'remove',
			'eligibility',
			'bankrupt',
			'criminal record',
			'dbs',
			'induction',
			'recruit'
		],
		duty: 2,
		codePrinciples: [1, 8],
		rules: [
			{
				id: 'not-disqualified',
				layer: 'law',
				plain:
					'Do not act as a trustee if you are disqualified, unless the Commission has waived it.',
				section: 'cc3#disqualification',
				quote: [
					'You must not act as a trustee if you are disqualified under the Charities Act, unless your disqualification has been waived by the Commission.'
				]
			},
			{
				id: 'minimum-age',
				layer: 'law',
				plain: 'Be at least 18, or 16 for a charitable company or a CIO.',
				section: 'cc3#minimum-age',
				quote: [
					'You must be at least 16 years old to be a trustee of a charitable company or a charitable incorporated organisation (CIO), unless the charity’s governing document says you must be older. You must be at least 18 to be a trustee of any other type of charity.'
				]
			},
			{
				id: 'appointment-rules',
				layer: 'law',
				plain: 'Appoint trustees in the way the governing document says.',
				section: 'cc3#s3-2',
				quote: [
					'You must follow any rules in your governing document about:',
					'when, and how, new trustees are appointed'
				]
			},
			{
				id: 'help-new-trustees',
				layer: 'good-practice',
				plain: 'Think about how new trustees will learn the role and the charity’s work.',
				section: 'cc3#s3-3',
				quote: [
					'When charities recruit new trustees, they should think about:',
					'how to help new trustees to understand their responsibilities and the charity’s work'
				]
			},
			{
				id: 'papers-for-new-trustees',
				layer: 'good-practice',
				plain: 'Give every new trustee a copy of the governing document.',
				section: 'cc8#preparing-accounts-and-reports',
				quote: [
					'You should make sure that when new trustees are appointed, they are given copies of:',
					'your charity’s governing document'
				]
			}
		],
		boardDecides: ['How to recruit and induct trustees', 'Which skills the board needs next'],
		usualDocuments: ['Trustee recruitment and induction policy', 'Eligibility declaration'],
		reviewEveryMonths: 24
	},
	{
		id: 'serious-incidents',
		title: 'When something goes wrong',
		situations: [
			'Money is missing, or someone has been harmed',
			'We are not sure whether to report something'
		],
		alsoCalled: [
			'fraud',
			'theft',
			'stolen',
			'abuse',
			'police',
			'data breach',
			'whistleblowing',
			'fire'
		],
		duty: 6,
		codePrinciples: [],
		rules: [
			{
				id: 'report-serious-incidents',
				layer: 'good-practice',
				plain:
					'Report a serious incident to the Commission promptly, whatever the charity’s size. Treat this as required.',
				section: 'serious-incidents#declaration-in-the-annual-return',
				quote: [
					'As a matter of good practice, all charities, regardless of size or income, should report serious incidents to the Commission promptly.'
				],
				caution:
					'The word here is “should”, but CC3 section 8.3 says the Commission “requires charities to report serious incidents” and may treat a failure to report as mismanagement.'
			},
			{
				id: 'act-promptly',
				layer: 'good-practice',
				plain: 'Act quickly to limit the harm.',
				section: 'cc3#s8-3',
				quote: [
					'If something does go wrong, you should take prompt and appropriate action to:',
					'prevent or minimise any further loss or damage'
				]
			},
			{
				id: 'avoid-further-risk',
				layer: 'law',
				plain: 'Keep the charity out of undue risk while you deal with it.',
				section: 'cc3#s8-3',
				quote: [
					'Trustees must avoid exposing their charity to undue risk and should take reasonable steps to assess and manage risks to its activities, beneficiaries, property and reputation.'
				]
			}
		],
		boardDecides: [
			'Who reports an incident, and who stands in for them',
			'Who speaks to the press'
		],
		usualDocuments: ['Serious incident procedure'],
		reviewEveryMonths: 12
	},
	{
		id: 'safeguarding',
		title: 'Safeguarding',
		situations: [
			'We work with children or adults at risk',
			'Someone has raised a concern about a volunteer'
		],
		alsoCalled: ['dbs', 'background check', 'abuse', 'children', 'vulnerable'],
		duty: 4,
		codePrinciples: [4, 6],
		rules: [
			{
				id: 'manage-safeguarding-risk',
				layer: 'law',
				plain: 'Assess and manage safeguarding risks, whatever the charity does.',
				section: 'cc3#s7-1',
				quote: ['Charities must also assess and manage safeguarding risks.']
			},
			{
				id: 'safeguarding-policies',
				layer: 'law',
				plain: 'Make sure your safeguarding policies and practice are checked and fit for purpose.',
				section: 'safeguarding-full#checking-your-charitys-policies-procedures-and-practice',
				quote: [
					'Trustees must be assured that all policies, procedures and practice are checked and challenged to ensure they are fit for purpose.'
				]
			},
			{
				id: 'suitability-checks',
				layer: 'law',
				plain: 'Check that trustees, volunteers and staff are suitable for their roles.',
				section: 'safeguarding-full#get-checks-on-trustees-staff-and-volunteers',
				quote: [
					'You must make sure that trustees, staff and volunteers are suitable and legally able to act in their positions.'
				],
				caution:
					'This does not mean a DBS check for everyone. The role decides which check is allowed.'
			},
			{
				id: 'review-roles-with-children',
				layer: 'good-practice',
				plain:
					'Review the DBS checks for people who work with children often or overnight, even when supervised.',
				section: 'safeguarding-full#dbs-change-that-came-into-effect-in-2026',
				quote: [
					'Trustees should ensure their charity reviews affected roles and updates DBS checking arrangements where necessary.'
				],
				caution:
					'Since 1 September 2026, supervised work with children can count as regulated activity too.'
			},
			{
				id: 'report-concerns',
				layer: 'good-practice',
				plain:
					'Report abuse, or an allegation of it, to every agency and regulator that requires it.',
				section: 'safeguarding-full#handle-and-report-incidents-and-concerns',
				quote: [
					'If you have an incident or allegation of abuse you should:',
					'report it to all relevant agencies and regulators when required'
				]
			}
		],
		boardDecides: ['Who leads on safeguarding for the board', 'What training each role gets'],
		usualDocuments: ['Safeguarding policy'],
		reviewEveryMonths: 12,
		reviewBasis: {
			section: 'safeguarding-full#policies-procedures-and-practices-you-need-to-have',
			quote: 'reviewed as necessary, always following a serious incident and at least once a year'
		}
	},
	{
		id: 'delegation',
		title: 'Roles and delegation',
		situations: [
			'We want staff or a committee to decide things',
			'The chair is making decisions alone'
		],
		alsoCalled: ['committee', 'chair', 'chief executive', 'authority'],
		duty: 6,
		codePrinciples: [5, 3],
		rules: [
			{
				id: 'oversee-delegation',
				layer: 'law',
				plain: 'You can delegate tasks. You must still be able to check they are done properly.',
				section: 'cc3#s9-3',
				quote: [
					'But you and your co-trustees must be able to ensure that delegated authority is being properly exercised, through appropriate monitoring and reporting procedures'
				]
			},
			{
				id: 'written-limits',
				layer: 'good-practice',
				plain: 'Put the limits of delegated authority in writing.',
				section: 'cc3#s9-3',
				quote: [
					'You and your co-trustees should set out in writing the limits of any delegated authority.'
				]
			},
			{
				id: 'keep-high-risk',
				layer: 'good-practice',
				plain: 'Keep high-risk and unusual decisions with the board.',
				section: 'cc3#s9-3',
				quote: ['High risk and unusual decisions should not be delegated.']
			}
		],
		boardDecides: [
			'Which decisions only the board can make',
			'What the chair, committees and staff can decide alone'
		],
		usualDocuments: ['Scheme of delegation'],
		reviewEveryMonths: 24
	},
	{
		id: 'governing-document',
		title: 'Your governing document',
		situations: [
			'We want to change our constitution',
			'We are not sure how many trustees must be at a meeting'
		],
		alsoCalled: ['constitution', 'articles', 'quorum', 'agm', 'amend', 'rules'],
		duty: 2,
		codePrinciples: [1],
		rules: [
			{
				id: 'follow-governing-document',
				layer: 'law',
				plain:
					'Follow the governing document. It is the charity’s own rulebook, but keeping to it is a legal duty.',
				section: 'cc3#s5-1',
				quote: [
					'You and your co-trustees must make sure that the charity complies with the governing document'
				]
			},
			{
				id: 'amend-correctly',
				layer: 'law',
				plain: 'Use the correct procedure to change it.',
				section: 'cc3#s5-1',
				quote: [
					'You must follow the correct procedures to amend them, and it’s important to word any changes correctly.'
				]
			},
			{
				id: 'permission-to-change-objects',
				layer: 'law',
				plain:
					'Most charities need the Commission’s permission before they change their objects, the part that states their purposes.',
				section: 'cc3#s4-4',
				quote: [
					'Most charities must obtain permission from the Commission before changing their objects.'
				]
			},
			{
				id: 'own-copy',
				layer: 'good-practice',
				plain: 'Every trustee has an up-to-date copy and uses it.',
				section: 'cc3#s5-1',
				quote: [
					'Every trustee should have an up to date copy of their charity’s governing document and regularly refer to it.'
				]
			}
		],
		boardDecides: ['When to review the document', 'Which changes to propose'],
		usualDocuments: ['Constitution, trust deed or articles'],
		reviewEveryMonths: 36
	},
	{
		id: 'purposes',
		title: 'Purposes and public benefit',
		situations: ['We want to start a new project', 'A funder wants us to do something different'],
		alsoCalled: ['objects', 'aims', 'mission', 'charitable'],
		duty: 1,
		codePrinciples: [2],
		rules: [
			{
				id: 'purposes-only',
				layer: 'law',
				plain: 'Everything the charity does must serve its purposes, and no other purpose.',
				section: 'cc3#ensure-your-charity-is-carrying-out-its-purposes-for-the-public-benefit',
				quote: [
					'You and your co-trustees must make sure that the charity is carrying out the purposes for which it is set up, and no other purpose.'
				]
			},
			{
				id: 'public-benefit-guidance',
				layer: 'law',
				plain:
					'Take the Commission’s public benefit guidance into account when a decision touches on it.',
				section: 'cc3#s4-2',
				quote: [
					'Trustees must have regard to the Commission’s public benefit guidance PB1, PB2 and PB3 when making decisions they are relevant to.'
				]
			},
			{
				id: 'review-achievements',
				layer: 'good-practice',
				plain: 'Look back regularly at what the charity achieves and how well its work does it.',
				section: 'cc3#s4-3',
				quote: [
					'You and your co-trustees should periodically review what the charity is achieving, and how effective the charity’s activities are.'
				]
			}
		],
		boardDecides: [
			'Which activities best serve the purposes',
			'How to measure the difference the charity makes'
		],
		usualDocuments: ['Strategy or annual plan'],
		reviewEveryMonths: 12
	},
	{
		id: 'risk',
		title: 'Risk',
		situations: ['We have never written down our risks', 'We are about to sign a big contract'],
		alsoCalled: ['insurance', 'contract', 'hazard'],
		duty: 4,
		codePrinciples: [6],
		rules: [
			{
				id: 'no-undue-risk',
				layer: 'law',
				plain: 'Do not expose the charity’s assets, beneficiaries or reputation to undue risk.',
				section: 'cc3#manage-your-charitys-resources-responsibly',
				quote: [
					'You and your co-trustees must:',
					'avoid exposing the charity’s assets, beneficiaries or reputation to undue risk'
				]
			},
			{
				id: 'risk-register',
				layer: 'good-practice',
				plain:
					'List the risks to the charity’s money, say how each is managed, and review the list.',
				section: 'finances#managing-risks-you-have-identified',
				quote: [
					'Your charity should keep a list of the risks and how they are managed, reviewing it regularly to make sure it is up to date.'
				]
			}
		],
		boardDecides: ['How much risk to accept in return for what benefit', 'Who owns each risk'],
		usualDocuments: ['Risk register', 'Risk policy'],
		reviewEveryMonths: 12,
		reviewBasis: {
			section: 'cc26#stage-5-periodic-monitoring-and-assessment',
			quote:
				'Annual monitoring by trustees supplemented by interim reports is likely to be sufficient for most charities where operating conditions are stable.'
		}
	},
	{
		id: 'data-and-cyber',
		title: 'Data and cyber security',
		situations: ['We hold personal data about people we help', 'Someone clicked a suspicious link'],
		alsoCalled: ['gdpr', 'data breach', 'privacy', 'hacked', 'phishing', 'password'],
		duty: 4,
		codePrinciples: [6],
		rules: [
			{
				id: 'other-laws',
				layer: 'law',
				plain: 'Comply with the other laws that apply, including data protection law.',
				section: 'cc3#comply-with-your-charitys-governing-document-and-the-law',
				quote: [
					'You and your co-trustees must:',
					'comply with charity law requirements and other laws that apply to your charity'
				],
				caution:
					'CC3 section 5.3 names data protection among the laws that apply to all charities. The Information Commissioner’s Office sets out the detail.'
			},
			{
				id: 'cyber-steps',
				layer: 'law',
				plain:
					'Take reasonable steps against cyber crime. You can hand over the work, not the duty.',
				section: 'cyber#why-your-charity-is-at-risk-from-cyber-crime',
				quote: [
					'You and your fellow trustees must manage your charity’s resources responsibly by, for example:',
					'taking reasonable steps to protect your charity from cyber crime'
				],
				caution:
					'The legal duty is to manage resources responsibly. The Commission gives this as an example of how.'
			},
			{
				id: 'cyber-plan',
				layer: 'good-practice',
				plain: 'Have a plan for responding to a cyber attack.',
				section: 'cyber#howtorespond',
				quote: ['You should plan how your charity will respond to a cyber attack.']
			}
		],
		boardDecides: ['Who looks after IT and data', 'What training people do, and how often'],
		usualDocuments: ['Data protection policy', 'Cyber incident plan'],
		reviewEveryMonths: 12
	},
	{
		id: 'people',
		title: 'Staff and volunteers',
		situations: ['We are taking on our first employee', 'A volunteer’s role is unclear'],
		alsoCalled: ['employ', 'hire', 'contract', 'payroll', 'equality', 'health and safety'],
		duty: 4,
		codePrinciples: [3, 7],
		rules: [
			{
				id: 'employment-law',
				layer: 'law',
				plain: 'Follow employment, pension, equality and health and safety law.',
				section: 'cc3#s7-6',
				quote: [
					'You must ensure that:',
					'the charity complies with relevant law including employment, pension, equality and health and safety law'
				]
			},
			{
				id: 'clear-roles',
				layer: 'good-practice',
				plain: 'Give staff and volunteers clear role descriptions.',
				section: 'cc3#s7-6',
				quote: [
					'You should ensure that:',
					'people are clear about what they are supposed to do, through appropriate job descriptions for staff or role descriptions for volunteers'
				]
			}
		],
		boardDecides: ['What support and training volunteers get', 'Which inclusion aims to set'],
		usualDocuments: ['Volunteer policy', 'Equality, diversity and inclusion policy'],
		reviewEveryMonths: 24
	},
	{
		id: 'raising-money',
		title: 'Raising money',
		situations: [
			'We want to try a new way of raising money',
			'We have been offered a gift we are unsure about'
		],
		alsoCalled: ['fundraising', 'donation', 'grant', 'lottery', 'raffle', 'trading'],
		duty: 4,
		codePrinciples: [4, 6],
		rules: [
			{
				id: 'state-registered',
				layer: 'law',
				plain:
					'Say that you are a registered charity on fundraising and many financial documents, including emails and websites.',
				section: 'cc3#s5-2',
				quote: [
					'A registered charity with an income over £10,000 in its last financial year must state that it’s a registered charity on any fundraising documents and on many of its financial documents, including cheques, invoices and receipts.'
				],
				condition: 'income-over-10k'
			},
			{
				id: 'fundraising-law',
				layer: 'law',
				plain: 'Follow the law on whatever way you raise money.',
				section: 'cc3#comply-with-your-charitys-governing-document-and-the-law',
				quote: [
					'You and your co-trustees must:',
					'comply with charity law requirements and other laws that apply to your charity'
				],
				caution:
					'Lotteries, street collections, trading and marketing messages each have rules of their own.'
			},
			{
				id: 'check-income',
				layer: 'good-practice',
				plain:
					'If you already raise money, check that it is on target, within the law and not too risky.',
				section: 'cc3#s7-3',
				quote: [
					'you and your co-trustees should ensure that its income generation is on target, complies with the law and is not exposing the charity to undue risk.'
				]
			}
		],
		boardDecides: ['Which ways of raising money to use', 'Which gifts or partners to turn down'],
		usualDocuments: ['Fundraising policy'],
		reviewEveryMonths: 24
	},
	{
		id: 'reporting',
		title: 'Accounts and the register',
		situations: [
			'Our accounts or annual return are due',
			'Our entry on the register is out of date'
		],
		alsoCalled: ['deadline', 'audit', 'independent examination', 'accountant', 'register', 'late'],
		duty: 6,
		codePrinciples: [6, 4],
		rules: [
			{
				id: 'produce-accounts',
				layer: 'law',
				plain: 'Produce accounts and give a copy of the latest to anyone who asks.',
				section: 'cc3#s9-1',
				quote: [
					'All charities must produce accounts and provide a copy of the most recent to anyone who asks.'
				]
			},
			{
				id: 'update-register',
				layer: 'law',
				plain: 'Tell the Commission when trustees or the governing document change.',
				section: 'cc3#s5-2',
				quote: [
					'All registered charities:',
					'must inform the Commission of any changes to the information on the register of charities, including trustee details and changes to the governing document'
				],
				condition: 'registered'
			},
			{
				id: 'annual-return',
				layer: 'law',
				plain: 'File an annual return every year.',
				section: 'cc3#s9-1',
				quote: [
					'Registered charities with:',
					'income above £10,000, and all CIOs, must prepare and file an annual return form'
				],
				condition: 'income-over-10k-or-cio'
			},
			{
				id: 'file-accounts',
				layer: 'law',
				plain: 'File the trustees’ annual report and accounts with the return.',
				section: 'cc3#s9-1',
				quote: [
					'Registered charities with:',
					'income above £25,000, and all CIOs, must also file copies of their trustees’ annual report and accounts'
				],
				condition: 'income-over-25k-or-cio'
			},
			{
				id: 'annual-return-deadline',
				layer: 'law',
				plain: 'Send it within 10 months of the end of the financial year.',
				section: 'annual-return#when-to-submit-your-annual-return',
				quote: [
					'You must submit your annual return within 10 months of the end of your financial year.'
				],
				condition: 'income-over-10k-or-cio',
				caution:
					'The legal deadline is in sections 163 and 169 of the Charities Act 2011. The Commission can allow longer, so ask before the date passes.'
			},
			{
				id: 'small-annual-update',
				layer: 'good-practice',
				plain: 'Send the annual update, the shorter parts of the annual return, every year.',
				section: 'cc3#s9-1',
				quote: [
					'income up to £10,000 should complete the relevant sections of the annual return, which include updates to trustees'
				],
				condition: 'income-up-to-10k',
				caution:
					'CC3 section 5.2 says every registered charity “must” send this. Section 169 of the Charities Act 2011 does not require a return at this income unless the charity is a CIO. Send it anyway, because the Commission expects it.'
			},
			{
				id: 'show-compliance',
				layer: 'good-practice',
				plain: 'Be able to show that the charity follows the law and is well run.',
				section: 'cc3#s9-2',
				quote: [
					'should be able to demonstrate that it is legally compliant, well run and effective in carrying out its purposes.'
				]
			}
		],
		boardDecides: ['Who prepares and files each report', 'When the board signs the accounts off'],
		usualDocuments: ['Reporting calendar'],
		reviewEveryMonths: 12
	},
	{
		id: 'skill-and-advice',
		title: 'Time, skill and advice',
		situations: [
			'Nobody on the board knows about this',
			'A trustee has not been reading the papers'
		],
		alsoCalled: ['training', 'lawyer', 'solicitor', 'skills'],
		duty: 5,
		codePrinciples: [8],
		rules: [
			{
				id: 'care-and-skill',
				layer: 'law',
				plain: 'Use reasonable care and skill, including what you know from your own work.',
				section: 'cc3#act-with-reasonable-care-and-skill',
				quote: [
					'As someone responsible for governing a charity, you:',
					'must use reasonable care and skill, making use of your skills and experience and taking appropriate advice when necessary'
				]
			},
			{
				id: 'give-time',
				layer: 'good-practice',
				plain: 'Prepare for meetings, turn up and take part.',
				section: 'cc3#act-with-reasonable-care-and-skill',
				quote: [
					'As someone responsible for governing a charity, you:',
					'should give enough time, thought and energy to your role, for example by preparing for, attending and actively participating in all trustees’ meetings'
				]
			},
			{
				id: 'recognise-advice',
				layer: 'good-practice',
				plain: 'Notice when you need outside advice, above all when money or property is at risk.',
				section: 'cc3#s8-2',
				quote: ['Trustees should recognise and acknowledge when they need advice.']
			}
		],
		boardDecides: ['What training trustees do', 'When and how the board reviews its own work'],
		usualDocuments: ['Trustee role description', 'Skills audit'],
		reviewEveryMonths: 24
	},
	{
		id: 'campaigning',
		title: 'Campaigning and politics',
		situations: [
			'We want to speak out about a policy',
			'A politician wants to visit us before an election'
		],
		alsoCalled: ['election', 'lobbying', 'protest', 'politician', 'social media'],
		duty: 1,
		codePrinciples: [2, 6],
		rules: [
			{
				id: 'campaign-for-purposes',
				layer: 'law',
				plain: 'Campaign politically only to support the charity’s purposes.',
				section: 'cc9#s1-1',
				quote: [
					'political campaigning, or political activity, as defined in this guidance, must be undertaken by a charity only in the context of supporting the delivery of its charitable purposes.'
				]
			},
			{
				id: 'campaign-within-the-rules',
				layer: 'law',
				plain: 'Check that the governing document does not rule it out.',
				section: 'cc3#comply-with-your-charitys-governing-document-and-the-law',
				quote: [
					'You and your co-trustees must:',
					'make sure that the charity complies with its governing document'
				]
			},
			{
				id: 'no-party-support',
				layer: 'law',
				plain: 'Give no support or money to a political party, candidate or politician.',
				section: 'cc9#s1-1',
				quote: [
					'A charity must not give support or funding to a political party, nor to a candidate or politician.'
				]
			},
			{
				id: 'advertising-code',
				layer: 'good-practice',
				plain: 'Follow the advertising code if your campaign uses adverts.',
				section: 'cc9#s1-1',
				quote: [
					'Where applicable they should also comply with the Code of the Advertising Standards Authority'
				]
			}
		],
		boardDecides: ['Whether to campaign, and on what', 'Who can speak for the charity'],
		usualDocuments: ['Campaigning or social media policy'],
		reviewEveryMonths: 24
	}
];

export const topicById = new Map(TOPICS.map((topic) => [topic.id, topic]));
