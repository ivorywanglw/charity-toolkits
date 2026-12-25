// Rule-based comparison of two charities for the Partners view.
// Every criterion is 0, 0.5, 1 or not assessed, and the weights are fixed. The result is a
// prompt for a conversation, not a prediction that a partnership would work.

import { findTerms } from '../matching/terms.ts';

export type Level = 0 | 0.5 | 1;
export type CriterionKey = 'mission' | 'beneficiaries' | 'geography' | 'complementarity' | 'need';

export interface Criterion {
	key: CriterionKey;
	label: string;
	weight: number;
	/** Null when the data cannot support a level. */
	value: Level | null;
	reason: string;
}

export const CRITERIA: { key: CriterionKey; label: string; weight: number }[] = [
	{ key: 'mission', label: 'Mission alignment', weight: 0.2 },
	{ key: 'beneficiaries', label: 'Beneficiary overlap', weight: 0.2 },
	{ key: 'geography', label: 'Geographic alignment', weight: 0.2 },
	{ key: 'complementarity', label: 'Service complementarity', weight: 0.3 },
	{ key: 'need', label: 'Community needs alignment', weight: 0.1 }
];

// Terms are whole words; a trailing * marks a stem. See matching/terms.ts.
export const SERVICES: Record<string, { label: string; words: string[] }> = {
	mental_health: {
		label: 'Mental health',
		words: ['mental health', 'wellbeing', 'counsell*', 'emotional support', 'anxiety', 'depression']
	},
	employment: {
		label: 'Employment support',
		words: ['employment', 'employability', 'job', 'career', 'skills training', 'into work']
	},
	housing: {
		label: 'Housing support',
		words: ['housing', 'homeless*', 'tenancy', 'tenancies', 'accommodation', 'rough sleep*']
	},
	debt: { label: 'Debt advice', words: ['debt', 'money advice', 'welfare rights'] },
	food: {
		label: 'Food provision',
		words: ['food', 'meal', 'hunger', 'foodbank', 'pantry', 'pantries']
	},
	financial: {
		label: 'Financial advice',
		words: [
			'financial advice',
			'financial support',
			'financial inclusion',
			'benefits advice',
			'budgeting',
			'money management'
		]
	},
	elderly: {
		label: 'Elderly care',
		words: ['older people', 'elderly', 'later life', 'dementia', 'pensioner']
	},
	transport: { label: 'Community transport', words: ['transport', 'dial a ride'] },
	disability: {
		label: 'Disability support',
		words: ['disab*', 'special needs', 'special educational needs', 'learning difficult*']
	},
	sport: {
		label: 'Sports activities',
		words: ['sport', 'sporting', 'football', 'physical activity', 'exercise', 'fitness']
	},
	digital: {
		label: 'Digital inclusion',
		words: ['digital inclusion', 'digital skills', 'computer', 'online skills', 'it skills']
	},
	library: {
		label: 'Libraries',
		words: ['library', 'libraries', 'reading group', 'reading scheme', 'book club']
	},
	refugee: { label: 'Refugee support', words: ['refugee', 'asylum', 'migrant'] },
	language: {
		label: 'Language education',
		words: ['english language', 'esol', 'language class', 'language lesson', 'literacy']
	},
	youth: { label: 'Youth services', words: ['young people', 'youth', 'teenage*', 'adolescent'] },
	community_centre: {
		label: 'Community centres',
		words: ['community centre', 'community hall', 'community space', 'village hall']
	},
	childcare: {
		label: 'Childcare',
		words: ['childcare', 'nursery', 'nurseries', 'pre school', 'preschool', 'creche']
	}
};

// A short hand-written table, not evidence that these pairs work together well.
export const COMPLEMENTS: { a: string; b: string; collaboration: string }[] = [
	{ a: 'mental_health', b: 'employment', collaboration: 'Wellbeing & employability' },
	{ a: 'housing', b: 'debt', collaboration: 'Housing stability' },
	{ a: 'food', b: 'financial', collaboration: 'Poverty reduction' },
	{ a: 'food', b: 'debt', collaboration: 'Poverty reduction' },
	{ a: 'elderly', b: 'transport', collaboration: 'Accessible care' },
	{ a: 'disability', b: 'sport', collaboration: 'Inclusive recreation' },
	{ a: 'digital', b: 'library', collaboration: 'Digital skills workshops' },
	{ a: 'refugee', b: 'language', collaboration: 'Community integration' },
	{ a: 'youth', b: 'community_centre', collaboration: 'Shared programme delivery' },
	{ a: 'employment', b: 'childcare', collaboration: 'Employment accessibility' },
	{ a: 'youth', b: 'mental_health', collaboration: 'Youth wellbeing' },
	{ a: 'housing', b: 'mental_health', collaboration: 'Sustained tenancies' }
];

export const BENEFICIARIES: Record<string, string[]> = {
	'Young people': ['young people', 'youth', 'teenage*', 'adolescent', 'student'],
	Children: ['children', 'child', 'families', 'family', 'pupil'],
	'Older people': ['older people', 'elderly', 'later life', 'pensioner'],
	'Disabled people': ['disab*', 'special needs', 'learning difficult*'],
	'Refugees & migrants': ['refugee', 'asylum', 'migrant'],
	'People on low incomes': [
		'poverty',
		'low income',
		'disadvantaged',
		'deprived',
		'hardship',
		'hunger'
	],
	'People without homes': ['homeless*', 'rough sleep*'],
	Women: ['women', 'girl', 'mother'],
	Carers: ['carer', 'caring for']
};

const SERVICE_WORDS = Object.fromEntries(
	Object.entries(SERVICES).map(([key, s]) => [key, s.words])
);

export function detectServices(text: string): string[] {
	return findTerms(text, SERVICE_WORDS);
}

export function detectBeneficiaries(text: string): string[] {
	return findTerms(text, BENEFICIARIES);
}

export interface Complement {
	mine: string;
	theirs: string;
	collaboration: string;
}

export function complementsBetween(mine: string[], theirs: string[]): Complement[] {
	const out: Complement[] = [];
	for (const c of COMPLEMENTS) {
		if (mine.includes(c.a) && theirs.includes(c.b) && !theirs.includes(c.a))
			out.push({ mine: c.a, theirs: c.b, collaboration: c.collaboration });
		else if (mine.includes(c.b) && theirs.includes(c.a) && !theirs.includes(c.b))
			out.push({ mine: c.b, theirs: c.a, collaboration: c.collaboration });
	}
	return out;
}

export interface Org {
	/** Purpose or description, plus register classifications. */
	text: string;
	/** Miles between the two registered addresses. */
	distanceMiles?: number | null;
	/** Purpose fit from the register search, 0 to 100. */
	purposeFitPct?: number | null;
	/** From `communityNeed()`. Leave out while it is loading. */
	need?: { level: Level | null; reason?: string; evidence: string[] } | null;
}

export const LEVELS: { value: Level; label: string }[] = [
	{ value: 0, label: 'None' },
	{ value: 0.5, label: 'Partial' },
	{ value: 1, label: 'Strong' }
];

export function levelLabel(value: Level | null): string {
	return LEVELS.find((l) => l.value === value)?.label ?? 'Not assessed';
}

type Finding = { value: Level | null; reason: string };

function overlapLevel(count: number): Level {
	return count >= 2 ? 1 : count === 1 ? 0.5 : 0;
}

function beneficiaryFinding(you: Org, peer: Org): Finding {
	const yours = detectBeneficiaries(you.text);
	const theirs = detectBeneficiaries(peer.text);
	if (!yours.length || !theirs.length)
		return {
			value: null,
			reason: `${yours.length ? 'Their' : 'Your'} description names no group we recognise.`
		};
	const both = yours.filter((b) => theirs.includes(b));
	return {
		value: overlapLevel(both.length),
		reason: both.length
			? `Both mention: ${both.join(', ')}.`
			: 'The descriptions name different groups.'
	};
}

function geographyFinding(miles: number | null | undefined): Finding {
	if (miles == null) return { value: null, reason: 'At least one registered address is unknown.' };
	return {
		value: miles <= 2 ? 1 : miles <= 5 ? 0.5 : 0,
		reason: `Registered addresses are ${miles} miles apart. That is not where either charity works.`
	};
}

function complementFinding(you: Org, peer: Org): Finding {
	const yours = detectServices(you.text);
	const theirs = detectServices(peer.text);
	if (!yours.length || !theirs.length)
		return {
			value: null,
			reason: `${yours.length ? 'Their' : 'Your'} description names no service we recognise.`
		};
	const pairs = complementsBetween(yours, theirs);
	return {
		value: pairs.length ? 1 : 0,
		reason: pairs.length
			? pairs
					.map(
						(c) => `${SERVICES[c.mine].label} with ${SERVICES[c.theirs].label} (${c.collaboration})`
					)
					.join('; ')
			: 'No pair of services from our list of pairs that often fit together.'
	};
}

function missionFinding(fit: number | null | undefined): Finding {
	if (fit == null) return { value: null, reason: 'No purpose text to compare.' };
	return { value: fit >= 60 ? 1 : fit >= 30 ? 0.5 : 0, reason: `Purpose fit ${fit}%.` };
}

function needFinding(need: Org['need']): Finding {
	if (!need) return { value: null, reason: 'No area data has been checked for this pair.' };
	if (need.level === null)
		return { value: null, reason: need.reason ?? 'The area data cannot support a level.' };
	return { value: need.level, reason: need.evidence.join(' ') };
}

export function assess(you: Org, peer: Org): Criterion[] {
	const findings: Record<CriterionKey, Finding> = {
		mission: missionFinding(peer.purposeFitPct),
		beneficiaries: beneficiaryFinding(you, peer),
		geography: geographyFinding(peer.distanceMiles),
		complementarity: complementFinding(you, peer),
		need: needFinding(peer.need)
	};
	return CRITERIA.map((c) => ({ ...c, ...findings[c.key] }));
}

/** Below this share of the weights, a score would say more than the evidence does. */
export const MIN_ASSESSED_WEIGHT = 0.6;

/** 0 to 100 over the assessed criteria, or null when too few could be assessed. */
export function score(criteria: { weight: number; value: Level | null }[]): number | null {
	let earned = 0;
	let assessed = 0;
	for (const c of criteria) {
		if (c.value === null) continue;
		assessed += c.weight;
		earned += c.weight * c.value;
	}
	if (assessed < MIN_ASSESSED_WEIGHT - 1e-9) return null;
	return Math.round((earned / assessed) * 100);
}
