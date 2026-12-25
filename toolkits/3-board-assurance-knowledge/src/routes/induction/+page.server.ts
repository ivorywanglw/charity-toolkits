import { findSection } from '#lib/guidance/guidance.server.js';
import { BEFORE_START, FIRST_STEPS, ROLES } from '#lib/induction/content.js';

/** Stops the build if a line on the sheet names guidance that no longer exists. */
export function load() {
	const lines = [
		BEFORE_START,
		...FIRST_STEPS,
		...Object.values(ROLES).flatMap((role) => role.lines)
	];
	const missing = lines.filter((line) => !findSection(line.section));
	if (missing.length > 0) {
		throw new Error(
			`The induction page names missing guidance: ${missing.map((line) => line.section).join(', ')}`
		);
	}
}
