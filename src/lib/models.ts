// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

export type SkisseVisibility = 'PRIVATE' | 'PUBLIC';

export type ShapeType = 'rectangle' | 'circle' | 'triangle' | 'diamond';
export type DashStyle = 'solid' | 'dashed' | 'dotted' | 'dash-dot';
export type ArrowCap = 'none' | 'arrow' | 'circle' | 'cross';
export type BackgroundMode = 'white' | 'transparent' | 'custom';
export type TextJustify = 'left' | 'center' | 'right';

export type RectConnectionSide = 'top' | 'right' | 'bottom' | 'left';
export type PolygonConnectionSide =
	| 'vertex-0'
	| 'vertex-1'
	| 'vertex-2'
	| 'vertex-3'
	| 'edge-0'
	| 'edge-1'
	| 'edge-2'
	| 'edge-3';
export type ConnectionSide = RectConnectionSide | PolygonConnectionSide;

export interface SkisseMeta {
	id: string;
	name: string;
	skisseFolderId: string | null;
	user: string;
	visibility: SkisseVisibility;
	createdDate: string;
	updatedDate: string;
	thumbnailUrl: string | null;
}

export interface SkisseFolder {
	id: string;
	name: string;
	parentSkisseFolderId: string | null;
	user: string;
	createdDate: string;
}

export interface SkissePayload {
	/** Paper.js-based JSON (v1 wrapper or legacy raw Paper.js JSON). */
	json?: string;
	/** Complete standalone SVG with data-skisse-* semantic attributes. */
	svg?: string;
	/** Optional PNG thumbnail generated on save. */
	pngBlob?: Blob | null;
}

export interface SkisseColorPreset {
	name: string;
	label: string;
	fill: string;
	stroke: string;
}

export const SKISSE_COLOR_PRESETS: readonly SkisseColorPreset[] = [
	{ name: 'default', label: 'Standard', fill: '#ffffff', stroke: '#1e293b' },
	{ name: 'blue', label: 'Blå', fill: '#dbeafe', stroke: '#2563eb' },
	{ name: 'green', label: 'Grønn', fill: '#dcfce7', stroke: '#16a34a' },
	{ name: 'yellow', label: 'Gul', fill: '#fef9c3', stroke: '#ca8a04' },
	{ name: 'red', label: 'Rød', fill: '#fee2e2', stroke: '#dc2626' },
	{ name: 'purple', label: 'Lilla', fill: '#f3e8ff', stroke: '#9333ea' },
	{ name: 'orange', label: 'Oransje', fill: '#ffedd5', stroke: '#ea580c' },
	{ name: 'teal', label: 'Turkis', fill: '#e0f2fe', stroke: '#0891b2' },
	{ name: 'gray', label: 'Grå', fill: '#f1f5f9', stroke: '#64748b' },
	{ name: 'dark', label: 'Mørk', fill: '#1e293b', stroke: '#0f172a' }
] as const;

export const DEFAULT_FONT_FAMILY = 'Poppins, sans-serif';

export const SKISSE_FONTS: ReadonlyArray<{ value: string; label: string }> = [
	{ value: 'Poppins, sans-serif', label: 'Poppins' },
	{ value: 'Arial, Helvetica, sans-serif', label: 'Arial' },
	{ value: 'Verdana, Geneva, sans-serif', label: 'Verdana' },
	{ value: "'Trebuchet MS', sans-serif", label: 'Trebuchet' },
	{ value: 'Georgia, serif', label: 'Georgia' },
	{ value: "'Palatino Linotype', Palatino, serif", label: 'Palatino' },
	{ value: "'Times New Roman', Times, serif", label: 'Times New Roman' },
	{ value: "'Courier New', Courier, monospace", label: 'Courier New' },
	{ value: "'Lucida Console', Monaco, monospace", label: 'Lucida Console' },
	{ value: 'Impact, sans-serif', label: 'Impact' },
	{ value: "'Comic Sans MS', cursive", label: 'Comic Sans' }
];

export function dashStyleToArray(style?: string): number[] {
	switch (style) {
		case 'dashed':
			return [10, 5];
		case 'dotted':
			return [2, 4];
		case 'dash-dot':
			return [10, 4, 2, 4];
		default:
			return [];
	}
}

export function getValidSidesForShape(type: ShapeType): ConnectionSide[] {
	if (type === 'triangle') {
		return ['vertex-0', 'edge-0', 'vertex-1', 'edge-1', 'vertex-2', 'edge-2'];
	}
	if (type === 'diamond') {
		return [
			'vertex-0',
			'edge-0',
			'vertex-1',
			'edge-1',
			'vertex-2',
			'edge-2',
			'vertex-3',
			'edge-3'
		];
	}
	return ['top', 'right', 'bottom', 'left'];
}
