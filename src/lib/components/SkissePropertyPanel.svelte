<!-- Copyright (C) 2026 Skaperiet — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
	import {
		SKISSE_COLOR_PRESETS,
		SKISSE_FONTS,
		type SkisseMeta,
		type SkisseVisibility
	} from '../models.js';
	import type { SkisseEmbedHelper } from '../config.js';
	import Icon from './icons/Icon.svelte';

	let {
		visible = false,
		selectionCount = 0,
		isGroup = false,
		fillColor = $bindable('#ffffff'),
		strokeColor = $bindable('#000000'),
		strokeWidth = $bindable(2),
		opacity = $bindable(100),
		isArrow = false,
		isRectangle = $bindable(false),
		isText = false,
		fontFamily = $bindable('Poppins, sans-serif'),
		cornerRadius = $bindable(0),
		noFill = $bindable(false),
		dashStyle = $bindable('solid'),
		startCap = $bindable('none'),
		endCap = $bindable('arrow'),
		exportBg = $bindable('white'),
		exportBgCustomColor = $bindable('#f0f4f8'),
		onBringToFront = (() => {}) as () => void,
		onSendToBack = (() => {}) as () => void,
		onMoveForward = (() => {}) as () => void,
		onMoveBackward = (() => {}) as () => void,
		currentSkisse = null as SkisseMeta | null,
		onVisibilityChange = null as ((v: SkisseVisibility) => void) | null,
		isAdmin = false,
		embedHelper = undefined as SkisseEmbedHelper | undefined
	} = $props();

	let panelOpen = $state(true);
	let linkCopied = $state(false);
	let markdownCopied = $state(false);

	const dashOptions = [
		{ value: 'solid', label: 'Hel', svg: '<line x1="2" y1="12" x2="22" y2="12" stroke="currentColor" stroke-width="2"/>' },
		{ value: 'dashed', label: 'Stiplet', svg: '<line x1="2" y1="12" x2="22" y2="12" stroke="currentColor" stroke-width="2" stroke-dasharray="5 3"/>' },
		{ value: 'dotted', label: 'Prikket', svg: '<line x1="2" y1="12" x2="22" y2="12" stroke="currentColor" stroke-width="2" stroke-dasharray="1.5 3" stroke-linecap="round"/>' },
		{ value: 'dash-dot', label: 'Strek-prikk', svg: '<line x1="2" y1="12" x2="22" y2="12" stroke="currentColor" stroke-width="2" stroke-dasharray="6 3 1.5 3" stroke-linecap="round"/>' }
	];

	const capOptions = [
		{ value: 'none', label: 'Ingen', svg: '<line x1="4" y1="12" x2="20" y2="12" stroke="currentColor" stroke-width="2"/>' },
		{ value: 'arrow', label: 'Pil', svg: '<line x1="4" y1="12" x2="16" y2="12" stroke="currentColor" stroke-width="2"/><polygon points="20,12 14,8 14,16" fill="currentColor"/>' },
		{ value: 'circle', label: 'Sirkel', svg: '<line x1="4" y1="12" x2="15" y2="12" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="12" r="3.5" fill="currentColor"/>' },
		{ value: 'cross', label: 'Kryss', svg: '<line x1="4" y1="12" x2="15" y2="12" stroke="currentColor" stroke-width="2"/><line x1="18" y1="8" x2="18" y2="16" stroke="currentColor" stroke-width="2"/><line x1="14" y1="12" x2="22" y2="12" stroke="currentColor" stroke-width="2"/>' }
	];

	function copyMarkdownEmbed() {
		if (!currentSkisse || !embedHelper?.formatMarkdown) return;
		navigator.clipboard.writeText(embedHelper.formatMarkdown(currentSkisse));
		markdownCopied = true;
		setTimeout(() => (markdownCopied = false), 2000);
	}

	function copyPngLink() {
		if (!currentSkisse?.thumbnailUrl) return;
		navigator.clipboard.writeText(currentSkisse.thumbnailUrl);
		linkCopied = true;
		setTimeout(() => (linkCopied = false), 2000);
	}
</script>

<div class="panel-container" class:panel-collapsed={!panelOpen}>
	<button
		class="panel-toggle"
		title={panelOpen ? 'Skjul panel' : 'Vis panel'}
		aria-label={panelOpen ? 'Skjul panel' : 'Vis panel'}
		onclick={() => (panelOpen = !panelOpen)}
	>
		<Icon name={panelOpen ? 'chevron-right' : 'chevron-left'} size={14} />
	</button>

	{#if panelOpen}
		<div class="panel-body">
			{#if visible}
				<div class="section">
					<div class="section-title">
						{#if selectionCount > 1}
							{isGroup ? `Gruppe (${selectionCount})` : `${selectionCount} valgt`}
						{:else if isArrow}
							Pil / linje
						{:else if isText}
							Tekst
						{:else}
							Figur
						{/if}
					</div>

					{#if !isArrow && !isText}
						<div class="preset-grid">
							{#each SKISSE_COLOR_PRESETS as preset}
								<button
									type="button"
									class="preset-swatch"
									title={preset.label}
									style="background:{preset.fill};border-color:{preset.stroke}"
									onclick={() => {
										noFill = false;
										fillColor = preset.fill;
										strokeColor = preset.stroke;
									}}
								></button>
							{/each}
						</div>

						<div class="row">
							<label class="color-field">
								<span>Fyll</span>
								<input type="color" bind:value={fillColor} disabled={noFill} />
							</label>
							<label class="checkbox-field">
								<input type="checkbox" bind:checked={noFill} />
								<span>Uten fyll</span>
							</label>
						</div>
					{/if}

					{#if isText}
						<div class="row">
							<label class="color-field">
								<span>Tekstfarge</span>
								<input type="color" bind:value={fillColor} />
							</label>
						</div>
						<label class="stack-field">
							<span>Skrifttype</span>
							<select bind:value={fontFamily}>
								{#each SKISSE_FONTS as f}
									<option value={f.value}>{f.label}</option>
								{/each}
							</select>
						</label>
					{:else}
						<div class="row">
							<label class="color-field">
								<span>Strek</span>
								<input type="color" bind:value={strokeColor} />
							</label>
							<label class="range-field">
								<span>Tykkelse ({strokeWidth}px)</span>
								<input type="range" min="1" max="12" bind:value={strokeWidth} />
							</label>
						</div>

						<div class="stack-field">
							<span>Linjestil</span>
							<div class="btn-grid">
								{#each dashOptions as opt}
									<button
										type="button"
										class="opt-btn"
										class:active={dashStyle === opt.value}
										title={opt.label}
										onclick={() => (dashStyle = opt.value)}
									>
										<svg viewBox="0 0 24 24" width="20" height="20">{@html opt.svg}</svg>
									</button>
								{/each}
							</div>
						</div>
					{/if}

					{#if isRectangle}
						<label class="range-field">
							<span>Hjørneradius ({cornerRadius}px)</span>
							<input type="range" min="0" max="40" bind:value={cornerRadius} />
						</label>
					{/if}

					{#if isArrow}
						<div class="stack-field">
							<span>Start-ende</span>
							<div class="btn-grid">
								{#each capOptions as opt}
									<button
										type="button"
										class="opt-btn"
										class:active={startCap === opt.value}
										title={opt.label}
										onclick={() => (startCap = opt.value)}
									>
										<svg viewBox="0 0 24 24" width="20" height="20">{@html opt.svg}</svg>
									</button>
								{/each}
							</div>
						</div>
						<div class="stack-field">
							<span>Slutt-ende</span>
							<div class="btn-grid">
								{#each capOptions as opt}
									<button
										type="button"
										class="opt-btn"
										class:active={endCap === opt.value}
										title={opt.label}
										onclick={() => (endCap = opt.value)}
									>
										<svg viewBox="0 0 24 24" width="20" height="20">{@html opt.svg}</svg>
									</button>
								{/each}
							</div>
						</div>
					{/if}

					<label class="range-field">
						<span>Synlighet ({opacity}%)</span>
						<input type="range" min="10" max="100" bind:value={opacity} />
					</label>

					<div class="stack-field">
						<span>Rekkefølge</span>
						<div class="btn-grid">
							<button type="button" class="opt-btn" title="Helt fremst" onclick={onBringToFront}>
								<Icon name="layers-front" size={14} />
							</button>
							<button type="button" class="opt-btn" title="Ett hakk frem" onclick={onMoveForward}>
								<Icon name="layers-up" size={14} />
							</button>
							<button type="button" class="opt-btn" title="Ett hakk bak" onclick={onMoveBackward}>
								<Icon name="layers-down" size={14} />
							</button>
							<button type="button" class="opt-btn" title="Helt bakerst" onclick={onSendToBack}>
								<Icon name="layers-back" size={14} />
							</button>
						</div>
					</div>
				</div>
			{:else}
				<div class="section">
					<div class="section-title">Dokument</div>
					<div class="stack-field">
						<span>Bakgrunn</span>
						<div class="bg-toggle">
							<button type="button" class:active={exportBg === 'white'} onclick={() => (exportBg = 'white')}>Hvit</button>
							<button type="button" class:active={exportBg === 'transparent'} onclick={() => (exportBg = 'transparent')}>Gjennoms.</button>
							<button type="button" class:active={exportBg === 'custom'} onclick={() => (exportBg = 'custom')}>Farge</button>
						</div>
						{#if exportBg === 'custom'}
							<input type="color" bind:value={exportBgCustomColor} class="full-color" />
						{/if}
					</div>
				</div>
			{/if}

			{#if currentSkisse && onVisibilityChange}
				<div class="section">
					<div class="section-title">Deling</div>
					<div class="bg-toggle">
						<button
							type="button"
							class:active={currentSkisse.visibility === 'PRIVATE'}
							onclick={() => onVisibilityChange('PRIVATE')}
						>
							<Icon name="lock-closed" size={12} /> Privat
						</button>
						<button
							type="button"
							class:active={currentSkisse.visibility === 'PUBLIC'}
							onclick={() => onVisibilityChange('PUBLIC')}
						>
							<Icon name="globe" size={12} /> Offentlig
						</button>
					</div>

					{#if currentSkisse.visibility === 'PUBLIC' && currentSkisse.thumbnailUrl}
						<button type="button" class="action-btn" onclick={copyPngLink}>
							<Icon name={linkCopied ? 'check' : 'copy'} size={13} />
							{linkCopied ? 'Lenke kopiert!' : 'Kopier PNG-lenke'}
						</button>
					{/if}

					{#if isAdmin && embedHelper?.formatMarkdown}
						<button type="button" class="action-btn" onclick={copyMarkdownEmbed}>
							<Icon name={markdownCopied ? 'check' : 'copy'} size={13} />
							{markdownCopied ? 'Markdown kopiert!' : 'Kopier Markdown-kode'}
						</button>
					{/if}
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.panel-container {
		position: relative;
		width: 240px;
		flex-shrink: 0;
		background: var(--skisse-card-bg, var(--card-bg, #ffffff));
		border-left: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
		font-family: var(--skisse-font, 'Poppins', sans-serif);
		transition: width 0.15s ease;
	}
	.panel-container.panel-collapsed {
		width: 0;
		border-left: none;
	}
	.panel-toggle {
		position: absolute;
		top: 50%;
		left: -20px;
		transform: translateY(-50%);
		width: 20px;
		height: 44px;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-right: none;
		border-radius: 6px 0 0 6px;
		background: var(--skisse-card-bg, #ffffff);
		color: var(--skisse-text-muted, #64748b);
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 30;
	}
	.panel-body {
		height: 100%;
		overflow-y: auto;
		padding: 0.75rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		box-sizing: border-box;
	}
	.section {
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
		padding-bottom: 0.75rem;
		border-bottom: 1px solid var(--skisse-border, #e2e8f0);
	}
	.section-title {
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--skisse-text-muted, #64748b);
	}
	.preset-grid {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 0.35rem;
	}
	.preset-swatch {
		height: 22px;
		border-radius: 4px;
		border: 2px solid;
		cursor: pointer;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.color-field,
	.checkbox-field,
	.range-field,
	.stack-field {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-size: 0.75rem;
		color: var(--skisse-text-muted, #64748b);
	}
	.checkbox-field {
		flex-direction: row;
		align-items: center;
		gap: 0.35rem;
	}
	.color-field input[type='color'],
	.full-color {
		width: 40px;
		height: 26px;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 4px;
		padding: 1px;
		background: transparent;
		cursor: pointer;
	}
	.full-color {
		width: 100%;
	}
	.stack-field select {
		padding: 0.3rem 0.4rem;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 5px;
		font-size: 0.78rem;
		font-family: inherit;
		background: var(--skisse-card-bg, #ffffff);
		color: var(--skisse-text, #1e293b);
	}
	.btn-grid {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.25rem;
	}
	.opt-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 30px;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 5px;
		background: transparent;
		color: var(--skisse-text, #1e293b);
		cursor: pointer;
	}
	.opt-btn.active {
		background: var(--skisse-primary-light, #eff6ff);
		border-color: var(--skisse-primary, #2563eb);
		color: var(--skisse-primary, #2563eb);
	}
	.bg-toggle {
		display: flex;
		gap: 0.25rem;
	}
	.bg-toggle button {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		padding: 0.35rem 0.3rem;
		font-size: 0.72rem;
		font-family: inherit;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 5px;
		background: transparent;
		color: var(--skisse-text, #1e293b);
		cursor: pointer;
	}
	.bg-toggle button.active {
		background: var(--skisse-primary-light, #eff6ff);
		border-color: var(--skisse-primary, #2563eb);
		color: var(--skisse-primary, #2563eb);
		font-weight: 500;
	}
	.action-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		padding: 0.4rem 0.6rem;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 5px;
		background: var(--skisse-main-bg, #f8fafc);
		color: var(--skisse-text, #1e293b);
		font-size: 0.75rem;
		font-family: inherit;
		cursor: pointer;
	}
	.action-btn:hover {
		background: var(--skisse-primary-light, #eff6ff);
		border-color: var(--skisse-primary, #2563eb);
		color: var(--skisse-primary, #2563eb);
	}
</style>
