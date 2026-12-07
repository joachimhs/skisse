// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import { getValidSidesForShape } from '../models.js';
import {
	estimateTextBox,
	getSceneBounds,
	type SceneArrow,
	type SceneFreeText,
	type SceneShape,
	type SkisseScene
} from '../svg/svgTypes.js';
import type {
	DiagnosticItem,
	SkisseArrowSummary,
	SkisseFreeTextSummary,
	SkisseShapeSummary,
	SkisseSnapshot
} from './commands.js';

function rectsOverlap(a: SceneShape, b: SceneShape, margin = 0): boolean {
	return (
		a.x < b.x + b.width - margin &&
		a.x + a.width > b.x + margin &&
		a.y < b.y + b.height - margin &&
		a.y + a.height > b.y + margin
	);
}

/** Build a compact, LLM-friendly snapshot of a SkisseScene with automatic layout diagnostics. */
export function buildSnapshot(scene: SkisseScene): SkisseSnapshot {
	const shapes: SkisseShapeSummary[] = [];
	const arrows: SkisseArrowSummary[] = [];
	const freeTexts: SkisseFreeTextSummary[] = [];
	const groupMap = new Map<string, string[]>();

	const recordGroup = (id: string, groupId?: string) => {
		if (!groupId) return;
		const list = groupMap.get(groupId) ?? [];
		list.push(id);
		groupMap.set(groupId, list);
	};

	const rawShapes: SceneShape[] = [];
	const rawArrows: SceneArrow[] = [];

	for (const item of scene.items) {
		if (item.kind === 'shape') {
			rawShapes.push(item);
			recordGroup(item.id, item.groupId);
			shapes.push({
				id: item.id,
				type: item.type,
				x: Math.round(item.x * 100) / 100,
				y: Math.round(item.y * 100) / 100,
				width: Math.round(item.width * 100) / 100,
				height: Math.round(item.height * 100) / 100,
				label: item.label?.html,
				style: {
					fill: item.fill,
					stroke: item.stroke,
					strokeWidth: item.strokeWidth,
					noFill: item.noFill,
					dashStyle: item.dashStyle,
					cornerRadius: item.cornerRadius,
					opacity: item.opacity
				},
				groupId: item.groupId,
				validSides: getValidSidesForShape(item.type)
			});
		} else if (item.kind === 'arrow') {
			rawArrows.push(item);
			recordGroup(item.id, item.groupId);
			arrows.push({
				id: item.id,
				from: item.fromRef ? { ...item.fromRef } : { ...item.from },
				to: item.toRef ? { ...item.toRef } : { ...item.to },
				bendOffset: { ...item.bendOffset },
				startCap: item.startCap,
				endCap: item.endCap,
				label: item.label?.html,
				style: {
					stroke: item.stroke,
					strokeWidth: item.strokeWidth,
					dashStyle: item.dashStyle,
					opacity: item.opacity
				},
				groupId: item.groupId
			});
		} else if (item.kind === 'text') {
			const ft = item as SceneFreeText;
			recordGroup(ft.id, ft.groupId);
			freeTexts.push({
				id: ft.id,
				x: Math.round(ft.x * 100) / 100,
				y: Math.round(ft.y * 100) / 100,
				html: ft.html,
				fontFamily: ft.fontFamily,
				fillColor: ft.color,
				justify: ft.justify,
				groupId: ft.groupId
			});
		}
	}

	const diagnostics: DiagnosticItem[] = [];
	const shapeIds = new Set(rawShapes.map((s) => s.id));

	// 1. Overlapping shapes (ignore shapes with noFill used as containers)
	for (let i = 0; i < rawShapes.length; i++) {
		const a = rawShapes[i];
		if (a.noFill) continue;
		for (let j = i + 1; j < rawShapes.length; j++) {
			const b = rawShapes[j];
			if (b.noFill) continue;
			if (rectsOverlap(a, b, 2)) {
				diagnostics.push({
					severity: 'warning',
					code: 'OVERLAPPING_SHAPES',
					itemIds: [a.id, b.id],
					message: `Shapes '${a.id}' and '${b.id}' overlap.`
				});
			}
		}
	}

	// 2. Text overflow inside shapes
	for (const s of rawShapes) {
		if (!s.label?.html) continue;
		const box = estimateTextBox(s.label.html, 14);
		if (box.width > s.width - 8 || box.height > s.height - 6) {
			diagnostics.push({
				severity: 'warning',
				code: 'TEXT_OVERFLOW',
				itemIds: [s.id],
				message: `Label in '${s.id}' (~${box.width}x${box.height}px) may overflow shape (${Math.round(s.width)}x${Math.round(s.height)}px).`
			});
		}
	}

	// 3. Detached arrows & overlapping parallel arrows
	const pairMap = new Map<string, SceneArrow[]>();
	for (const a of rawArrows) {
		if (a.fromRef && !shapeIds.has(a.fromRef.id)) {
			diagnostics.push({
				severity: 'warning',
				code: 'DETACHED_ARROW',
				itemIds: [a.id],
				message: `Arrow '${a.id}' references missing from-shape '${a.fromRef.id}'.`
			});
		}
		if (a.toRef && !shapeIds.has(a.toRef.id)) {
			diagnostics.push({
				severity: 'warning',
				code: 'DETACHED_ARROW',
				itemIds: [a.id],
				message: `Arrow '${a.id}' references missing to-shape '${a.toRef.id}'.`
			});
		}
		if (a.fromRef && a.toRef) {
			const pairKey = [a.fromRef.id, a.toRef.id].sort().join('<->');
			const list = pairMap.get(pairKey) ?? [];
			list.push(a);
			pairMap.set(pairKey, list);
		}
	}

	for (const [, list] of pairMap) {
		if (list.length < 2) continue;
		for (let i = 0; i < list.length; i++) {
			for (let j = i + 1; j < list.length; j++) {
				const a = list[i];
				const b = list[j];
				const dist = Math.hypot(a.bendOffset.x - b.bendOffset.x, a.bendOffset.y - b.bendOffset.y);
				if (dist < 15) {
					diagnostics.push({
						severity: 'warning',
						code: 'OVERLAPPING_ARROWS',
						itemIds: [a.id, b.id],
						message: `Arrows '${a.id}' and '${b.id}' connect the same nodes with similar bendOffset — set opposite bendOffset (e.g. y=-25 and y=+25).`
					});
				}
			}
		}
	}

	return {
		version: 1,
		background: { mode: scene.background, customColor: scene.backgroundCustomColor },
		bounds: getSceneBounds(scene),
		shapes,
		arrows,
		freeTexts,
		groups: Array.from(groupMap.entries()).map(([id, memberIds]) => ({ id, memberIds })),
		diagnostics
	};
}
