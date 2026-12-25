export type Block =
	| { kind: 'heading'; text: string }
	| { kind: 'paragraph'; text: string }
	| { kind: 'list'; items: string[] };

/** Splits a section's light markdown into blocks, so that no HTML string is ever built. */
export function toBlocks(text: string): Block[] {
	const blocks: Block[] = [];
	for (const raw of text.split('\n')) {
		const line = raw.trim();
		if (!line) continue;
		if (line.startsWith('- ')) {
			const last = blocks.at(-1);
			if (last?.kind === 'list') last.items.push(line.slice(2));
			else blocks.push({ kind: 'list', items: [line.slice(2)] });
		} else if (line.length > 4 && line.startsWith('**') && line.endsWith('**')) {
			blocks.push({ kind: 'heading', text: line.slice(2, -2) });
		} else {
			blocks.push({ kind: 'paragraph', text: line });
		}
	}
	return blocks;
}
