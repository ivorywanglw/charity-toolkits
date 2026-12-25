<script lang="ts">
	const uid = $props.id();
	let dialog: HTMLDialogElement;
	let question = $state({ title: '', text: '', action: '' });
	let confirmed: () => void;

	/** Asks before a step that cannot be undone, and runs `then` only if the person agrees. */
	export function ask(asked: typeof question, then: () => void) {
		question = asked;
		confirmed = then;
		dialog.showModal();
	}

	function agree() {
		dialog.close();
		confirmed();
	}
</script>

<dialog bind:this={dialog} aria-labelledby="{uid}-title" aria-describedby="{uid}-text">
	<div class="stack">
		<h2 id="{uid}-title">{question.title}</h2>
		<p id="{uid}-text">{question.text}</p>
		<div class="actions">
			<button class="button" onclick={() => dialog.close()}>Cancel</button>
			<button class="button danger" onclick={agree}>{question.action}</button>
		</div>
	</div>
</dialog>

<style>
	dialog {
		width: min(30rem, calc(100vw - 1.5rem));
	}
</style>
