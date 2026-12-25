import bank from './data/questions.json';

/** The five controls of the Cyber Essentials scheme (Requirements for IT Infrastructure v3.3). */
export type Control =
	| 'Firewalls'
	| 'Secure configuration'
	| 'Security update management'
	| 'User access control'
	| 'Malware protection';

export interface Question {
	/** Stable id. Saved answers and exports refer to it, so never change one. */
	key: string;
	topic: string;
	/** One of the six to ask first. The choice is ours, not the NCSC's. */
	first: boolean;
	text: string;
	why: string;
	good: string;
	red: string;
	/** The Cyber Essentials control this touches, or null when the scheme does not cover it. */
	control: Control | null;
	/** The matching area of the NCSC's supplier assurance questions, if there is one. */
	ncscArea: string | null;
	/** Where the wording came from. See NOTICE.md. */
	origin: 'supplier-checkup' | 'this-toolkit';
}

export const questions = bank as Question[];
export const firstQuestions = questions.filter((q) => q.first);
export const furtherQuestions = questions.filter((q) => !q.first);

const byKey = new Map(questions.map((q) => [q.key, q]));

export function question(key: string): Question | undefined {
	return byKey.get(key);
}
