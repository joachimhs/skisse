// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type {
	ArrowCap,
	BackgroundMode,
	ConnectionSide,
	DashStyle,
	ShapeType,
	TextJustify
} from '../models.js';
import { parseHtmlStringToRuns } from '../engine/textEditing.js';

export interface Point2D {
	x: number;
	y: number;
}

export interface Rect2D {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface SceneTextStyle {
	fontFamily: string;
	color: string;
	fontSize?: number;
	justify?: TextJustify;
}

export interface SceneShape {
	kind: 'shape';
	id: string;
	type: ShapeType;
	x: number;
	y: number;
	width: number;
	height: number;
	fill: string;
	stroke: string;
	strokeWidth: number;
	noFill: boolean;
	dashStyle: DashStyle;
	cornerRadius: number;
	opacity: number; // 0..100
	groupId?: string;
	label?: {
		id: string;
		html: string;
		fontFamily: string;
		color: string;
		fontSize?: number;
	};
}

export interface ArrowEndpointRef {
	id: string;
	side: ConnectionSide;
}

export interface SceneArrow {
	kind: 'arrow';
	id: string;
	from: Point2D;
	to: Point2D;
	fromRef?: ArrowEndpointRef | null;
	toRef?: ArrowEndpointRef | null;
	bendOffset: Point2D;
	startCap: ArrowCap;
	endCap: ArrowCap;
	stroke: string;
	strokeWidth: number;
	dashStyle: DashStyle;
	opacity: number; // 0..100
	groupId?: string;
	label?: {
		id: string;
		html: string;
		fontFamily: string;
		color: string;
		fontSize?: number;
	};
}

export interface SceneFreeText {
	kind: 'text';
	id: string;
	x: number;
	y: number;
	html: string;
	fontFamily: string;
	color: string;
	fontSize?: number;
	justify: TextJustify;
	opacity: number; // 0..100
	groupId?: string;
}

export interface SceneImage {
	kind: 'image';
	id: string;
	x: number;
	y: number;
	width: number;
	height: number;
	href: string;
	opacity: number; // 0..100
	groupId?: string;
}

export type SceneItem = SceneShape | SceneArrow | SceneFreeText | SceneImage;

export interface SkisseScene {
	version: 1;
	background: BackgroundMode;
	backgroundCustomColor: string;
	items: SceneItem[];
}

export function createEmptyScene(): SkisseScene {
	return {
		version: 1,
		background: 'white',
		backgroundCustomColor: '#f0f4f8',
		items: []
	};
}

/** Vertices of a triangle or diamond matching Paper.js RegularPolygon(3) / diamond creation. */
export function getShapePolygonVertices(shape: SceneShape): Point2D[] {
	const cx = shape.x + shape.width / 2;
	const cy = shape.y + shape.height / 2;
	const hw = shape.width / 2;
	const hh = shape.height / 2;

	if (shape.type === 'diamond') {
		return [
			{ x: cx, y: cy - hh }, // vertex-0 (top)
			{ x: cx + hw, y: cy }, // vertex-1 (right)
			{ x: cx, y: cy + hh }, // vertex-2 (bottom)
			{ x: cx - hw, y: cy } // vertex-3 (left)
		];
	}

	if (shape.type === 'triangle') {
		const r = Math.min(shape.width, shape.height) / 2;
		// Paper.js RegularPolygon(sides: 3) starts at top (-90 deg) and goes clockwise
		return [0, 1, 2].map((i) => {
			const angle = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
			return {
				x: cx + r * Math.cos(angle),
				y: cy + r * Math.sin(angle)
			};
		});
	}

	return [
		{ x: shape.x, y: shape.y },
		{ x: shape.x + shape.width, y: shape.y },
		{ x: shape.x + shape.width, y: shape.y + shape.height },
		{ x: shape.x, y: shape.y + shape.height }
	];
}

/** Compute exact connection point on a shape for a given ConnectionSide. */
export function getSceneConnectionPoint(shape: SceneShape, side: string): Point2D | null {
	const cx = shape.x + shape.width / 2;
	const cy = shape.y + shape.height / 2;

	if (shape.type === 'triangle' || shape.type === 'diamond') {
		const verts = getShapePolygonVertices(shape);
		if (side.startsWith('vertex-')) {
			const idx = Number(side.slice(7));
			if (Number.isInteger(idx) && idx >= 0 && idx < verts.length) return verts[idx];
		}
		if (side.startsWith('edge-')) {
			const idx = Number(side.slice(5));
			if (Number.isInteger(idx) && idx >= 0 && idx < verts.length) {
				const a = verts[idx];
				const b = verts[(idx + 1) % verts.length];
				return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
			}
		}
	}

	switch (side) {
		case 'top':
			return { x: cx, y: shape.y };
		case 'right':
			return { x: shape.x + shape.width, y: cy };
		case 'bottom':
			return { x: cx, y: shape.y + shape.height };
		case 'left':
			return { x: shape.x, y: cy };
		default:
			return null;
	}
}

/** Resolve arrow from/to coordinates against connected shapes in the scene. */
export function resolveArrowEndpoints(
	scene: SkisseScene,
	arrow: SceneArrow
): { from: Point2D; to: Point2D; mid: Point2D } {
	let from = { ...arrow.from };
	let to = { ...arrow.to };

	if (arrow.fromRef) {
		const shape = scene.items.find(
			(it): it is SceneShape => it.kind === 'shape' && it.id === arrow.fromRef!.id
		);
		if (shape) {
			const pt = getSceneConnectionPoint(shape, arrow.fromRef.side);
			if (pt) from = pt;
		}
	}
	if (arrow.toRef) {
		const shape = scene.items.find(
			(it): it is SceneShape => it.kind === 'shape' && it.id === arrow.toRef!.id
		);
		if (shape) {
			const pt = getSceneConnectionPoint(shape, arrow.toRef.side);
			if (pt) to = pt;
		}
	}

	const mid = {
		x: (from.x + to.x) / 2 + (arrow.bendOffset?.x ?? 0),
		y: (from.y + to.y) / 2 + (arrow.bendOffset?.y ?? 0)
	};

	return { from, to, mid };
}

/** Estimate rendered text bounding box (DOM-independent, accurate enough for SVG backdrops & diagnostics). */
export function estimateTextBox(html: string, fontSize = 14): { width: number; height: number } {
	const lines = parseHtmlStringToRuns(html);
	const charW = fontSize * 0.58;
	let maxChars = 0;
	for (const line of lines) {
		const len = line.reduce((acc, r) => acc + r.text.length * (r.bold ? 1.07 : 1), 0);
		if (len > maxChars) maxChars = len;
	}
	const lineHeight = fontSize * 1.5;
	const width = Math.max(20, Math.ceil(maxChars * charW) + 8);
	const height = Math.max(fontSize + 6, Math.ceil(Math.max(1, lines.length) * lineHeight));
	return { width, height };
}

/** Compute tight bounding box of all items in a scene. */
export function getSceneBounds(scene: SkisseScene): Rect2D | null {
	if (scene.items.length === 0) return null;
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;

	const include = (x: number, y: number) => {
		if (x < minX) minX = x;
		if (y < minY) minY = y;
		if (x > maxX) maxX = x;
		if (y > maxY) maxY = y;
	};

	for (const item of scene.items) {
		if (item.kind === 'shape' || item.kind === 'image') {
			include(item.x, item.y);
			include(item.x + item.width, item.y + item.height);
		} else if (item.kind === 'arrow') {
			const { from, to, mid } = resolveArrowEndpoints(scene, item);
			include(from.x - 10, from.y - 10);
			include(from.x + 10, from.y + 10);
			include(to.x - 10, to.y - 10);
			include(to.x + 10, to.y + 10);
			include(mid.x, mid.y);
			if (item.label) {
				const box = estimateTextBox(item.label.html, 14);
				include(mid.x - box.width / 2 - 8, mid.y - box.height / 2 - 8);
				include(mid.x + box.width / 2 + 8, mid.y + box.height / 2 + 8);
			}
		} else if (item.kind === 'text') {
			const box = estimateTextBox(item.html, 14);
			include(item.x - box.width / 2, item.y - box.height / 2);
			include(item.x + box.width / 2, item.y + box.height / 2);
		}
	}

	if (!Number.isFinite(minX)) return null;
	return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}
