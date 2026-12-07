<!-- Copyright (C) 2026 Skaperiet — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
	import { onMount } from 'svelte';
	import type { SkisseFolder, SkisseVisibility } from '../models.js';
	import Icon from './icons/Icon.svelte';

	let {
		showModal = false,
		folders = [] as SkisseFolder[],
		currentName = $bindable(''),
		currentFolderId = null as string | null,
		currentVisibility = 'PRIVATE' as SkisseVisibility,
		onSave,
		onClose
	}: {
		showModal?: boolean;
		folders?: SkisseFolder[];
		currentName?: string;
		currentFolderId?: string | null;
		currentVisibility?: SkisseVisibility;
		onSave: (name: string, folderId: string | null, visibility: SkisseVisibility) => void;
		onClose: () => void;
	} = $props();

	let nameInput: HTMLInputElement | undefined = $state(undefined);
	let selectedFolderId: string | null = $state(null);
	let visibility: SkisseVisibility = $state('PRIVATE');

	$effect(() => {
		selectedFolderId = currentFolderId;
	});

	$effect(() => {
		visibility = currentVisibility;
	});

	function handleSave() {
		if (!currentName.trim()) return;
		onSave(currentName.trim(), selectedFolderId, visibility);
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			handleSave();
		}
		if (event.key === 'Escape') {
			onClose();
		}
	}

	onMount(() => {
		nameInput?.focus();
		nameInput?.select();
	});
</script>

{#if showModal}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div class="modal-backdrop" onclick={onClose} onkeydown={handleKeydown} role="dialog" aria-modal="true" tabindex="-1" aria-label="Lagre skisse">
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<div class="modal-content" onclick={(e) => e.stopPropagation()} onkeydown={handleKeydown} role="document">
			<div class="modal-header">
				<h3>Lagre skisse</h3>
				<button class="close-btn" aria-label="Lukk" onclick={onClose}>
					<Icon name="close" size={16} />
				</button>
			</div>

			<div class="modal-body">
				<label class="field-label">
					Navn
					<input bind:this={nameInput} bind:value={currentName} type="text" placeholder="Min skisse" class="field-input" />
				</label>

				<label class="field-label">
					Mappe
					<select
						class="field-input"
						value={selectedFolderId ?? ''}
						onchange={(e) => {
							const v = (e.target as HTMLSelectElement).value;
							selectedFolderId = v === '' ? null : v;
						}}
					>
						<option value="">Ingen mappe</option>
						{#each folders as folder}
							<option value={folder.id}>{folder.name}</option>
						{/each}
					</select>
				</label>

				<div class="field-label">
					<span>Synlighet</span>
					<div class="visibility-toggle">
						<button type="button" class="vis-btn" class:active={visibility === 'PRIVATE'} onclick={() => (visibility = 'PRIVATE')}>
							<Icon name="lock-closed" size={14} /> Privat
						</button>
						<button type="button" class="vis-btn" class:active={visibility === 'PUBLIC'} onclick={() => (visibility = 'PUBLIC')}>
							<Icon name="globe" size={14} /> Offentlig
						</button>
					</div>
				</div>
			</div>

			<div class="modal-footer">
				<button type="button" class="btn btn-secondary" onclick={onClose}>Avbryt</button>
				<button type="button" class="btn btn-primary" onclick={handleSave} disabled={!currentName.trim()}>
					<Icon name="save" size={14} /> Lagre
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.modal-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.5);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 2000;
	}
	.modal-content {
		background: var(--skisse-card-bg, var(--card-bg, #ffffff));
		border-radius: var(--skisse-radius, 8px);
		width: min(480px, 90vw);
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
		font-family: var(--skisse-font, 'Poppins', sans-serif);
	}
	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
	}
	.modal-header h3 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 600;
		color: var(--skisse-text, var(--text-primary, #1e293b));
	}
	.close-btn {
		background: none;
		border: none;
		cursor: pointer;
		color: var(--skisse-text-muted, var(--text-secondary, #64748b));
		padding: 0.25rem;
		display: flex;
	}
	.modal-body {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	.field-label {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		font-size: 0.85rem;
		font-weight: 500;
		color: var(--skisse-text-muted, var(--text-secondary, #64748b));
	}
	.field-input {
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
		border-radius: 6px;
		font-size: 0.95rem;
		font-family: inherit;
		outline: none;
		background: var(--skisse-card-bg, var(--card-bg, #ffffff));
		color: var(--skisse-text, var(--text-primary, #1e293b));
	}
	.field-input:focus {
		border-color: var(--skisse-primary, var(--primary-color, #2563eb));
	}
	.visibility-toggle {
		display: flex;
		gap: 0.5rem;
	}
	.vis-btn {
		flex: 1;
		padding: 0.5rem;
		border: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
		border-radius: 6px;
		background: transparent;
		cursor: pointer;
		font-size: 0.85rem;
		font-family: inherit;
		color: var(--skisse-text-muted, var(--text-secondary, #64748b));
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
	}
	.vis-btn.active {
		background: var(--skisse-primary-light, #eff6ff);
		border-color: var(--skisse-primary, var(--primary-color, #2563eb));
		color: var(--skisse-primary, var(--primary-color, #2563eb));
		font-weight: 500;
	}
	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		padding: 1rem 1.25rem;
		border-top: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
	}
	.btn {
		padding: 0.5rem 1rem;
		border: 1px solid transparent;
		border-radius: 6px;
		font-size: 0.9rem;
		font-family: inherit;
		cursor: pointer;
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.btn-secondary {
		background: transparent;
		border-color: var(--skisse-border, var(--border-color, #e2e8f0));
		color: var(--skisse-text, var(--text-primary, #1e293b));
	}
	.btn-primary {
		background: var(--skisse-primary, var(--primary-color, #2563eb));
		color: white;
	}
</style>
