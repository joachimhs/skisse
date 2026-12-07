<!-- Copyright (C) 2026 Skaperiet — SPDX-License-Identifier: AGPL-3.0-only -->
<!-- Standalone Skisse app (opens directly in a blank editor, no landing page). -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { Skisse } from '$lib/index.js';
	import '$lib/skisse-theme.css';
	import Icon from '$lib/components/icons/Icon.svelte';
	import { clearLocalDraft, loadLocalDraft, saveLocalDraft } from '$lib/engine/localDraft.js';
	import {
		supportsDiskFile,
		openSvgFromDisk,
		saveSvgToDisk,
		saveSvgAsToDisk,
		type SkisseFileHandle
	} from '$lib/engine/diskFile.js';
	import { downloadBlob } from '$lib/engine/exportImport.js';
	import type { SkisseController } from '$lib/api/index.js';

	const EMPTY_SKISSE_SVG =
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600" data-skisse-version="1" data-skisse-bg="white" data-skisse-bg-color="#ffffff"></svg>';

	let ready = $state(false);
	let diskSupported = $state(false);
	let savedDraftSvg = $state<string | null>(null);
	let fileHandle = $state<SkisseFileHandle | null>(null);
	let fileName = $state<string>('');
	let isDirty = $state(false);
	let statusText = $state<string>('');
	let statusTimer: ReturnType<typeof setTimeout> | null = null;
	let fallbackInput: HTMLInputElement;
	let controller: SkisseController | null = null;

	function flashStatus(msg: string) {
		statusText = msg;
		if (statusTimer) clearTimeout(statusTimer);
		statusTimer = setTimeout(() => (statusText = ''), 2500);
	}

	onMount(() => {
		diskSupported = supportsDiskFile();
		const draft = loadLocalDraft();
		if (draft?.svg) savedDraftSvg = draft.svg;
		ready = true;
	});

	function handleNewDocument() {
		if (!controller) return;
		controller.loadSvg(EMPTY_SKISSE_SVG);
		fileHandle = null;
		fileName = '';
		isDirty = false;
		savedDraftSvg = null;
		clearLocalDraft();
		flashStatus('Nytt blankt dokument');
	}

	function handleRestoreDraft() {
		if (!controller || !savedDraftSvg) return;
		controller.loadSvg(savedDraftSvg);
		fileHandle = null;
		fileName = '';
		savedDraftSvg = null;
		isDirty = false;
		flashStatus('Gjenopprettet lokal kladd');
	}

	async function handleOpenFromDisk() {
		if (!diskSupported) {
			fallbackInput?.click();
			return;
		}
		try {
			const opened = await openSvgFromDisk();
			if (!opened || !controller) return;
			if (opened.kind === 'svg') {
				controller.loadSvg(opened.content);
				fileHandle = opened.handle;
				fileName = opened.name;
				savedDraftSvg = null;
				isDirty = false;
				flashStatus(`Åpnet ${opened.name}`);
			} else {
				fileHandle = null;
				fileName = opened.name.replace(/\.json$/i, '.svg');
				savedDraftSvg = null;
				flashStatus(`Åpnet ${opened.name} (lagres som SVG)`);
			}
		} catch (err) {
			console.error('Failed to open file from disk:', err);
			flashStatus('Kunne ikke åpne filen');
		}
	}

	function handleFallbackFile(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file || !controller) return;
		const reader = new FileReader();
		reader.onload = () => {
			if (typeof reader.result === 'string' && controller) {
				controller.loadSvg(reader.result);
				fileName = file.name;
				savedDraftSvg = null;
				isDirty = false;
				flashStatus(`Åpnet ${file.name}`);
			}
		};
		reader.readAsText(file);
		input.value = '';
	}

	async function handleSaveSvg(svg: string) {
		saveLocalDraft(svg);
		if (diskSupported) {
			try {
				const saved = await saveSvgToDisk(svg, fileHandle, fileName || 'skisse-diagram.svg');
				if (saved) {
					fileHandle = saved.handle;
					fileName = saved.name;
					isDirty = false;
					flashStatus(`Lagret til ${saved.name}`);
				}
			} catch (err) {
				console.error('Failed to save SVG to disk:', err);
				flashStatus('Kunne ikke lagre til disk');
			}
		} else {
			downloadBlob(
				new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
				fileName || 'skisse-diagram.svg'
			);
			isDirty = false;
			flashStatus(`Lastet ned ${fileName || 'skisse-diagram.svg'}`);
		}
	}

	async function handleSaveAs() {
		if (!controller || !diskSupported) return;
		const svg = controller.exportSvg();
		saveLocalDraft(svg);
		try {
			const saved = await saveSvgAsToDisk(svg, fileName || 'skisse-diagram.svg');
			if (saved) {
				fileHandle = saved.handle;
				fileName = saved.name;
				isDirty = false;
				flashStatus(`Lagret som ${saved.name}`);
			}
		} catch (err) {
			console.error('Failed to save SVG as:', err);
			flashStatus('Kunne ikke lagre fil');
		}
	}

	function handleReady(ctrl: SkisseController) {
		controller = ctrl;
		ctrl.subscribe((ev) => {
			if (ev.type === 'documentChanged') {
				saveLocalDraft(ctrl.exportSvg());
			}
		});
	}
</script>

<svelte:head>
	<title>{fileName ? `${fileName} — Skisse` : 'Skisse — Diagram & SVG'}</title>
</svelte:head>

<input
	bind:this={fallbackInput}
	type="file"
	accept=".svg,image/svg+xml"
	style="display:none"
	onchange={handleFallbackFile}
/>

<div class="standalone-shell">
	<div class="disk-bar">
		<div class="disk-left">
			<button type="button" class="disk-btn" onclick={handleNewDocument} title="Start med et nytt blankt dokument">
				<Icon name="plus" size={13} /> Ny skisse
			</button>
			<button type="button" class="disk-btn" onclick={handleOpenFromDisk} title="Åpne SVG-fil fra disk">
				<Icon name="folder" size={13} /> Åpne fra disk
			</button>
			<button
				type="button"
				class="disk-btn disk-btn-primary"
				onclick={() => controller && handleSaveSvg(controller.exportSvg())}
				title={fileHandle ? `Lagre direkte til ${fileName} (Ctrl+S)` : 'Lagre SVG til disk (Ctrl+S)'}
			>
				<Icon name="save" size={13} /> {fileHandle ? 'Lagre til disk' : 'Lagre SVG'}
			</button>
			{#if diskSupported && fileHandle}
				<button type="button" class="disk-btn" onclick={handleSaveAs} title="Lagre som ny SVG-fil">
					Lagre som...
				</button>
			{/if}
			{#if savedDraftSvg && !fileName && !isDirty}
				<button type="button" class="disk-btn" onclick={handleRestoreDraft} title="Åpne forrige lokale kladd">
					<Icon name="revert" size={13} /> Gjenopprett kladd
				</button>
			{/if}
		</div>

		<div class="disk-center">
			<span class="file-label" title={fileName || 'Blankt dokument'}>
				{fileName || 'Blankt dokument'}{#if isDirty}*{/if}
			</span>
			{#if statusText}
				<span class="status-pill">{statusText}</span>
			{/if}
		</div>
	</div>

	{#if ready}
		<div class="editor-wrap">
			<Skisse
				showFileNavigator={false}
				showToolbarFileActions={false}
				onSaveSvg={handleSaveSvg}
				onChange={(dirty) => (isDirty = dirty)}
				onReady={handleReady}
				height="100%"
			/>
		</div>
	{/if}
</div>

<style>
	.standalone-shell {
		display: flex;
		flex-direction: column;
		height: 100vh;
		width: 100vw;
		overflow: hidden;
		font-family: var(--skisse-font, 'Poppins', sans-serif);
	}
	.disk-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.35rem 0.85rem;
		background: var(--skisse-main-bg, #f8fafc);
		border-bottom: 1px solid var(--skisse-border, #e2e8f0);
		flex-shrink: 0;
	}
	.disk-left,
	.disk-center {
		display: flex;
		align-items: center;
		gap: 0.4rem;
	}
	.disk-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.25rem 0.6rem;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 5px;
		background: var(--skisse-card-bg, #ffffff);
		color: var(--skisse-text, #1e293b);
		font-size: 0.75rem;
		font-family: inherit;
		cursor: pointer;
	}
	.disk-btn:hover {
		background: var(--skisse-primary-light, #eff6ff);
		border-color: var(--skisse-primary, #2563eb);
		color: var(--skisse-primary, #2563eb);
	}
	.disk-btn-primary {
		background: var(--skisse-primary, #2563eb);
		border-color: var(--skisse-primary, #2563eb);
		color: #ffffff;
	}
	.disk-btn-primary:hover {
		background: var(--skisse-primary, #2563eb);
		color: #ffffff;
		filter: brightness(1.08);
	}
	.file-label {
		font-size: 0.78rem;
		font-weight: 500;
		color: var(--skisse-text-muted, #64748b);
	}
	.status-pill {
		font-size: 0.72rem;
		padding: 0.15rem 0.5rem;
		border-radius: 999px;
		background: #dcfce7;
		color: #166534;
	}
	.editor-wrap {
		flex: 1;
		min-height: 0;
	}
</style>
