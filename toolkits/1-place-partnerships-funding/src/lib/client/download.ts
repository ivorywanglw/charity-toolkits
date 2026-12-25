/** Hands the browser a file made on this page. Nothing is uploaded. */
export function downloadFile(name: string, type: string, text: string) {
	// Excel reads a spreadsheet as UTF-8 only when it starts with a byte order mark.
	const mark = type === 'text/csv' ? '\uFEFF' : '';
	const url = URL.createObjectURL(new Blob([mark, text], { type }));
	const link = document.createElement('a');
	link.href = url;
	link.download = name;
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
