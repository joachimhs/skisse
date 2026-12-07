// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import {
	DEFAULT_FONT_FAMILY,
	SKISSE_COLOR_PRESETS,
	getValidSidesForShape,
	type ConnectionSide,
	type ShapeType
} from '../models.js';
import { generateId } from '../util/uuid.js';
import {
	createEmptyScene,
	getSceneConnectionPoint,
	resolveArrowEndpoints,
	type SceneArrow,
	type SceneFreeText,
	type SceneShape,
	type SkisseScene
} from '../svg/svgTypes.js';
import { sceneToSvg } from '../svg/svgSerializer.js';
import { svgToScene } from '../svg/svgDeserializer.js';
import { buildSnapshot } from './snapshot.js';
import { alignShapes, autoLayoutScene, distributeShapes } from './layout.js';
import type {
	ApplyResult,
	ArrowEndpointInput,
	CommandError,
	SkisseApiEvent,
	SkisseCapabilities,
	SkisseCommand,
	SkisseController,
	SkisseItemSummary
} from './commands.js';

export const SKISSE_API_CAPABILITIES: SkisseCapabilities = {
	shapes: ['rectangle', 'circle', 'triangle', 'diamond'],
	connectionSides: {
		rectangle: getValidSidesForShape('rectangle'),
		circle: getValidSidesForShape('circle'),
		triangle: getValidSidesForShape('triangle'),
		diamond: getValidSidesForShape('diamond')
	},
	arrowCaps: ['none', 'arrow', 'circle', 'cross'],
	dashStyles: ['solid', 'dashed', 'dotted', 'dash-dot'],
	colorPresets: SKISSE_COLOR_PRESETS,
	richTextTags: ['b', 'i', 'u', 'br'],
	commands: [
		'addShape',
		'updateShape',
		'moveItems',
		'resizeShape',
		'setShapeText',
		'deleteItems',
		'addArrow',
		'connectArrow',
		'bendArrow',
		'setArrowCaps',
		'setArrowLabel',
		'updateArrowStyle',
		'addFreeText',
		'updateFreeText',
		'setBackground',
		'groupItems',
		'ungroupItems',
		'setZOrder',
		'alignItems',
		'distributeItems',
		'autoLayout'
	]
};

function isRefEndpoint(ep: ArrowEndpointInput): ep is { id: string; side: ConnectionSide } {
	return 'id' in ep && 'side' in ep;
}

function findPreset(name?: string) {
	if (!name) return undefined;
	const lower = name.toLowerCase();
	return SKISSE_COLOR_PRESETS.find(
		(p) => p.name.toLowerCase() === lower || p.label.toLowerCase() === lower
	);
}

function validateAndResolveEndpoint(
	scene: SkisseScene,
	ep: ArrowEndpointInput,
	cmdIndex: number,
	endName: 'from' | 'to'
): { point: { x: number; y: number }; ref: { id: string; side: ConnectionSide } | null } | CommandError {
	if (!isRefEndpoint(ep)) {
		return { point: { x: ep.x, y: ep.y }, ref: null };
	}
	const shape = scene.items.find((i): i is SceneShape => i.kind === 'shape' && i.id === ep.id);
	if (!shape) {
		return {
			commandIndex: cmdIndex,
			code: 'UNKNOWN_ID',
			message: `Unknown ${endName} shape id '${ep.id}'.`,
			hint: `Ensure shape '${ep.id}' exists or is created earlier in the same batch.`
		};
	}
	const validSides = getValidSidesForShape(shape.type);
	if (!validSides.includes(ep.side)) {
		return {
			commandIndex: cmdIndex,
			code: 'INVALID_SIDE',
			message: `Invalid ${endName}.side '${ep.side}' for ${shape.type} '${shape.id}'.`,
			hint: `Valid sides for ${shape.type} '${shape.id}' are: ${validSides.join(', ')}`
		};
	}
	const pt = getSceneConnectionPoint(shape, ep.side)!;
	return { point: pt, ref: { id: shape.id, side: ep.side } };
}

/** Apply a batch of SkisseCommands atomically to a cloned SkisseScene. */
export function applyCommandsToScene(
	sourceScene: SkisseScene,
	commands: SkisseCommand[]
): { scene: SkisseScene; result: ApplyResult } {
	const draft: SkisseScene = JSON.parse(JSON.stringify(sourceScene));
	const errors: CommandError[] = [];
	const createdIds: Record<number, string> = {};

	const existingIds = new Set(draft.items.map((i) => i.id));
	const findItem = (id: string) => draft.items.find((i) => i.id === id);

	for (let idx = 0; idx < commands.length; idx++) {
		const cmd = commands[idx];

		switch (cmd.op) {
			case 'addShape': {
				const id = cmd.id || generateId('shp');
				if (existingIds.has(id)) {
					errors.push({
						commandIndex: idx,
						code: 'DUPLICATE_ID',
						message: `Item id '${id}' already exists.`
					});
					break;
				}
				if (cmd.width <= 0 || cmd.height <= 0) {
					errors.push({
						commandIndex: idx,
						code: 'INVALID_GEOMETRY',
						message: `Shape '${id}' must have positive width and height.`
					});
					break;
				}
				const preset = findPreset(cmd.preset);
				const shape: SceneShape = {
					kind: 'shape',
					id,
					type: cmd.type as ShapeType,
					x: cmd.x,
					y: cmd.y,
					width: cmd.width,
					height: cmd.height,
					fill: cmd.style?.fill ?? preset?.fill ?? '#ffffff',
					stroke: cmd.style?.stroke ?? preset?.stroke ?? '#1e293b',
					strokeWidth: cmd.style?.strokeWidth ?? 2,
					noFill: cmd.style?.noFill ?? false,
					dashStyle: cmd.style?.dashStyle ?? 'solid',
					cornerRadius: cmd.style?.cornerRadius ?? (cmd.type === 'rectangle' ? 6 : 0),
					opacity: cmd.style?.opacity ?? 100,
					groupId: cmd.groupId,
					label: cmd.label
						? {
								id: generateId('stxt'),
								html: cmd.label,
								fontFamily: cmd.fontFamily ?? DEFAULT_FONT_FAMILY,
								color: cmd.textColor ?? (preset?.name === 'dark' ? '#ffffff' : '#1e293b')
							}
						: undefined
				};
				draft.items.push(shape);
				existingIds.add(id);
				createdIds[idx] = id;
				break;
			}

			case 'updateShape': {
				const item = findItem(cmd.id);
				if (!item || item.kind !== 'shape') {
					errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Shape '${cmd.id}' not found.` });
					break;
				}
				const preset = findPreset(cmd.preset);
				if (preset) {
					item.fill = preset.fill;
					item.stroke = preset.stroke;
				}
				if (cmd.style) {
					if (cmd.style.fill !== undefined) item.fill = cmd.style.fill;
					if (cmd.style.stroke !== undefined) item.stroke = cmd.style.stroke;
					if (cmd.style.strokeWidth !== undefined) item.strokeWidth = cmd.style.strokeWidth;
					if (cmd.style.noFill !== undefined) item.noFill = cmd.style.noFill;
					if (cmd.style.dashStyle !== undefined) item.dashStyle = cmd.style.dashStyle;
					if (cmd.style.cornerRadius !== undefined) item.cornerRadius = cmd.style.cornerRadius;
					if (cmd.style.opacity !== undefined) item.opacity = cmd.style.opacity;
				}
				break;
			}

			case 'moveItems': {
				for (const id of cmd.ids) {
					const item = findItem(id);
					if (!item) {
						errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Item '${id}' not found.` });
						continue;
					}
					if (item.kind === 'shape' || item.kind === 'image' || item.kind === 'text') {
						if (cmd.dx !== undefined) item.x += cmd.dx;
						if (cmd.dy !== undefined) item.y += cmd.dy;
						if (cmd.x !== undefined && cmd.ids.length === 1) item.x = cmd.x;
						if (cmd.y !== undefined && cmd.ids.length === 1) item.y = cmd.y;
					} else if (item.kind === 'arrow') {
						const dx = cmd.dx ?? 0;
						const dy = cmd.dy ?? 0;
						if (!item.fromRef) {
							item.from.x += dx;
							item.from.y += dy;
						}
						if (!item.toRef) {
							item.to.x += dx;
							item.to.y += dy;
						}
					}
				}
				break;
			}

			case 'resizeShape': {
				const item = findItem(cmd.id);
				if (!item || item.kind !== 'shape') {
					errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Shape '${cmd.id}' not found.` });
					break;
				}
				if (cmd.width <= 0 || cmd.height <= 0) {
					errors.push({ commandIndex: idx, code: 'INVALID_GEOMETRY', message: 'Width and height must be positive.' });
					break;
				}
				item.width = cmd.width;
				item.height = cmd.height;
				break;
			}

			case 'setShapeText': {
				const item = findItem(cmd.id);
				if (!item || item.kind !== 'shape') {
					errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Shape '${cmd.id}' not found.` });
					break;
				}
				if (!cmd.html.trim()) {
					item.label = undefined;
				} else {
					item.label = {
						id: item.label?.id ?? generateId('stxt'),
						html: cmd.html,
						fontFamily: cmd.fontFamily ?? item.label?.fontFamily ?? DEFAULT_FONT_FAMILY,
						color: cmd.color ?? item.label?.color ?? '#1e293b'
					};
				}
				break;
			}

			case 'deleteItems': {
				const delSet = new Set(cmd.ids);
				for (const id of cmd.ids) {
					if (!existingIds.has(id)) {
						errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Item '${id}' not found.` });
					}
				}
				draft.items = draft.items.filter((i) => !delSet.has(i.id));
				for (const id of delSet) existingIds.delete(id);
				// Detach arrows that were connected to deleted shapes
				for (const it of draft.items) {
					if (it.kind === 'arrow') {
						if (it.fromRef && delSet.has(it.fromRef.id)) it.fromRef = null;
						if (it.toRef && delSet.has(it.toRef.id)) it.toRef = null;
					}
				}
				break;
			}

			case 'addArrow': {
				const id = cmd.id || generateId('arr');
				if (existingIds.has(id)) {
					errors.push({ commandIndex: idx, code: 'DUPLICATE_ID', message: `Item id '${id}' already exists.` });
					break;
				}
				const fromRes = validateAndResolveEndpoint(draft, cmd.from, idx, 'from');
				if ('code' in fromRes) {
					errors.push(fromRes);
					break;
				}
				const toRes = validateAndResolveEndpoint(draft, cmd.to, idx, 'to');
				if ('code' in toRes) {
					errors.push(toRes);
					break;
				}
				const arrow: SceneArrow = {
					kind: 'arrow',
					id,
					from: fromRes.point,
					to: toRes.point,
					fromRef: fromRes.ref,
					toRef: toRes.ref,
					bendOffset: cmd.bendOffset ? { ...cmd.bendOffset } : { x: 0, y: 0 },
					startCap: cmd.startCap ?? 'none',
					endCap: cmd.endCap ?? 'arrow',
					stroke: cmd.style?.stroke ?? '#1e293b',
					strokeWidth: cmd.style?.strokeWidth ?? 2,
					dashStyle: cmd.style?.dashStyle ?? 'solid',
					opacity: cmd.style?.opacity ?? 100,
					groupId: cmd.groupId,
					label: cmd.label
						? {
								id: generateId('atxt'),
								html: cmd.label,
								fontFamily: cmd.fontFamily ?? DEFAULT_FONT_FAMILY,
								color: cmd.textColor ?? '#1e293b'
							}
						: undefined
				};
				draft.items.push(arrow);
				existingIds.add(id);
				createdIds[idx] = id;
				break;
			}

			case 'connectArrow': {
				const item = findItem(cmd.id);
				if (!item || item.kind !== 'arrow') {
					errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Arrow '${cmd.id}' not found.` });
					break;
				}
				if (cmd.from) {
					const r = validateAndResolveEndpoint(draft, cmd.from, idx, 'from');
					if ('code' in r) {
						errors.push(r);
						break;
					}
					item.from = r.point;
					item.fromRef = r.ref;
				}
				if (cmd.to) {
					const r = validateAndResolveEndpoint(draft, cmd.to, idx, 'to');
					if ('code' in r) {
						errors.push(r);
						break;
					}
					item.to = r.point;
					item.toRef = r.ref;
				}
				break;
			}

			case 'bendArrow': {
				const item = findItem(cmd.id);
				if (!item || item.kind !== 'arrow') {
					errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Arrow '${cmd.id}' not found.` });
					break;
				}
				item.bendOffset = { x: cmd.bendOffset.x, y: cmd.bendOffset.y };
				break;
			}

			case 'setArrowCaps': {
				const item = findItem(cmd.id);
				if (!item || item.kind !== 'arrow') {
					errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Arrow '${cmd.id}' not found.` });
					break;
				}
				if (cmd.startCap !== undefined) item.startCap = cmd.startCap;
				if (cmd.endCap !== undefined) item.endCap = cmd.endCap;
				break;
			}

			case 'setArrowLabel': {
				const item = findItem(cmd.id);
				if (!item || item.kind !== 'arrow') {
					errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Arrow '${cmd.id}' not found.` });
					break;
				}
				if (!cmd.html.trim()) {
					item.label = undefined;
				} else {
					item.label = {
						id: item.label?.id ?? generateId('atxt'),
						html: cmd.html,
						fontFamily: cmd.fontFamily ?? item.label?.fontFamily ?? DEFAULT_FONT_FAMILY,
						color: cmd.color ?? item.label?.color ?? '#1e293b'
					};
				}
				break;
			}

			case 'updateArrowStyle': {
				const item = findItem(cmd.id);
				if (!item || item.kind !== 'arrow') {
					errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Arrow '${cmd.id}' not found.` });
					break;
				}
				if (cmd.style.stroke !== undefined) item.stroke = cmd.style.stroke;
				if (cmd.style.strokeWidth !== undefined) item.strokeWidth = cmd.style.strokeWidth;
				if (cmd.style.dashStyle !== undefined) item.dashStyle = cmd.style.dashStyle;
				if (cmd.style.opacity !== undefined) item.opacity = cmd.style.opacity;
				break;
			}

			case 'addFreeText': {
				const id = cmd.id || generateId('txt');
				if (existingIds.has(id)) {
					errors.push({ commandIndex: idx, code: 'DUPLICATE_ID', message: `Item id '${id}' already exists.` });
					break;
				}
				const ft: SceneFreeText = {
					kind: 'text',
					id,
					x: cmd.x,
					y: cmd.y,
					html: cmd.html,
					fontFamily: cmd.fontFamily ?? DEFAULT_FONT_FAMILY,
					color: cmd.color ?? '#1e293b',
					justify: cmd.justify ?? 'left',
					opacity: cmd.opacity ?? 100,
					groupId: cmd.groupId
				};
				draft.items.push(ft);
				existingIds.add(id);
				createdIds[idx] = id;
				break;
			}

			case 'updateFreeText': {
				const item = findItem(cmd.id);
				if (!item || item.kind !== 'text') {
					errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Free text '${cmd.id}' not found.` });
					break;
				}
				if (cmd.html !== undefined) item.html = cmd.html;
				if (cmd.x !== undefined) item.x = cmd.x;
				if (cmd.y !== undefined) item.y = cmd.y;
				if (cmd.fontFamily !== undefined) item.fontFamily = cmd.fontFamily;
				if (cmd.color !== undefined) item.color = cmd.color;
				if (cmd.justify !== undefined) item.justify = cmd.justify;
				break;
			}

			case 'setBackground': {
				draft.background = cmd.mode;
				if (cmd.customColor) draft.backgroundCustomColor = cmd.customColor;
				break;
			}

			case 'groupItems': {
				const gid = cmd.groupId || generateId('grp');
				for (const id of cmd.ids) {
					const item = findItem(id);
					if (!item) {
						errors.push({ commandIndex: idx, code: 'UNKNOWN_ID', message: `Item '${id}' not found.` });
					} else {
						item.groupId = gid;
					}
				}
				createdIds[idx] = gid;
				break;
			}

			case 'ungroupItems': {
				for (const item of draft.items) {
					if (cmd.groupId && item.groupId === cmd.groupId) delete item.groupId;
					if (cmd.ids && cmd.ids.includes(item.id)) delete item.groupId;
				}
				break;
			}

			case 'setZOrder': {
				const idSet = new Set(cmd.ids);
				const targets = draft.items.filter((i) => idSet.has(i.id));
				const rest = draft.items.filter((i) => !idSet.has(i.id));
				if (cmd.action === 'front') {
					draft.items = [...rest, ...targets];
				} else if (cmd.action === 'back') {
					draft.items = [...targets, ...rest];
				} else if (cmd.action === 'forward') {
					for (let i = draft.items.length - 2; i >= 0; i--) {
						if (idSet.has(draft.items[i].id) && !idSet.has(draft.items[i + 1].id)) {
							[draft.items[i], draft.items[i + 1]] = [draft.items[i + 1], draft.items[i]];
						}
					}
				} else if (cmd.action === 'backward') {
					for (let i = 1; i < draft.items.length; i++) {
						if (idSet.has(draft.items[i].id) && !idSet.has(draft.items[i - 1].id)) {
							[draft.items[i], draft.items[i - 1]] = [draft.items[i - 1], draft.items[i]];
						}
					}
				}
				break;
			}

			case 'alignItems': {
				const shapes = cmd.ids
					.map((id) => findItem(id))
					.filter((i): i is SceneShape => i?.kind === 'shape');
				alignShapes(shapes, cmd.edge);
				break;
			}

			case 'distributeItems': {
				const shapes = cmd.ids
					.map((id) => findItem(id))
					.filter((i): i is SceneShape => i?.kind === 'shape');
				distributeShapes(shapes, cmd.axis, cmd.gap);
				break;
			}

			case 'autoLayout': {
				autoLayoutScene(draft, {
					direction: cmd.direction,
					nodeGap: cmd.nodeGap,
					rankGap: cmd.rankGap,
					ids: cmd.ids
				});
				break;
			}

			default: {
				errors.push({
					commandIndex: idx,
					code: 'INVALID_COMMAND',
					message: `Unknown command op.`
				});
			}
		}
	}

	// Re-sync all connected arrow endpoints after mutations
	for (const item of draft.items) {
		if (item.kind === 'arrow') {
			const resolved = resolveArrowEndpoints(draft, item);
			item.from = resolved.from;
			item.to = resolved.to;
		}
	}

	if (errors.length > 0) {
		const snap = buildSnapshot(sourceScene);
		return {
			scene: sourceScene,
			result: {
				ok: false,
				appliedCount: 0,
				createdIds: {},
				errors,
				warnings: snap.diagnostics,
				snapshot: snap
			}
		};
	}

	const snap = buildSnapshot(draft);
	return {
		scene: draft,
		result: {
			ok: true,
			appliedCount: commands.length,
			createdIds,
			errors: [],
			warnings: snap.diagnostics,
			snapshot: snap
		}
	};
}

/**
 * Create a DOM-independent headless SkisseController for Node.js, CLI tools, and agent pipelines.
 */
export function createHeadlessSkisse(initialSvg?: string): SkisseController {
	let scene: SkisseScene = initialSvg ? svgToScene(initialSvg) : createEmptyScene();
	const listeners = new Set<(event: SkisseApiEvent) => void>();

	const notify = () => {
		const snapshot = buildSnapshot(scene);
		for (const listener of listeners) {
			listener({ type: 'documentChanged', snapshot });
		}
	};

	return {
		getSnapshot() {
			return buildSnapshot(scene);
		},

		getItem(id: string): SkisseItemSummary | null {
			const snap = buildSnapshot(scene);
			return (
				snap.shapes.find((s) => s.id === id) ??
				snap.arrows.find((a) => a.id === id) ??
				snap.freeTexts.find((t) => t.id === id) ??
				null
			);
		},

		getSelection() {
			return [];
		},

		getCapabilities() {
			return SKISSE_API_CAPABILITIES;
		},

		apply(commands, options) {
			const { scene: nextScene, result } = applyCommandsToScene(scene, commands);
			if (result.ok && !options?.dryRun) {
				scene = nextScene;
				notify();
			}
			return result;
		},

		loadSvg(svg: string) {
			scene = svgToScene(svg);
			notify();
			const snap = buildSnapshot(scene);
			return {
				ok: true,
				appliedCount: 1,
				createdIds: {},
				errors: [],
				warnings: snap.diagnostics,
				snapshot: snap
			};
		},

		exportSvg() {
			return sceneToSvg(scene);
		},

		selectItems() {
			// no-op in headless mode
		},
		highlightItems() {
			// no-op in headless mode
		},
		focusItems() {
			// no-op in headless mode
		},
		zoomToFit() {
			// no-op in headless mode
		},

		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		}
	};
}
