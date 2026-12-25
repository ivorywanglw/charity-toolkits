/** For a title used inside a sentence. Only the first letter changes, so "IT" stays "IT". */
export function lowerFirst(text: string): string {
	return text.charAt(0).toLowerCase() + text.slice(1);
}
