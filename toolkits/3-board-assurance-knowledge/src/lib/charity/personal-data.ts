const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
/** UK numbers: 0 or +44, then nine or ten more digits with any spacing. */
const PHONE = /(?:\+44|\b0)(?:[\s()-]*\d){9,10}\b/;
const TITLE = /\b(?:mr|mrs|miss|ms|mx|dr|rev|sir|dame|cllr)\b\.?\s+\p{Lu}/iu;

/**
 * Catches the plainest personal details in text that should name a role. It cannot
 * recognise a name on its own, so the forms also say "a role, not a name".
 */
export function personalDataIn(text: string): string | null {
	if (EMAIL.test(text)) return 'an email address';
	if (PHONE.test(text)) return 'a phone number';
	if (TITLE.test(text)) return 'a person’s name';
	return null;
}
