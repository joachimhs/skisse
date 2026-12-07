<!-- Copyright (C) 2026 Skaperiet — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
	import type { SkisseFolder, SkisseMeta } from '../models.js';
	import SkisseTreeNode, { type TreeNodeData } from './SkisseTreeNode.svelte';
	import Icon from './icons/Icon.svelte';

	let {
		currentSkisseId = '',
		skisser = [] as SkisseMeta[],
		folders = [] as SkisseFolder[],
		panelOpen = $bindable(true),
		onSkisseSelected = (_id: string) => {},
		onNewSkisse = () => {},
		onDeleteSkisse = (_id: string) => {},
		onRenameSkisse = (_id: string, _newName: string) => {},
		onCreateFolder = (_name: string, _parentId: string | null) => {},
		onRenameFolder = (_id: string, _newName: string) => {},
		onDeleteFolder = (_id: string) => {},
		onMoveSkisse = (_skisseId: string, _folderId: string | null) => {},
		isDirty = false,
		isSaving = false,
		onSave = () => {},
		currentSkisseName = '',
		onExportSvg = (_id: string) => {},
		onImportSvg = (_id: string) => {},
		onExportPng = (_id: string) => {},
		onExportJson = (_id: string) => {},
		onImportJson = (_id: string) => {},
		onRevert = () => {},
		isAuthenticated = false
	}: {
		currentSkisseId: string;
		skisser: SkisseMeta[];
		folders: SkisseFolder[];
		panelOpen: boolean;
		onSkisseSelected: (id: string) => void;
		onNewSkisse: () => void;
		onDeleteSkisse: (id: string) => void;
		onRenameSkisse: (id: string, newName: string) => void;
		onCreateFolder: (name: string, parentId: string | null) => void;
		onRenameFolder: (id: string, newName: string) => void;
		onDeleteFolder: (id: string) => void;
		onMoveSkisse: (skisseId: string, folderId: string | null) => void;
		isDirty: boolean;
		isSaving: boolean;
		onSave: () => void;
		currentSkisseName: string;
		onExportSvg: (id: string) => void;
		onImportSvg: (id: string) => void;
		onExportPng: (id: string) => void;
		onExportJson: (id: string) => void;
		onImportJson: (id: string) => void;
		onRevert: () => void;
		isAuthenticated: boolean;
	} = $props();

	let renamingType: 'skisse' | 'folder' | null = $state(null);
	let renamingId: string | null = $state(null);
	let renamingValue = $state('');
	let creatingFolder = $state(false);
	let newFolderName = $state('');
	let newFolderInput: HTMLInputElement | undefined = $state(undefined);
	let renameInput: HTMLInputElement | undefined = $state(undefined);
	let movingSkisseId: string | null = $state(null);

	let tree = $derived.by(() => {
		const folderMap = new Map<string, TreeNodeData>();
		for (const folder of folders) {
			folderMap.set(folder.id, { type: 'folder', id: folder.id, name: folder.name, children: [] });
		}
		const rootNodes: TreeNodeData[] = [];
		for (const folder of folders) {
			const node = folderMap.get(folder.id)!;
			if (folder.parentSkisseFolderId && folderMap.has(folder.parentSkisseFolderId)) {
				folderMap.get(folder.parentSkisseFolderId)!.children.push(node);
			} else {
				rootNodes.push(node);
			}
		}
		for (const skisse of skisser) {
			const node: TreeNodeData = {
				type: 'skisse',
				id: skisse.id,
				name: skisse.name,
				children: [],
				visibility: skisse.visibility
			};
			if (skisse.skisseFolderId && folderMap.has(skisse.skisseFolderId)) {
				folderMap.get(skisse.skisseFolderId)!.children.push(node);
			} else {
				rootNodes.push(node);
			}
		}
		const sortNodes = (nodes: TreeNodeData[]) => {
			nodes.sort((a, b) => {
				if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
				return a.name.localeCompare(b.name, 'nb');
			});
			for (const n of nodes) {
				if (n.children.length > 0) sortNodes(n.children);
			}
		};
		sortNodes(rootNodes);
		return rootNodes;
	});

	let expandedFolderIds = $derived.by(() => {
		const set = new Set<string>();
		const current = skisser.find((s) => s.id === currentSkisseId);
		let folderId = current?.skisseFolderId ?? null;
		const folderById = new Map(folders.map((f) => [f.id, f]));
		while (folderId && !set.has(folderId)) {
			set.add(folderId);
			folderId = folderById.get(folderId)?.parentSkisseFolderId ?? null;
		}
		return set;
	});

	function startCreateFolder() {
		creatingFolder = true;
		newFolderName = '';
		setTimeout(() => newFolderInput?.focus(), 0);
	}

	function confirmCreateFolder() {
		const trimmed = newFolderName.trim();
		if (trimmed) onCreateFolder(trimmed, null);
		creatingFolder = false;
		newFolderName = '';
	}

	function handleContextAction(action: string, type: string, id: string) {
		if (action === 'rename') {
			const existing =
				type === 'folder' ? folders.find((f) => f.id === id)?.name : skisser.find((s) => s.id === id)?.name;
			renamingType = type as 'skisse' | 'folder';
			renamingId = id;
			renamingValue = existing || '';
			setTimeout(() => {
				renameInput?.focus();
				renameInput?.select();
			}, 0);
		} else if (action === 'delete') {
			if (type === 'folder') onDeleteFolder(id);
			else onDeleteSkisse(id);
		} else if (action === 'moveToFolder') {
			movingSkisseId = id;
		} else if (action === 'exportSvg') {
			onExportSvg(id);
		} else if (action === 'importSvg') {
			onImportSvg(id);
		} else if (action === 'exportPng') {
			onExportPng(id);
		} else if (action === 'exportJson') {
			onExportJson(id);
		} else if (action === 'importJson') {
			onImportJson(id);
		}
	}

	function confirmRename() {
		const trimmed = renamingValue.trim();
		if (trimmed && renamingId) {
			if (renamingType === 'folder') onRenameFolder(renamingId, trimmed);
			else onRenameSkisse(renamingId, trimmed);
		}
		renamingType = null;
		renamingId = null;
	}
</script>

<div class="nav-container" class:nav-collapsed={!panelOpen}>
	<button
		class="nav-toggle"
		title={panelOpen ? 'Skjul filer' : 'Vis filer'}
		aria-label={panelOpen ? 'Skjul filer' : 'Vis filer'}
		onclick={() => (panelOpen = !panelOpen)}
	>
		<Icon name={panelOpen ? 'chevron-left' : 'chevron-right'} size={14} />
	</button>

	{#if panelOpen}
		<div class="nav-panel">
			<div class="nav-header">
				<span class="nav-title">Mine skisser</span>
				{#if isAuthenticated}
					<div class="nav-actions">
						<button class="icon-btn" title="Ny skisse" aria-label="Ny skisse" onclick={onNewSkisse}>
							<Icon name="plus" size={14} />
						</button>
						<button class="icon-btn" title="Ny mappe" aria-label="Ny mappe" onclick={startCreateFolder}>
							<Icon name="folder-plus" size={14} />
						</button>
					</div>
				{/if}
			</div>

			{#if isAuthenticated}
				<div class="save-bar">
					<button class="save-btn" onclick={onSave} disabled={isSaving}>
						<Icon name="save" size={13} />
						<span>{isSaving ? 'Lagrer...' : isDirty ? 'Lagre *' : 'Lagre'}</span>
					</button>
					{#if currentSkisseId && isDirty}
						<button class="icon-btn" title="Tilbakestill til sist lagret" onclick={onRevert}>
							<Icon name="revert" size={13} />
						</button>
					{/if}
				</div>

				{#if currentSkisseName}
					<div class="active-name" title={currentSkisseName}>{currentSkisseName}</div>
				{/if}

				{#if creatingFolder}
					<div class="inline-form">
						<input
							bind:this={newFolderInput}
							bind:value={newFolderName}
							placeholder="Mappenavn..."
							onkeydown={(e) => {
								if (e.key === 'Enter') confirmCreateFolder();
								if (e.key === 'Escape') creatingFolder = false;
							}}
						/>
						<button onclick={confirmCreateFolder}>OK</button>
					</div>
				{/if}

				{#if renamingId}
					<div class="inline-form">
						<input
							bind:this={renameInput}
							bind:value={renamingValue}
							placeholder="Nytt navn..."
							onkeydown={(e) => {
								if (e.key === 'Enter') confirmRename();
								if (e.key === 'Escape') renamingId = null;
							}}
						/>
						<button onclick={confirmRename}>OK</button>
					</div>
				{/if}

				{#if movingSkisseId}
					<div class="inline-form">
						<select
							onchange={(e) => {
								const v = (e.target as HTMLSelectElement).value;
								if (movingSkisseId) onMoveSkisse(movingSkisseId, v === '' ? null : v);
								movingSkisseId = null;
							}}
						>
							<option value="">Velg mappe...</option>
							<option value="">Rot (ingen mappe)</option>
							{#each folders as f}
								<option value={f.id}>{f.name}</option>
							{/each}
						</select>
						<button onclick={() => (movingSkisseId = null)}>Avbryt</button>
					</div>
				{/if}

				<div class="tree-list" role="tree">
					{#each tree as node (node.id)}
						<SkisseTreeNode
							{node}
							depth={0}
							{currentSkisseId}
							{expandedFolderIds}
							onSelect={onSkisseSelected}
							onContextAction={handleContextAction}
						/>
					{/each}
					{#if tree.length === 0}
						<div class="empty-hint">Ingen lagrede skisser ennå.</div>
					{/if}
				</div>
			{:else}
				<div class="guest-box">
					<p>Logg inn for å lagre skisser i skyen, eller eksporter direkte som SVG/PNG.</p>
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	.nav-container {
		position: relative;
		display: flex;
		flex-shrink: 0;
		width: 230px;
		background: var(--skisse-card-bg, var(--card-bg, #ffffff));
		border-right: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
		font-family: var(--skisse-font, 'Poppins', sans-serif);
		transition: width 0.15s ease;
	}
	.nav-container.nav-collapsed {
		width: 0;
		border-right: none;
	}
	.nav-toggle {
		position: absolute;
		top: 50%;
		right: -20px;
		transform: translateY(-50%);
		width: 20px;
		height: 44px;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-left: none;
		border-radius: 0 6px 6px 0;
		background: var(--skisse-card-bg, #ffffff);
		color: var(--skisse-text-muted, #64748b);
		cursor: pointer;
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 30;
	}
	.nav-panel {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100%;
		overflow: hidden;
	}
	.nav-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.65rem 0.75rem;
		border-bottom: 1px solid var(--skisse-border, #e2e8f0);
	}
	.nav-title {
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--skisse-text, #1e293b);
	}
	.nav-actions {
		display: flex;
		gap: 0.25rem;
	}
	.icon-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 26px;
		height: 26px;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 4px;
		background: transparent;
		color: var(--skisse-text, #1e293b);
		cursor: pointer;
	}
	.icon-btn:hover {
		background: var(--skisse-primary-light, #eff6ff);
		color: var(--skisse-primary, #2563eb);
	}
	.save-bar {
		display: flex;
		gap: 0.35rem;
		padding: 0.5rem 0.75rem;
		border-bottom: 1px solid var(--skisse-border, #e2e8f0);
	}
	.save-btn {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		padding: 0.35rem 0.6rem;
		border: 1px solid var(--skisse-primary, #2563eb);
		border-radius: 5px;
		background: var(--skisse-primary, #2563eb);
		color: #ffffff;
		font-size: 0.76rem;
		font-family: inherit;
		cursor: pointer;
	}
	.save-btn:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.active-name {
		padding: 0.35rem 0.75rem;
		font-size: 0.74rem;
		color: var(--skisse-text-muted, #64748b);
		border-bottom: 1px solid var(--skisse-border, #e2e8f0);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.inline-form {
		display: flex;
		gap: 0.25rem;
		padding: 0.4rem 0.5rem;
		border-bottom: 1px solid var(--skisse-border, #e2e8f0);
	}
	.inline-form input,
	.inline-form select {
		flex: 1;
		min-width: 0;
		font-size: 0.75rem;
		padding: 0.25rem 0.4rem;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 4px;
		font-family: inherit;
	}
	.inline-form button {
		font-size: 0.72rem;
		padding: 0.25rem 0.45rem;
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 4px;
		background: var(--skisse-primary-light, #eff6ff);
		color: var(--skisse-primary, #2563eb);
		cursor: pointer;
	}
	.tree-list {
		flex: 1;
		overflow-y: auto;
		padding: 0.35rem 0;
	}
	.empty-hint,
	.guest-box {
		padding: 1rem 0.75rem;
		font-size: 0.76rem;
		color: var(--skisse-text-muted, #64748b);
		line-height: 1.45;
	}
</style>
