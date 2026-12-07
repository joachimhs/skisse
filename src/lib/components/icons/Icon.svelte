<!-- Copyright (C) 2026 Skaperiet — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
	export type IconName =
		| 'pointer'
		| 'select-box'
		| 'rectangle'
		| 'circle'
		| 'triangle'
		| 'diamond'
		| 'arrow'
		| 'text'
		| 'image'
		| 'undo'
		| 'redo'
		| 'trash'
		| 'download'
		| 'upload'
		| 'maximize'
		| 'minimize'
		| 'lock'
		| 'plus'
		| 'minus'
		| 'expand'
		| 'keyboard'
		| 'close'
		| 'group'
		| 'ungroup'
		| 'arrows-move'
		| 'warning'
		| 'save'
		| 'folder'
		| 'folder-plus'
		| 'file'
		| 'file-code'
		| 'edit'
		| 'copy'
		| 'check'
		| 'chevron-left'
		| 'chevron-right'
		| 'chevron-down'
		| 'globe'
		| 'lock-closed'
		| 'revert'
		| 'layers-front'
		| 'layers-back'
		| 'layers-up'
		| 'layers-down'
		| 'more';

	let { name, size = 16, class: className = '' }: { name: IconName; size?: number; class?: string } =
		$props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2"
	stroke-linecap="round"
	stroke-linejoin="round"
	class={className}
	aria-hidden="true"
>
	{#if name === 'pointer'}
		<path d="M4 4l7.07 17 2.51-7.39L21 11.07z" />
	{:else if name === 'select-box'}
		<rect x="4" y="4" width="16" height="16" stroke-dasharray="3 3" />
	{:else if name === 'rectangle'}
		<rect x="3" y="5" width="18" height="14" rx="2" />
	{:else if name === 'circle'}
		<circle cx="12" cy="12" r="9" />
	{:else if name === 'triangle'}
		<polygon points="12 4 21 19 3 19" />
	{:else if name === 'diamond'}
		<polygon points="12 3 21 12 12 21 3 12" />
	{:else if name === 'arrow'}
		<line x1="4" y1="12" x2="19" y2="12" />
		<polyline points="14 7 19 12 14 17" />
	{:else if name === 'text'}
		<polyline points="4 7 4 4 20 4 20 7" />
		<line x1="9" y1="20" x2="15" y2="20" />
		<line x1="12" y1="4" x2="12" y2="20" />
	{:else if name === 'image'}
		<rect x="3" y="3" width="18" height="18" rx="2" />
		<circle cx="8.5" cy="8.5" r="1.5" />
		<polyline points="21 15 16 10 5 21" />
	{:else if name === 'undo'}
		<path d="M3 7v6h6" />
		<path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
	{:else if name === 'redo'}
		<path d="M21 7v6h-6" />
		<path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" />
	{:else if name === 'trash'}
		<polyline points="3 6 5 6 21 6" />
		<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
		<path d="M10 11v6" />
		<path d="M14 11v6" />
		<path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
	{:else if name === 'download'}
		<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
		<polyline points="7 10 12 15 17 10" />
		<line x1="12" y1="15" x2="12" y2="3" />
	{:else if name === 'upload'}
		<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
		<polyline points="17 8 12 3 7 8" />
		<line x1="12" y1="3" x2="12" y2="15" />
	{:else if name === 'maximize'}
		<polyline points="15 3 21 3 21 9" />
		<polyline points="9 21 3 21 3 15" />
		<line x1="21" y1="3" x2="14" y2="10" />
		<line x1="3" y1="21" x2="10" y2="14" />
	{:else if name === 'minimize'}
		<polyline points="4 14 10 14 10 20" />
		<polyline points="20 10 14 10 14 4" />
		<line x1="14" y1="10" x2="21" y2="3" />
		<line x1="3" y1="21" x2="10" y2="14" />
	{:else if name === 'lock' || name === 'lock-closed'}
		<rect x="5" y="11" width="14" height="10" rx="2" />
		<path d="M8 11V7a4 4 0 0 1 8 0v4" />
	{:else if name === 'plus'}
		<line x1="12" y1="5" x2="12" y2="19" />
		<line x1="5" y1="12" x2="19" y2="12" />
	{:else if name === 'minus'}
		<line x1="5" y1="12" x2="19" y2="12" />
	{:else if name === 'expand'}
		<polyline points="15 3 21 3 21 9" />
		<polyline points="9 3 3 3 3 9" />
		<polyline points="21 15 21 21 15 21" />
		<polyline points="3 15 3 21 9 21" />
	{:else if name === 'keyboard'}
		<rect x="2" y="5" width="20" height="14" rx="2" />
		<line x1="6" y1="9" x2="6.01" y2="9" />
		<line x1="10" y1="9" x2="10.01" y2="9" />
		<line x1="14" y1="9" x2="14.01" y2="9" />
		<line x1="18" y1="9" x2="18.01" y2="9" />
		<line x1="7" y1="15" x2="17" y2="15" />
	{:else if name === 'close'}
		<line x1="18" y1="6" x2="6" y2="18" />
		<line x1="6" y1="6" x2="18" y2="18" />
	{:else if name === 'group'}
		<rect x="3" y="3" width="8" height="8" rx="1" />
		<rect x="13" y="13" width="8" height="8" rx="1" />
		<path d="M11 7h4a2 2 0 0 1 2 2v4" />
	{:else if name === 'ungroup'}
		<rect x="3" y="3" width="8" height="8" rx="1" />
		<rect x="13" y="13" width="8" height="8" rx="1" />
		<line x1="16" y1="4" x2="20" y2="8" />
		<line x1="20" y1="4" x2="16" y2="8" />
	{:else if name === 'arrows-move'}
		<polyline points="5 9 2 12 5 15" />
		<polyline points="9 5 12 2 15 5" />
		<polyline points="15 19 12 22 9 19" />
		<polyline points="19 9 22 12 19 15" />
		<line x1="2" y1="12" x2="22" y2="12" />
		<line x1="12" y1="2" x2="12" y2="22" />
	{:else if name === 'warning'}
		<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
		<line x1="12" y1="9" x2="12" y2="13" />
		<line x1="12" y1="17" x2="12.01" y2="17" />
	{:else if name === 'save'}
		<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
		<polyline points="17 21 17 13 7 13 7 21" />
		<polyline points="7 3 7 8 15 8" />
	{:else if name === 'folder'}
		<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
	{:else if name === 'folder-plus'}
		<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
		<line x1="12" y1="11" x2="12" y2="17" />
		<line x1="9" y1="14" x2="15" y2="14" />
	{:else if name === 'file'}
		<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
		<polyline points="14 2 14 8 20 8" />
	{:else if name === 'file-code'}
		<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
		<polyline points="14 2 14 8 20 8" />
		<polyline points="10 13 8 15 10 17" />
		<polyline points="14 13 16 15 14 17" />
	{:else if name === 'edit'}
		<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
		<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
	{:else if name === 'copy'}
		<rect x="9" y="9" width="13" height="13" rx="2" />
		<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
	{:else if name === 'check'}
		<polyline points="20 6 9 17 4 12" />
	{:else if name === 'chevron-left'}
		<polyline points="15 18 9 12 15 6" />
	{:else if name === 'chevron-right'}
		<polyline points="9 18 15 12 9 6" />
	{:else if name === 'chevron-down'}
		<polyline points="6 9 12 15 18 9" />
	{:else if name === 'globe'}
		<circle cx="12" cy="12" r="10" />
		<line x1="2" y1="12" x2="22" y2="12" />
		<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
	{:else if name === 'revert'}
		<polyline points="1 4 1 10 7 10" />
		<path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
	{:else if name === 'layers-front'}
		<polyline points="17 11 12 6 7 11" />
		<polyline points="17 18 12 13 7 18" />
	{:else if name === 'layers-back'}
		<polyline points="7 13 12 18 17 13" />
		<polyline points="7 6 12 11 17 6" />
	{:else if name === 'layers-up'}
		<polyline points="18 15 12 9 6 15" />
	{:else if name === 'layers-down'}
		<polyline points="6 9 12 15 18 9" />
	{:else if name === 'more'}
		<circle cx="12" cy="5" r="1" />
		<circle cx="12" cy="12" r="1" />
		<circle cx="12" cy="19" r="1" />
	{/if}
</svg>
