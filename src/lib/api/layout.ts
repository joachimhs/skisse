// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type { SceneArrow, SceneShape, SkisseScene } from '../svg/svgTypes.js';

export function alignShapes(
	shapes: SceneShape[],
	edge: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom'
): void {
	if (shapes.length < 2) return;

	if (edge === 'left') {
		const target = Math.min(...shapes.map((s) => s.x));
		for (const s of shapes) s.x = target;
	} else if (edge === 'right') {
		const target = Math.max(...shapes.map((s) => s.x + s.width));
		for (const s of shapes) s.x = target - s.width;
	} else if (edge === 'centerX') {
		const avg = shapes.reduce((sum, s) => sum + s.x + s.width / 2, 0) / shapes.length;
		for (const s of shapes) s.x = avg - s.width / 2;
	} else if (edge === 'top') {
		const target = Math.min(...shapes.map((s) => s.y));
		for (const s of shapes) s.y = target;
	} else if (edge === 'bottom') {
		const target = Math.max(...shapes.map((s) => s.y + s.height));
		for (const s of shapes) s.y = target - s.height;
	} else if (edge === 'centerY') {
		const avg = shapes.reduce((sum, s) => sum + s.y + s.height / 2, 0) / shapes.length;
		for (const s of shapes) s.y = avg - s.height / 2;
	}
}

export function distributeShapes(
	shapes: SceneShape[],
	axis: 'horizontal' | 'vertical',
	gap?: number
): void {
	if (shapes.length < 2) return;

	if (axis === 'horizontal') {
		const sorted = [...shapes].sort((a, b) => a.x - b.x);
		if (gap !== undefined) {
			let cursor = sorted[0].x;
			for (const s of sorted) {
				s.x = cursor;
				cursor += s.width + gap;
			}
			return;
		}
		if (sorted.length < 3) return;
		const first = sorted[0];
		const last = sorted[sorted.length - 1];
		const totalSpan = last.x + last.width - first.x;
		const sumWidths = sorted.reduce((acc, s) => acc + s.width, 0);
		const computedGap = (totalSpan - sumWidths) / (sorted.length - 1);
		let cursor = first.x;
		for (const s of sorted) {
			s.x = cursor;
			cursor += s.width + computedGap;
		}
	} else {
		const sorted = [...shapes].sort((a, b) => a.y - b.y);
		if (gap !== undefined) {
			let cursor = sorted[0].y;
			for (const s of sorted) {
				s.y = cursor;
				cursor += s.height + gap;
			}
			return;
		}
		if (sorted.length < 3) return;
		const first = sorted[0];
		const last = sorted[sorted.length - 1];
		const totalSpan = last.y + last.height - first.y;
		const sumHeights = sorted.reduce((acc, s) => acc + s.height, 0);
		const computedGap = (totalSpan - sumHeights) / (sorted.length - 1);
		let cursor = first.y;
		for (const s of sorted) {
			s.y = cursor;
			cursor += s.height + computedGap;
		}
	}
}

/** Layered topological auto-layout (LR or TB) based on connected arrows. */
export function autoLayoutScene(
	scene: SkisseScene,
	options: { direction?: 'LR' | 'TB'; nodeGap?: number; rankGap?: number; ids?: string[] } = {}
): void {
	const direction = options.direction ?? 'LR';
	const nodeGap = options.nodeGap ?? 50;
	const rankGap = options.rankGap ?? 100;

	const idFilter = options.ids ? new Set(options.ids) : null;
	const shapes = scene.items.filter(
		(i): i is SceneShape => i.kind === 'shape' && (!idFilter || idFilter.has(i.id))
	);
	if (shapes.length === 0) return;

	const shapeMap = new Map(shapes.map((s) => [s.id, s]));
	const arrows = scene.items.filter((i): i is SceneArrow => i.kind === 'arrow');

	const inDegree = new Map<string, number>();
	const adj = new Map<string, string[]>();
	for (const s of shapes) {
		inDegree.set(s.id, 0);
		adj.set(s.id, []);
	}

	for (const a of arrows) {
		const u = a.fromRef?.id;
		const v = a.toRef?.id;
		if (u && v && u !== v && shapeMap.has(u) && shapeMap.has(v)) {
			adj.get(u)!.push(v);
			inDegree.set(v, (inDegree.get(v) ?? 0) + 1);
		}
	}

	// Longest-path layering with cycle safety
	const rank = new Map<string, number>();
	const queue: string[] = [];
	for (const [id, deg] of inDegree) {
		if (deg === 0) {
			rank.set(id, 0);
			queue.push(id);
		}
	}
	if (queue.length === 0 && shapes.length > 0) {
		rank.set(shapes[0].id, 0);
		queue.push(shapes[0].id);
	}

	const visitedCount = new Map<string, number>();
	while (queue.length > 0) {
		const u = queue.shift()!;
		const uRank = rank.get(u) ?? 0;
		for (const v of adj.get(u) ?? []) {
			const seen = (visitedCount.get(v) ?? 0) + 1;
			visitedCount.set(v, seen);
			if (seen > shapes.length) continue; // break cycles
			const nextRank = uRank + 1;
			if ((rank.get(v) ?? -1) < nextRank) {
				rank.set(v, nextRank);
				queue.push(v);
			}
		}
	}

	// Assign rank 0 to any unreached shapes
	for (const s of shapes) {
		if (!rank.has(s.id)) rank.set(s.id, 0);
	}

	const layers = new Map<number, SceneShape[]>();
	for (const s of shapes) {
		const r = rank.get(s.id) ?? 0;
		const list = layers.get(r) ?? [];
		list.push(s);
		layers.set(r, list);
	}

	const sortedRanks = Array.from(layers.keys()).sort((a, b) => a - b);
	let primaryCursor = 60;

	for (const r of sortedRanks) {
		const group = layers.get(r)!;
		let secondaryCursor = 60;
		let maxPrimary = 0;

		for (const s of group) {
			if (direction === 'LR') {
				s.x = primaryCursor;
				s.y = secondaryCursor;
				secondaryCursor += s.height + nodeGap;
				maxPrimary = Math.max(maxPrimary, s.width);
			} else {
				s.x = secondaryCursor;
				s.y = primaryCursor;
				secondaryCursor += s.width + nodeGap;
				maxPrimary = Math.max(maxPrimary, s.height);
			}
		}
		primaryCursor += maxPrimary + rankGap;
	}
}
