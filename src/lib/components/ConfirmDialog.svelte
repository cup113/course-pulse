<script lang="ts">
	import Dialog from './Dialog.svelte';

	let {
		title,
		message,
		confirmLabel = '确认',
		cancelLabel = '取消',
		onconfirm,
		onclose
	}: {
		title: string;
		message: string;
		confirmLabel?: string;
		cancelLabel?: string;
		onconfirm: () => void;
		onclose: () => void;
	} = $props();

	function confirm() {
		onconfirm();
		onclose();
	}
</script>

<Dialog titleId="confirm-dialog-title" size="sm" {onclose}>
	<div class="confirm-body">
		<span class="confirm-mark" aria-hidden="true">!</span>
		<h2 id="confirm-dialog-title">{title}</h2>
		<p>{message}</p>
	</div>
	<div class="dialog-footer confirm-footer">
		<button type="button" class="btn-ghost" onclick={onclose}>{cancelLabel}</button>
		<button type="button" class="btn-danger" onclick={confirm}>{confirmLabel}</button>
	</div>
</Dialog>
