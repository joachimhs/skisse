// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import { getValidSidesForShape } from '../models.js';
import { parseSvgXml, svgToScene } from '../svg/svgDeserializer.js';
import { sceneToSvg } from '../svg/svgSerializer.js';
import { buildSnapshot } from '../api/snapshot.js';
import type { SceneArrow, SceneShape } from '../svg/svgTypes.js';

export interface ValidationIssue {
	severity: 'error' | 'warning';
	code: string;
	itemId?: string;
	message: string;
	hint?: string;
}

export interface ValidationResult {
	valid: boolean;
	errors: ValidationIssue[];
	warnings: ValidationIssue[];
}

/**
 * Validate a Skisse SVG string (DOM-independent, works in Node.js and browser).
 * Checks XML structure, viewBox, unique data-skisse-id, arrow references & sides,
 * arrow-text backdrops, overlapping parallel arrows, and text overflow.
 */
export function validateSkisseSvg(svgString: string): ValidationResult {
	const errors: ValidationIssue[] = [];
	const warnings: ValidationIssue[] = [];

	if (!svgString || !svgString.trim()) {
		errors.push({ severity: 'error', code: 'EMPTY_SVG', message: 'SVG string is empty.' });
		return { valid: false, errors, warnings };
	}

	const root = parseSvgXml(svgString);
	if (!root || root.tag !== 'svg') {
		errors.push({
			severity: 'error',
			code: 'INVALID_ROOT',
			message: 'Root element must be <svg>.'
		});
		return { valid: false, errors, warnings };
	}

	if (!root.attrs.viewBox) {
		warnings.push({
			severity: 'warning',
			code: 'MISSING_VIEWBOX',
			message: 'Missing viewBox attribute on <svg>.',
			hint: 'Add viewBox="x y width height" or run normalizeSkisseSvg().'
		});
	}

	// Check unique data-skisse-id values and visual completeness of arrows
	const seenIds = new Set<string>();
	const walk = (node: typeof root) => {
		const id = node.attrs['data-skisse-id'];
		if (id) {
			if (seenIds.has(id)) {
				errors.push({
					severity: 'error',
					code: 'DUPLICATE_ID',
					itemId: id,
					message: `Duplicate data-skisse-id '${id}'.`
				});
			}
			seenIds.add(id);
		}
		if (node.attrs['data-skisse-type'] === 'arrow') {
			const hasPath = node.children.some((c) => c.tag === 'path' || c.tag === 'line');
			if (!hasPath) {
				warnings.push({
					severity: 'warning',
					code: 'ARROW_MISSING_PATH',
					itemId: id,
					message: `Arrow '${id ?? '(unnamed)'}' has no <path> or <line> child for standalone rendering.`,
					hint: 'Run normalizeSkisseSvg() to auto-generate arrow geometry and arrowheads.'
				});
			}
			const hasText = node.children.some((c) => c.tag === 'text');
			const hasTextBg = node.children.some((c) => c.attrs['data-skisse-type'] === 'arrow-text-bg');
			if (hasText && !hasTextBg) {
				warnings.push({
					severity: 'warning',
					code: 'ARROW_TEXT_MISSING_BG',
					itemId: id,
					message: `Arrow '${id ?? '(unnamed)'}' has a label without a white arrow-text-bg backdrop.`,
					hint: 'Add <rect data-skisse-type="arrow-text-bg" ... fill="#ffffff" /> or run normalizeSkisseSvg().'
				});
			}
		}
		for (const child of node.children) walk(child);
	};
	walk(root);

	// Semantic validation via SkisseScene
	const scene = svgToScene(svgString);
	const shapesById = new Map<string, SceneShape>();
	for (const item of scene.items) {
		if (item.kind === 'shape') shapesById.set(item.id, item);
	}

	for (const item of scene.items) {
		if (item.kind !== 'arrow') continue;
		const arrow = item as SceneArrow;
		if (arrow.fromRef) {
			const target = shapesById.get(arrow.fromRef.id);
			if (!target) {
				errors.push({
					severity: 'error',
					code: 'BROKEN_ARROW_FROM',
					itemId: arrow.id,
					message: `Arrow '${arrow.id}' from-id '${arrow.fromRef.id}' does not match any shape.`
				});
			} else {
				const validSides = getValidSidesForShape(target.type);
				if (!validSides.includes(arrow.fromRef.side)) {
					errors.push({
						severity: 'error',
						code: 'INVALID_ARROW_SIDE',
						itemId: arrow.id,
						message: `Invalid from-side '${arrow.fromRef.side}' on ${target.type} '${target.id}'.`,
						hint: `Valid sides: ${validSides.join(', ')}`
					});
				}
			}
		}
		if (arrow.toRef) {
			const target = shapesById.get(arrow.toRef.id);
			if (!target) {
				errors.push({
					severity: 'error',
					code: 'BROKEN_ARROW_TO',
					itemId: arrow.id,
					message: `Arrow '${arrow.id}' to-id '${arrow.toRef.id}' does not match any shape.`
				});
			} else {
				const validSides = getValidSidesForShape(target.type);
				if (!validSides.includes(arrow.toRef.side)) {
					errors.push({
						severity: 'error',
						code: 'INVALID_ARROW_SIDE',
						itemId: arrow.id,
						message: `Invalid to-side '${arrow.toRef.side}' on ${target.type} '${target.id}'.`,
						hint: `Valid sides: ${validSides.join(', ')}`
					});
				}
			}
		}
	}

	const snap = buildSnapshot(scene);
	for (const diag of snap.diagnostics) {
		warnings.push({
			severity: 'warning',
			code: diag.code,
			itemId: diag.itemIds[0],
			message: diag.message
		});
	}

	return {
		valid: errors.length === 0,
		errors,
		warnings
	};
}

/**
 * Normalize a Skisse SVG: resolves all connected arrow endpoints, computes smooth quadratic
 * paths, generates exact arrowhead/circle/cross caps, adds readable white backdrops behind
 * arrow labels, and computes a tight viewBox.
 */
export function normalizeSkisseSvg(svgString: string, padding = 20): string {
	const scene = svgToScene(svgString);
	return sceneToSvg(scene, padding);
}
