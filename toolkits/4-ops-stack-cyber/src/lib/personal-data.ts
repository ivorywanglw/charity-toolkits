const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
/** UK numbers: 0 or +44, then nine or ten more digits with any spacing. */
const PHONE = /(?:\+44|\b0)(?:[\s()-]*\d){9,10}\b/;
const TITLE = /\b(mr|mrs|miss|ms|mx|dr|rev|sir|dame|cllr)\b\.?\s+(\p{L})/giu;
const DATE = /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4})\b/g;

/** A title and then a capital. “miss” in small letters is nearly always the verb. */
const hasTitledName = (text: string) =>
	[...text.matchAll(TITLE)].some(
		([, title, initial]) => title !== 'miss' && /\p{Lu}/u.test(initial!),
	);

/**
 * Catches the plainest personal details in text that should name a role. It cannot
 * recognise a name on its own, so the forms also say "a role, not a name".
 */
export function personalDataIn(text: string): string | null {
	if (EMAIL.test(text)) return 'an email address';
	if (PHONE.test(text.replace(DATE, 'date'))) return 'a phone number';
	if (hasTitledName(text)) return 'a person’s name';
	return null;
}
