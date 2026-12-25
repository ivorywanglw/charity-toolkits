/** Hands the person a file made in the browser. */
export function download(filename: string, content: string, type: string): void {
	const url = URL.createObjectURL(new Blob([content], { type }));
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	link.click();
	// Some browsers read the file only after this function has returned.
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
