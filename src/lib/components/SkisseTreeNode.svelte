<!-- Copyright (C) 2026 Skaperiet — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
	import SkisseTreeNode from './SkisseTreeNode.svelte';
	import Icon from './icons/Icon.svelte';

	export interface TreeNodeData {
		type: 'folder' | 'skisse';
		id: string;
		name: string;
		children: TreeNodeData[];
		visibility?: string;
	}

	let {
		node,
		depth = 0,
		currentSkisseId = '',
		expandedFolderIds = new Set<string>(),
		onSelect = (_id: string) => {},
		onContextAction = (_action: string, _type: string, _id: string) => {}
	}: {
		node: TreeNodeData;
		depth: number;
		currentSkisseId: string;
		expandedFolderIds: Set<string>;
		onSelect: (id: string) => void;
		onContextAction: (action: string, type: string, id: string) => void;
	} = $props();

	let expanded = $state(false);
	let showContextMenu = $state(false);

	$effect(() => {
		if (node.type === 'folder' && expandedFolderIds.has(node.id)) {
			expanded = true;
		}
	});

	function handleSelect() {
		if (node.type === 'skisse') {
			onSelect(node.id);
		} else {
			expanded = !expanded;
		}
	}

	function handleContextToggle(event: MouseEvent) {
		event.stopPropagation();
		showContextMenu = !showContextMenu;
	}

	function handleAction(action: string) {
		showContextMenu = false;
		onContextAction(action, node.type, node.id);
	}

	let isActive = $derived(node.type === 'skisse' && node.id === currentSkisseId);
</script>

<svelte:window onclick={() => (showContextMenu = false)} />

<div class="tree-node">
	<div
		class="node-row"
		class:active={isActive}
		style="padding-left: {depth * 16 + 6}px"
		onclick={handleSelect}
		onkeydown={(e) => {
			if (e.key === 'Enter') handleSelect();
		}}
		role="treeitem"
		tabindex="0"
		aria-selected={isActive}
	>
		<span class="node-icon">
			{#if node.type === 'folder'}
				<Icon name="folder" size={14} />
			{:else}
				<Icon name="file" size={14} />
				{#if node.visibility === 'PUBLIC'}
					<span class="public-badge"><Icon name="globe" size={9} /></span>
				{/if}
			{/if}
		</span>
		<span class="node-label" title={node.name}>{node.name}</span>
		<button class="context-btn" title="Handlinger" aria-label="Handlinger" onclick={handleContextToggle}>
			<Icon name="more" size={13} />
		</button>
	</div>

	{#if showContextMenu}
		<div class="context-menu" style="margin-left: {depth * 16 + 24}px">
			<button class="context-item" onclick={() => handleAction('rename')}>
				<Icon name="edit" size={13} /> Gi nytt navn
			</button>
			{#if node.type === 'skisse'}
				<button class="context-item" onclick={() => handleAction('moveToFolder')}>
					<Icon name="folder" size={13} /> Flytt til mappe
				</button>
				<button class="context-item" onclick={() => handleAction('exportSvg')}>
					<Icon name="file-code" size={13} /> Eksporter SVG
				</button>
				<button class="context-item" onclick={() => handleAction('importSvg')}>
					<Icon name="upload" size={13} /> Importer SVG
				</button>
				<button class="context-item" onclick={() => handleAction('exportPng')}>
					<Icon name="image" size={13} /> Eksporter PNG
				</button>
				<button class="context-item" onclick={() => handleAction('exportJson')}>
					<Icon name="download" size={13} /> Eksporter JSON
				</button>
				<button class="context-item" onclick={() => handleAction('importJson')}>
					<Icon name="upload" size={13} /> Importer JSON
				</button>
			{/if}
			<button class="context-item context-item-danger" onclick={() => handleAction('delete')}>
				<Icon name="trash" size={13} /> Slett
			</button>
		</div>
	{/if}

	{#if node.type === 'folder' && expanded && node.children?.length > 0}
		<div class="node-children">
			{#each node.children as child (child.id)}
				<SkisseTreeNode
					node={child}
					depth={depth + 1}
					{currentSkisseId}
					{expandedFolderIds}
					{onSelect}
					{onContextAction}
				/>
			{/each}
		</div>
	{/if}
</div>

<style>
	.tree-node {
		font-family: var(--skisse-font, 'Poppins', sans-serif);
	}
	.node-row {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		width: 100%;
		height: 28px;
		padding-right: 4px;
		border: none;
		background: transparent;
		color: var(--skisse-text, var(--text-primary, #1e293b));
		font-size: 0.8rem;
		cursor: pointer;
		white-space: nowrap;
		overflow: hidden;
		text-align: left;
		box-sizing: border-box;
	}
	.node-row:hover {
		background: var(--skisse-primary-light, #eff6ff);
	}
	.node-row.active {
		background: var(--skisse-primary-light, #eff6ff);
		color: var(--skisse-primary, #2563eb);
		font-weight: 500;
	}
	.node-icon {
		display: flex;
		align-items: center;
		flex-shrink: 0;
		color: var(--skisse-text-muted, #64748b);
		position: relative;
	}
	.node-row.active .node-icon {
		color: var(--skisse-primary, #2563eb);
	}
	.public-badge {
		color: var(--skisse-primary, #2563eb);
		position: absolute;
		bottom: -3px;
		right: -5px;
		display: flex;
	}
	.node-label {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		min-width: 0;
	}
	.context-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		border: none;
		border-radius: 3px;
		background: transparent;
		color: var(--skisse-text-muted, #64748b);
		cursor: pointer;
		flex-shrink: 0;
		opacity: 0;
	}
	.node-row:hover .context-btn {
		opacity: 1;
	}
	.context-btn:hover {
		background: var(--skisse-border, #e2e8f0);
	}
	.context-menu {
		display: flex;
		flex-direction: column;
		background: var(--skisse-card-bg, #ffffff);
		border: 1px solid var(--skisse-border, #e2e8f0);
		border-radius: 6px;
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
		padding: 0.2rem;
		z-index: 50;
		min-width: 145px;
	}
	.context-item {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.35rem 0.6rem;
		border: none;
		background: transparent;
		color: var(--skisse-text, #1e293b);
		font-family: inherit;
		font-size: 0.75rem;
		cursor: pointer;
		border-radius: 4px;
		white-space: nowrap;
		text-align: left;
	}
	.context-item:hover {
		background: var(--skisse-primary-light, #eff6ff);
	}
	.context-item-danger:hover {
		background: #fde8e8;
		color: var(--skisse-delete, #dc2626);
	}
</style>
