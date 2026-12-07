<!-- Copyright (C) 2026 Skaperiet — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
	import Icon, { type IconName } from './icons/Icon.svelte';

	let {
		activeTool = $bindable('pointer'),
		toolLocked = $bindable(false),
		onUndo = () => {},
		onRedo = () => {},
		onImageUpload = (_file: File) => {},
		onSvgUpload = null as ((svgText: string) => void) | null,
		onDelete = () => {},
		hasSelection = false,
		isFullscreen = false,
		onToggleFullscreen = () => {},
		onExportPng = null as (() => void) | null,
		onExportSvg = null as (() => void) | null,
		onSaveSvg = null as (() => void) | null,
		isDirty = false,
		isSaving = false,
		appName = 'Skisse',
		tagline = 'Diagram & SVG'
	}: {
		activeTool: string;
		toolLocked: boolean;
		onUndo: () => void;
		onRedo: () => void;
		onImageUpload: (file: File) => void;
		onSvgUpload?: ((svgText: string) => void) | null;
		onDelete: () => void;
		hasSelection: boolean;
		isFullscreen: boolean;
		onToggleFullscreen: () => void;
		onExportPng?: (() => void) | null;
		onExportSvg?: (() => void) | null;
		onSaveSvg?: (() => void) | null;
		isDirty?: boolean;
		isSaving?: boolean;
		appName?: string;
		tagline?: string;
	} = $props();

	let imageInput: HTMLInputElement;
	let svgInput: HTMLInputElement;
	let lastToolClickTime = 0;
	let lastToolClickId = '';
	const DBLCLICK_MS = 350;

	const tools: Array<{ id: string; icon: IconName; label: string; shortcut: string; escShortcut: string }> = [
		{ id: 'pointer', icon: 'pointer', label: 'Velg', shortcut: '', escShortcut: 'Esc' },
		{ id: 'select', icon: 'select-box', label: 'Merk flere — dra en ramme, eller Shift-klikk', shortcut: 'V', escShortcut: '' },
		{ id: 'rectangle', icon: 'rectangle', label: 'Rektangel', shortcut: 'F', escShortcut: '' },
		{ id: 'circle', icon: 'circle', label: 'Sirkel', shortcut: 'S', escShortcut: '' },
		{ id: 'triangle', icon: 'triangle', label: 'Trekant', shortcut: 'K', escShortcut: '' },
		{ id: 'diamond', icon: 'diamond', label: 'Diamant', shortcut: 'D', escShortcut: '' },
		{ id: 'arrow', icon: 'arrow', label: 'Linje / Pil', shortcut: 'L', escShortcut: '' },
		{ id: 'text', icon: 'text', label: 'Tekst', shortcut: 'T', escShortcut: '' }
	];

	function handleToolClick(toolId: string) {
		const now = Date.now();
		const isDoubleClick = toolId === lastToolClickId && now - lastToolClickTime < DBLCLICK_MS;
		lastToolClickTime = now;
		lastToolClickId = toolId;

		if (toolId === 'pointer') {
			activeTool = 'pointer';
			toolLocked = false;
			return;
		}

		if (isDoubleClick) {
			activeTool = toolId;
			toolLocked = true;
		} else if (activeTool === toolId && toolLocked) {
			toolLocked = false;
		} else {
			activeTool = toolId;
			toolLocked = false;
		}
	}

	function handleImageFile(event: Event) {
		const input = event.target as HTMLInputElement;
		if (input.files && input.files[0]) {
			onImageUpload(input.files[0]);
			input.value = '';
		}
	}

	function handleSvgFile(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file || !onSvgUpload) return;
		const reader = new FileReader();
		reader.onload = () => {
			if (typeof reader.result === 'string') {
				onSvgUpload(reader.result);
			}
		};
		reader.readAsText(file);
		input.value = '';
	}
</script>

<div class="skisse-toolbar">
	<div class="skisse-logo" title="{appName} — {tagline}">
		<svg viewBox="0 0 28 28" class="logo-icon">
			<rect x="2" y="6" width="12" height="9" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5" />
			<circle cx="21" cy="17" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5" />
			<line x1="14" y1="10" x2="15.5" y2="17" stroke="currentColor" stroke-width="1.5" marker-end="url(#skisse-logo-arrow)" />
			<defs>
				<marker id="skisse-logo-arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto">
					<path d="M0,0 L6,3 L0,6 Z" fill="currentColor" />
				</marker>
			</defs>
		</svg>
		<span class="logo-stack">
			<span class="logo-text">{appName}</span>
			<span class="logo-tagline">{tagline}</span>
		</span>
	</div>

	<div class="tool-group">
		{#each tools as tool}
			<button
				class="tool-btn"
				class:active={activeTool === tool.id && !toolLocked}
				class:locked={activeTool === tool.id && toolLocked}
				title={tool.shortcut
					? `${tool.label} (${tool.shortcut})`
					: tool.id === 'pointer'
						? `${tool.label} (Esc)`
						: `${tool.label} (dobbeltklikk for å låse)`}
				aria-label={tool.label}
				onclick={() => handleToolClick(tool.id)}
			>
				<div class="btn-content">
					<Icon name={tool.icon} size={16} />
					{#if tool.escShortcut}
						<span class="shortcut-badge">{tool.escShortcut}</span>
					{:else if tool.shortcut}
						<span class="shortcut-badge">{tool.shortcut}</span>
					{/if}
				</div>
				{#if activeTool === tool.id && toolLocked}
					<span class="lock-icon"><Icon name="lock" size={9} /></span>
				{/if}
			</button>
		{/each}
		<button
			class="tool-btn"
			title="Last opp bilde"
			aria-label="Last opp bilde"
			onclick={() => imageInput.click()}
		>
			<Icon name="image" size={16} />
		</button>
	</div>

	<div class="toolbar-actions">
		<div class="tool-group">
			<button class="tool-btn" title="Angre (Ctrl+Z)" aria-label="Angre" onclick={onUndo}>
				<Icon name="undo" size={16} />
			</button>
			<button class="tool-btn" title="Gjør om (Ctrl+Y)" aria-label="Gjør om" onclick={onRedo}>
				<Icon name="redo" size={16} />
			</button>
			<button
				class="tool-btn delete-btn"
				title="Slett valgt objekt (Delete)"
				aria-label="Slett valgt objekt"
				onclick={onDelete}
				disabled={!hasSelection}
			>
				<Icon name="trash" size={16} />
			</button>
		</div>

		{#if onSvgUpload}
			<button
				class="tool-btn"
				title="Importer SVG"
				aria-label="Importer SVG"
				onclick={() => svgInput.click()}
			>
				<Icon name="upload" size={16} />
			</button>
		{/if}

		{#if onExportSvg}
			<button
				class="tool-btn"
				title="Eksporter SVG"
				aria-label="Eksporter SVG"
				onclick={onExportSvg}
			>
				<Icon name="file-code" size={16} />
			</button>
		{/if}

		{#if onExportPng}
			<button
				class="tool-btn"
				title="Last ned som PNG"
				aria-label="Last ned som PNG"
				onclick={onExportPng}
			>
				<Icon name="download" size={16} />
			</button>
		{/if}

		{#if onSaveSvg}
			<button
				class="save-svg-btn"
				class:dirty={isDirty}
				disabled={isSaving}
				onclick={onSaveSvg}
				title="Lagre SVG (Ctrl+S)"
			>
				<Icon name="save" size={14} />
				<span>{isSaving ? 'Lagrer...' : 'Lagre SVG'}</span>
			</button>
		{/if}

		<button
			class="tool-btn fullscreen-btn"
			class:active={isFullscreen}
			title={isFullscreen ? 'Avslutt fullskjerm' : 'Fullskjerm'}
			aria-label={isFullscreen ? 'Avslutt fullskjerm' : 'Fullskjerm'}
			onclick={onToggleFullscreen}
		>
			<Icon name={isFullscreen ? 'minimize' : 'maximize'} size={16} />
		</button>
	</div>

	<input bind:this={imageInput} type="file" accept="image/*" style="display:none" onchange={handleImageFile} />
	<input bind:this={svgInput} type="file" accept=".svg,image/svg+xml" style="display:none" onchange={handleSvgFile} />
</div>

<style>
	.skisse-logo {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		color: var(--skisse-primary, var(--primary-color, #2563eb));
		padding-right: 0.75rem;
		border-right: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
		user-select: none;
	}
	.logo-icon {
		width: 22px;
		height: 22px;
	}
	.logo-stack {
		display: flex;
		flex-direction: column;
		line-height: 1.15;
	}
	.logo-text {
		font-size: 0.85rem;
		font-weight: 600;
		letter-spacing: 0.02em;
	}
	.logo-tagline {
		font-size: 0.5rem;
		font-weight: 400;
		color: var(--skisse-text-muted, var(--text-secondary, #64748b));
		white-space: nowrap;
	}
	.skisse-toolbar {
		display: flex;
		align-items: center;
		gap: 0.85rem;
		padding: 0.5rem 1rem;
		background: var(--skisse-card-bg, var(--card-bg, #ffffff));
		border-bottom: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
		flex-wrap: wrap;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
		z-index: 10;
		font-family: var(--skisse-font, 'Poppins', sans-serif);
	}
	.tool-group {
		display: flex;
		gap: 0.25rem;
		align-items: center;
	}
	.tool-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0.4rem 0.5rem;
		border: 1px solid transparent;
		border-radius: var(--skisse-radius, var(--border-radius, 6px));
		background: transparent;
		color: var(--skisse-text, var(--text-primary, #1e293b));
		cursor: pointer;
		transition: background 0.15s, border-color 0.15s;
		width: 36px;
		height: 36px;
		position: relative;
	}
	.btn-content {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
	}
	.shortcut-badge {
		font-size: 0.55rem;
		padding: 1px 3px;
		background: var(--skisse-primary-light, var(--primary-light-bg, #eff6ff));
		border-radius: 2px;
		color: var(--skisse-text-muted, var(--text-secondary, #64748b));
		font-weight: 500;
		position: absolute;
		bottom: -6px;
		right: 1px;
	}
	.tool-btn:hover {
		background: var(--skisse-primary-light, var(--primary-light-bg, #eff6ff));
	}
	.tool-btn.active {
		background: var(--skisse-primary-light, var(--primary-light-bg, #eff6ff));
		border-color: var(--skisse-primary, var(--primary-color, #2563eb));
		color: var(--skisse-primary, var(--primary-color, #2563eb));
	}
	.tool-btn.locked {
		background: var(--skisse-primary, var(--primary-color, #2563eb));
		border-color: var(--skisse-primary, var(--primary-color, #2563eb));
		color: white;
	}
	.lock-icon {
		position: absolute;
		top: 2px;
		right: 2px;
		opacity: 0.9;
		display: flex;
	}
	.tool-btn:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.tool-btn:disabled:hover {
		background: transparent;
	}
	.delete-btn:not(:disabled):hover {
		background: #fde8e8;
		color: var(--skisse-delete, var(--delete-color, #dc2626));
	}
	.save-svg-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.35rem 0.75rem;
		border: 1px solid var(--skisse-primary, var(--primary-color, #2563eb));
		border-radius: var(--skisse-radius, var(--border-radius, 6px));
		background: var(--skisse-primary, var(--primary-color, #2563eb));
		color: #ffffff;
		font-size: 0.78rem;
		font-weight: 500;
		font-family: inherit;
		cursor: pointer;
	}
	.save-svg-btn:hover:not(:disabled) {
		filter: brightness(1.08);
	}
	.save-svg-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.toolbar-actions {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		border-left: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
		padding-left: 0.85rem;
	}
	@media (max-width: 852px) {
		.logo-stack {
			display: none;
		}
		.toolbar-actions {
			padding-left: 0.5rem;
		}
	}
</style>
