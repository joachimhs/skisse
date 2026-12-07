<!-- Copyright (C) 2026 Skaperiet — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
	import Skisse from './Skisse.svelte';
	import Icon from './icons/Icon.svelte';
	import type { SkisseController } from '../api/index.js';

	let {
		svg = '',
		editable = true,
		title = 'Skisse',
		onSaveSvg = undefined as ((updatedSvg: string) => void | Promise<void>) | undefined,
		onReady = undefined as ((controller: SkisseController) => void) | undefined
	}: {
		svg: string;
		editable?: boolean;
		title?: string;
		onSaveSvg?: (updatedSvg: string) => void | Promise<void>;
		onReady?: (controller: SkisseController) => void;
	} = $props();

	let editing = $state(false);
	let zoom = $state(1);

	async function handleSave(updatedSvg: string) {
		if (onSaveSvg) {
			await onSaveSvg(updatedSvg);
		}
		editing = false;
	}
</script>

<div class="skisse-viewer">
	<div class="viewer-toolbar">
		<span class="viewer-title">{title}</span>
		<div class="viewer-actions">
			<button type="button" class="v-btn" title="Zoom ut" onclick={() => (zoom = Math.max(0.3, zoom - 0.2))}>
				<Icon name="minus" size={13} />
			</button>
			<button type="button" class="v-btn" title="100%" onclick={() => (zoom = 1)}>
				{Math.round(zoom * 100)}%
			</button>
			<button type="button" class="v-btn" title="Zoom inn" onclick={() => (zoom = Math.min(3, zoom + 0.2))}>
				<Icon name="plus" size={13} />
			</button>
			{#if editable}
				<button type="button" class="v-btn v-btn-primary" onclick={() => (editing = true)}>
					<Icon name="edit" size={13} /> Rediger i Skisse
				</button>
			{/if}
		</div>
	</div>

	<div class="viewer-stage">
		<div class="svg-canvas" style="transform: scale({zoom}); transform-origin: top center;">
			{@html svg}
		</div>
	</div>
</div>

{#if editing}
	<div class="viewer-modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
		<div class="viewer-modal">
			<div class="viewer-modal-header">
				<span>{title}</span>
				<button type="button" class="v-btn" onclick={() => (editing = false)}>
					<Icon name="close" size={14} /> Lukk
				</button>
			</div>
			<div class="viewer-modal-body">
				<Skisse
					initialSvg={svg}
					showFileNavigator={false}
					onSaveSvg={handleSave}
					{onReady}
					height="100%"
				/>
			</div>
		</div>
	</div>
{/if}

<style>
	.skisse-viewer {
		display: flex;
		flex-direction: column;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 8px;
		background: var(--skisse-card-bg, #ffffff);
		overflow: hidden;
		font-family: var(--skisse-font, 'Poppins', sans-serif);
	}
	.viewer-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.45rem 0.75rem;
		border-bottom: 1px solid var(--skisse-border, #e2e8f0);
		background: var(--skisse-main-bg, #f8fafc);
	}
	.viewer-title {
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--skisse-text, #1e293b);
	}
	.viewer-actions {
		display: flex;
		align-items: center;
		gap: 0.3rem;
	}
	.v-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		padding: 0.25rem 0.55rem;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 5px;
		background: var(--skisse-card-bg, #ffffff);
		color: var(--skisse-text, #1e293b);
		font-size: 0.74rem;
		font-family: inherit;
		cursor: pointer;
	}
	.v-btn:hover {
		background: var(--skisse-primary-light, #eff6ff);
	}
	.v-btn-primary {
		background: var(--skisse-primary, #2563eb);
		border-color: var(--skisse-primary, #2563eb);
		color: #ffffff;
	}
	.v-btn-primary:hover {
		filter: brightness(1.08);
		background: var(--skisse-primary, #2563eb);
	}
	.viewer-stage {
		overflow: auto;
		padding: 1rem;
		display: flex;
		justify-content: center;
		min-height: 160px;
	}
	.svg-canvas :global(svg) {
		max-width: 100%;
		height: auto;
		display: block;
	}
	.viewer-modal-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.5);
		z-index: 2000;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.viewer-modal {
		width: 95vw;
		height: 92vh;
		background: var(--skisse-card-bg, #ffffff);
		border-radius: 12px;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
	}
	.viewer-modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.65rem 1rem;
		border-bottom: 1px solid var(--skisse-border, #e2e8f0);
		font-family: var(--skisse-font, 'Poppins', sans-serif);
		font-weight: 600;
		font-size: 0.9rem;
	}
	.viewer-modal-body {
		flex: 1;
		min-height: 0;
	}
</style>
