<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		titleId,
		size = 'md',
		closeOnBackdrop = true,
		initialFocus = '',
		onclose,
		children
	}: {
		titleId: string;
		size?: 'sm' | 'md' | 'lg';
		closeOnBackdrop?: boolean;
		initialFocus?: string;
		onclose: () => void;
		children: Snippet;
	} = $props();

	let dialog = $state<HTMLDialogElement>();

	$effect(() => {
		if (dialog && !dialog.open) {
			dialog.showModal();
			if (initialFocus) dialog.querySelector<HTMLElement>(initialFocus)?.focus();
		}
	});

	function handleBackdrop(event: MouseEvent) {
		if (closeOnBackdrop && event.target === dialog) onclose();
	}
</script>

<dialog
	bind:this={dialog}
	class="app-dialog dialog-{size}"
	aria-labelledby={titleId}
	{onclose}
	onclick={handleBackdrop}
>
	{@render children()}
</dialog>
