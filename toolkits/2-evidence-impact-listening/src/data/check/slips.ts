export interface Slip {
	code: string;
	level: 'check';
	pattern: RegExp;
	/** Finishes a sentence that starts with the cell names. */
	says: (one: boolean) => string;
}

/** Things people type or Excel writes where a number should be. The first match wins. */
const SLIPS: Slip[] = [
	{
		code: 'formula_error',
		level: 'check',
		pattern: /^#(REF!|DIV\/0!|VALUE!|N\/A|NAME\?|NUM!|NULL!|SPILL!|CALC!)$/i,
		says: (one) =>
			`${one ? 'holds' : 'hold'} an Excel error, not a number. Fix the formula in your spreadsheet, then save the CSV again.`
	},
	{
		code: 'column_too_narrow',
		level: 'check',
		pattern: /^#{2,}$/,
		says: (one) =>
			`${one ? 'shows' : 'show'} only # signs, because the column was too narrow when the file was saved. The number is lost. Widen the column in your spreadsheet, then save the CSV again.`
	},
	{
		code: 'shortened_number',
		level: 'check',
		pattern: /^\d(\.\d+)?E[+-]?\d+$/i,
		says: (one) =>
			`${one ? 'was' : 'were'} shortened by Excel to a form like 4.4E+11, which loses digits. Format the column as a number, then save the CSV again.`
	},
	{
		code: 'hidden_number',
		level: 'check',
		pattern:
			/^((under|below|less than|fewer than|up to|≤|<=?) ?(\d+|three|five|ten)|x|supp(ressed)?\.?|1 ?[-–] ?4)$/i,
		says: (one) =>
			`${one ? 'seems' : 'seem'} to hide a small number. Write it as <5, so that this tool treats it as hidden and not as missing.`
	},
	{
		code: 'zero_in_words',
		level: 'check',
		pattern: /^(nil|none|zero|no|£ ?[-–—])$/i,
		says: () => `may mean zero. If so, type 0. Until then, it is treated as having no number.`
	},
	{
		code: 'waiting_for_number',
		level: 'check',
		pattern:
			/^(tb[cad]|to (be )?(confirm(ed)?|follow)|pending|await(ing|ed).*|\?+|not (yet )?(collected|in|received|counted).*|no data|missing|unknown|n\.a\.?)$/i,
		says: (one) =>
			`${one ? 'has' : 'have'} no number yet. ${one ? 'It is' : 'They are'} left out of totals and not counted as zero.`
	},
	{
		code: 'approximate',
		level: 'check',
		pattern:
			/^((~|≈|c\.?|ca\.?|circa|about|around|approx(imately|\.)?|over|at least|more than|>|≥|nearly|almost) ?£?[\d,.]+k?|£?[\d,.]+k? ?(\+|ish|approx(imately|\.)?|or so|\(?est(imate[d]?|\.)?\)?))$/i,
		says: (one) =>
			`${one ? 'is' : 'are'} an estimate, so ${one ? 'it is' : 'they are'} not read as a number. Type the number alone, and say in the report that it is an estimate.`
	},
	{
		code: 'number_range',
		level: 'check',
		pattern: /^£?[\d,.]+ ?(-|–|—|to) ?£?[\d,.]+$/i,
		says: (one) =>
			`${one ? 'gives' : 'give'} a range, not one number. Type the number you can show evidence for.`
	},
	{
		code: 'number_with_words',
		level: 'check',
		pattern:
			/^[£$€]?[+-]?\s?[\d.,\s]*\d[\d.,\s]*(k|m)?\s?([a-z][a-z .()/-]*|[*†‡^]+|\([^)]*\)|\[[^\]]*\])$/i,
		says: (one) =>
			`${one ? 'has' : 'have'} words or marks beside the number, so ${one ? 'it is' : 'they are'} not read as a number. Type the number alone and move the rest to the heading or a note.`
	},
	{
		code: 'unusual_number',
		level: 'check',
		pattern: /^[£$€+-]*\s?[\d\s.,'’-]*\d[\d\s.,'’-]*(p|%)?$/i,
		says: (one) =>
			`${one ? 'is' : 'are'} written in a way that could be read as more than one number. Type digits only, such as 1234 or 1,234.`
	}
];

export function slipIn(text: string): Slip | null {
	return SLIPS.find(({ pattern }) => pattern.test(text.trim())) ?? null;
}
