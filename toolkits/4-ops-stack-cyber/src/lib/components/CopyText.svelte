<script lang="ts">
	interface Props {
		text: string;
		label: string;
	}
	let { text, label }: Props = $props();

	let box = $state<HTMLTextAreaElement>();
	let message = $state('');

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			message = 'Copied.';
		} catch {
			// Some browsers block copying. Select the text so the person can do it themselves.
			box?.select();
			message = 'We could not copy it. The text is selected, so copy it yourself.';
		}
	}
</script>

<textarea bind:this={box} readonly rows="9" aria-label={label} value={text}></textarea>
<div class="row">
	<button class="button primary" type="button" onclick={copy}>Copy</button>
	<span role="status">{message}</span>
</div>

<style>
	textarea {
		margin-bottom: 10px;
		background: var(--ground);
	}
</style>
