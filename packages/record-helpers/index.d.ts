/** A random version 4 UUID. It also works on a web host without HTTPS. */
export function newId(): string;
/** The first kind of personal detail found, worded to follow "It may have", or null. */
export function personalDataIn(text: string): 'an email address' | 'a phone number' | 'a person’s name' | null;
