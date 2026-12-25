export function download(name: string, type: string, content: string): void {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const link = document.createElement('a');
	link.href = url;
	link.download = name;
	link.click();
	// Some browsers still read the file after the click has returned.
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
