// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type paper from 'paper';
import {
	dashStyleToArray,
	type ArrowCap,
	type BackgroundMode,
	type ConnectionSide,
	type DashStyle,
	type ShapeType,
	type TextJustify
} from '../models.js';
import { parseHtmlStringToRuns } from '../engine/textEditing.js';
import {
	estimateTextBox,
	getSceneBounds,
	getShapePolygonVertices,
	resolveArrowEndpoints,
	type Point2D,
	type SceneArrow,
	type SceneFreeText,
	type SceneImage,
	type SceneItem,
	type SceneShape,
	type SkisseScene
} from './svgTypes.js';

function escXml(str: string): string {
	return str
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function fmt(n: number): string {
	return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

function dashAttr(style: DashStyle): string {
	const arr = dashStyleToArray(style);
	return arr.length > 0 ? ` stroke-dasharray="${arr.join(' ')}"` : '';
}

function opacityAttr(opacity: number): string {
	return opacity < 100 ? ` opacity="${fmt(opacity / 100)}"` : '';
}

function renderCapSvg(
	role: 'arrow-start-cap' | 'arrow-end-cap',
	point: Point2D,
	tangent: Point2D,
	capType: ArrowCap,
	color: string,
	strokeWidth: number
): string {
	if (capType === 'none') return '';
	const len = Math.hypot(tangent.x, tangent.y) || 1;
	const dx = (tangent.x / len) * 10;
	const dy = (tangent.y / len) * 10;

	if (capType === 'arrow') {
		const rad = (150 * Math.PI) / 180;
		const cos = Math.cos(rad);
		const sin = Math.sin(rad);
		const lx = point.x + dx * cos - dy * sin;
		const ly = point.y + dx * sin + dy * cos;
		const rx = point.x + dx * cos + dy * sin;
		const ry = point.y - dx * sin + dy * cos;
		return `<polygon data-skisse-role="${role}" points="${fmt(lx)},${fmt(ly)} ${fmt(point.x)},${fmt(point.y)} ${fmt(rx)},${fmt(ry)}" fill="${escXml(color)}" stroke="${escXml(color)}" stroke-width="${fmt(strokeWidth)}" />`;
	}
	if (capType === 'circle') {
		return `<circle data-skisse-role="${role}" cx="${fmt(point.x)}" cy="${fmt(point.y)}" r="5" fill="${escXml(color)}" stroke="${escXml(color)}" stroke-width="${fmt(strokeWidth)}" />`;
	}
	if (capType === 'cross') {
		const size = 6;
		const ux = (tangent.x / len) * size;
		const uy = (tangent.y / len) * size;
		const px = -uy;
		const py = ux;
		return `<g data-skisse-role="${role}" stroke="${escXml(color)}" stroke-width="${fmt(strokeWidth)}"><line x1="${fmt(point.x - px)}" y1="${fmt(point.y - py)}" x2="${fmt(point.x + px)}" y2="${fmt(point.y + py)}" /><line x1="${fmt(point.x - ux)}" y1="${fmt(point.y - uy)}" x2="${fmt(point.x + ux)}" y2="${fmt(point.y + uy)}" /></g>`;
	}
	return '';
}

function renderRichTextSvg(
	html: string,
	x: number,
	y: number,
	fontFamily: string,
	color: string,
	justify: TextJustify,
	extraAttrs: string,
	fontSize = 14
): string {
	const lines = parseHtmlStringToRuns(html);
	const anchor = justify === 'center' ? 'middle' : justify === 'right' ? 'end' : 'start';
	const lineHeight = fontSize * 1.5;
	const startOffset = -((lines.length - 1) * lineHeight) / 2;

	const tspans = lines
		.map((runs, idx) => {
			const lineY = y + startOffset + idx * lineHeight;
			if (runs.length === 0) {
				return `<tspan x="${fmt(x)}" y="${fmt(lineY)}"> </tspan>`;
			}
			const inner = runs
				.map((run) => {
					const styleAttrs = [
						run.bold ? ' font-weight="bold"' : '',
						run.italic ? ' font-style="italic"' : '',
						run.underline ? ' text-decoration="underline"' : ''
					].join('');
					return styleAttrs ? `<tspan${styleAttrs}>${escXml(run.text)}</tspan>` : escXml(run.text);
				})
				.join('');
			return `<tspan x="${fmt(x)}" y="${fmt(lineY)}">${inner}</tspan>`;
		})
		.join('');

	return `<text ${extraAttrs} x="${fmt(x)}" y="${fmt(y)}" text-anchor="${anchor}" dominant-baseline="central" font-family="${escXml(fontFamily)}" font-size="${fontSize}" fill="${escXml(color)}">${tspans}</text>`;
}

/** Serialize a canonical SkisseScene into a clean, standalone, round-trip Skisse SVG string. */
export function sceneToSvg(scene: SkisseScene, padding = 20): string {
	const bounds = getSceneBounds(scene) ?? { x: 0, y: 0, width: 400, height: 300 };
	const vx = Math.floor(bounds.x - padding);
	const vy = Math.floor(bounds.y - padding);
	const vw = Math.max(100, Math.ceil(bounds.width + padding * 2));
	const vh = Math.max(80, Math.ceil(bounds.height + padding * 2));

	const bgColor = scene.background === 'white' ? '#ffffff' : scene.backgroundCustomColor || '#f0f4f8';
	const lines: string[] = [];

	lines.push(
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}" data-skisse-version="1" data-skisse-bg="${escXml(scene.background)}" data-skisse-bg-color="${escXml(bgColor)}">`
	);

	if (scene.background !== 'transparent') {
		lines.push(
			`  <rect data-skisse-role="background" x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${escXml(bgColor)}" />`
		);
	}

	for (const item of scene.items) {
		const groupAttr = item.groupId ? ` data-skisse-group="${escXml(item.groupId)}"` : '';

		if (item.kind === 'shape') {
			const fillVal = item.noFill ? 'none' : item.fill;
			const crAttr = item.type === 'rectangle' ? ` data-skisse-corner-radius="${fmt(item.cornerRadius)}"` : '';
			const noFillAttr = item.noFill ? ' data-skisse-no-fill="true"' : '';
			lines.push(
				`  <g data-skisse-id="${escXml(item.id)}" data-skisse-type="${item.type}" data-skisse-dash-style="${item.dashStyle}"${crAttr}${noFillAttr}${groupAttr}${opacityAttr(item.opacity)}>`
			);

			if (item.type === 'rectangle') {
				const rx = item.cornerRadius > 0 ? ` rx="${fmt(item.cornerRadius)}" ry="${fmt(item.cornerRadius)}"` : '';
				lines.push(
					`    <rect x="${fmt(item.x)}" y="${fmt(item.y)}" width="${fmt(item.width)}" height="${fmt(item.height)}"${rx} fill="${escXml(fillVal)}" stroke="${escXml(item.stroke)}" stroke-width="${fmt(item.strokeWidth)}"${dashAttr(item.dashStyle)} />`
				);
			} else if (item.type === 'circle') {
				const cx = item.x + item.width / 2;
				const cy = item.y + item.height / 2;
				lines.push(
					`    <ellipse cx="${fmt(cx)}" cy="${fmt(cy)}" rx="${fmt(item.width / 2)}" ry="${fmt(item.height / 2)}" fill="${escXml(fillVal)}" stroke="${escXml(item.stroke)}" stroke-width="${fmt(item.strokeWidth)}"${dashAttr(item.dashStyle)} />`
				);
			} else {
				const verts = getShapePolygonVertices(item)
					.map((p) => `${fmt(p.x)},${fmt(p.y)}`)
					.join(' ');
				lines.push(
					`    <polygon points="${verts}" fill="${escXml(fillVal)}" stroke="${escXml(item.stroke)}" stroke-width="${fmt(item.strokeWidth)}"${dashAttr(item.dashStyle)} />`
				);
			}

			if (item.label) {
				const cx = item.x + item.width / 2;
				const cy = item.y + item.height / 2;
				lines.push(
					'    ' +
						renderRichTextSvg(
							item.label.html,
							cx,
							cy,
							item.label.fontFamily,
							item.label.color,
							'center',
							`data-skisse-id="${escXml(item.label.id)}" data-skisse-type="shape-text" data-skisse-parent="${escXml(item.id)}" data-skisse-font="${escXml(item.label.fontFamily)}" data-skisse-justify="center"`,
							item.label.fontSize ?? 14
						)
				);
			}
			lines.push('  </g>');
		} else if (item.kind === 'arrow') {
			const { from, to, mid } = resolveArrowEndpoints(scene, item);
			// Quadratic Bezier control point so curve passes cleanly through `mid` at t=0.5:
			// Q(0.5) = 0.25*P0 + 0.5*C + 0.25*P2 = mid  =>  C = 2*mid - 0.5*(P0 + P2)
			const ctrl = {
				x: 2 * mid.x - 0.5 * (from.x + to.x),
				y: 2 * mid.y - 0.5 * (from.y + to.y)
			};
			const startTan = { x: from.x - ctrl.x, y: from.y - ctrl.y };
			const endTan = { x: to.x - ctrl.x, y: to.y - ctrl.y };
			const fallbackTan = { x: to.x - from.x, y: to.y - from.y };

			const connAttrs = [
				item.fromRef ? ` data-skisse-from-id="${escXml(item.fromRef.id)}" data-skisse-from-side="${escXml(item.fromRef.side)}"` : '',
				item.toRef ? ` data-skisse-to-id="${escXml(item.toRef.id)}" data-skisse-to-side="${escXml(item.toRef.side)}"` : ''
			].join('');

			lines.push(
				`  <g data-skisse-id="${escXml(item.id)}" data-skisse-type="arrow"${connAttrs} data-skisse-start-cap="${item.startCap}" data-skisse-end-cap="${item.endCap}" data-skisse-bend-x="${fmt(item.bendOffset.x)}" data-skisse-bend-y="${fmt(item.bendOffset.y)}" data-skisse-dash-style="${item.dashStyle}"${groupAttr}${opacityAttr(item.opacity)}>`
			);
			lines.push(
				`    <path data-skisse-role="arrow-line" d="M ${fmt(from.x)},${fmt(from.y)} Q ${fmt(ctrl.x)},${fmt(ctrl.y)} ${fmt(to.x)},${fmt(to.y)}" fill="none" stroke="${escXml(item.stroke)}" stroke-width="${fmt(item.strokeWidth)}"${dashAttr(item.dashStyle)} />`
			);

			const scSvg = renderCapSvg(
				'arrow-start-cap',
				from,
				Math.hypot(startTan.x, startTan.y) > 0.01 ? startTan : { x: -fallbackTan.x, y: -fallbackTan.y },
				item.startCap,
				item.stroke,
				item.strokeWidth
			);
			if (scSvg) lines.push(`    ${scSvg}`);

			const ecSvg = renderCapSvg(
				'arrow-end-cap',
				to,
				Math.hypot(endTan.x, endTan.y) > 0.01 ? endTan : fallbackTan,
				item.endCap,
				item.stroke,
				item.strokeWidth
			);
			if (ecSvg) lines.push(`    ${ecSvg}`);

			if (item.label) {
				const box = estimateTextBox(item.label.html, 14);
				const bgW = box.width + 24;
				const bgH = box.height + 8;
				const pillR = Math.min(bgW, bgH) / 2;
				lines.push(
					`    <rect data-skisse-type="arrow-text-bg" data-skisse-parent-text="${escXml(item.label.id)}" x="${fmt(mid.x - bgW / 2)}" y="${fmt(mid.y - bgH / 2)}" width="${fmt(bgW)}" height="${fmt(bgH)}" rx="${fmt(pillR)}" ry="${fmt(pillR)}" fill="#ffffff" stroke="${escXml(item.stroke)}" stroke-width="1.25" />`
				);
				lines.push(
					'    ' +
						renderRichTextSvg(
							item.label.html,
							mid.x,
							mid.y,
							item.label.fontFamily,
							item.label.color,
							'center',
							`data-skisse-id="${escXml(item.label.id)}" data-skisse-type="arrow-text" data-skisse-parent="${escXml(item.id)}" data-skisse-font="${escXml(item.label.fontFamily)}" data-skisse-justify="center"`
						)
				);
			}

			lines.push('  </g>');
		} else if (item.kind === 'text') {
			lines.push(
				'  ' +
					renderRichTextSvg(
						item.html,
						item.x,
						item.y,
						item.fontFamily,
						item.color,
						item.justify,
						`data-skisse-id="${escXml(item.id)}" data-skisse-type="text" data-skisse-font="${escXml(item.fontFamily)}" data-skisse-justify="${item.justify}"${groupAttr}${opacityAttr(item.opacity)}`,
						item.fontSize ?? 14
					)
			);
		} else if (item.kind === 'image') {
			lines.push(
				`  <image data-skisse-id="${escXml(item.id)}" data-skisse-type="image"${groupAttr}${opacityAttr(item.opacity)} x="${fmt(item.x)}" y="${fmt(item.y)}" width="${fmt(item.width)}" height="${fmt(item.height)}" href="${escXml(item.href)}" />`
			);
		}
	}

	lines.push('</svg>');
	return lines.join('\n');
}

function colorToHex(c: paper.Color | null | undefined, fallback: string): string {
	if (!c) return fallback;
	return typeof c.toCSS === 'function' ? c.toCSS(true) : fallback;
}

/** Extract a canonical SkisseScene from a live Paper.js drawing layer. */
export function paperLayerToScene(
	drawingLayer: paper.Layer,
	background: BackgroundMode,
	backgroundCustomColor: string
): SkisseScene {
	const items: SceneItem[] = [];
	const byId = new Map<string, paper.Item>();
	for (const child of drawingLayer.children) {
		if (child.data?.id) byId.set(child.data.id, child);
	}

	for (const child of drawingLayer.children) {
		const type = child.data?.type as string | undefined;
		if (!type || type === 'shape-text' || type === 'arrow-text' || type === 'arrow-text-bg') {
			continue;
		}

		if (type === 'rectangle' || type === 'circle' || type === 'triangle' || type === 'diamond') {
			const b = child.bounds;
			const textItem = child.data.textItemId ? byId.get(child.data.textItemId) : undefined;
			const shape: SceneShape = {
				kind: 'shape',
				id: child.data.id,
				type: type as ShapeType,
				x: b.x,
				y: b.y,
				width: b.width,
				height: b.height,
				fill: colorToHex(child.fillColor, '#ffffff'),
				stroke: child.strokeColor ? colorToHex(child.strokeColor, 'none') : 'none',
				strokeWidth: child.strokeColor ? child.strokeWidth || 2 : 0,
				noFill: !!child.data.noFill || !child.fillColor,
				dashStyle: (child.data.dashStyle as DashStyle) || 'solid',
				cornerRadius: child.data.cornerRadius || 0,
				opacity: Math.round((child.opacity ?? 1) * 100),
				groupId: child.data.groupId || undefined,
				label: textItem
					? {
							id: textItem.data.id,
							html: textItem.data.html || '',
							fontFamily: textItem.data.fontFamily || 'Poppins, sans-serif',
							color: textItem.data.fillColor || '#000000',
							fontSize: textItem.data.fontSize || 14
						}
					: undefined
			};
			items.push(shape);
		} else if (type === 'arrow') {
			const group = child as paper.Group;
			const line = group.children[0] as paper.Path;
			if (!line || !line.firstSegment || !line.lastSegment) continue;
			const textItem = child.data.textItemId ? byId.get(child.data.textItemId) : undefined;
			const conn = child.data.connections || {};
			const arrow: SceneArrow = {
				kind: 'arrow',
				id: child.data.id,
				from: { x: line.firstSegment.point.x, y: line.firstSegment.point.y },
				to: { x: line.lastSegment.point.x, y: line.lastSegment.point.y },
				fromRef:
					conn.fromId && conn.fromSide
						? { id: conn.fromId, side: conn.fromSide as ConnectionSide }
						: null,
				toRef:
					conn.toId && conn.toSide
						? { id: conn.toId, side: conn.toSide as ConnectionSide }
						: null,
				bendOffset: child.data.bendOffset
					? { x: child.data.bendOffset.x || 0, y: child.data.bendOffset.y || 0 }
					: { x: 0, y: 0 },
				startCap: (child.data.startCap as ArrowCap) || 'none',
				endCap: (child.data.endCap as ArrowCap) || 'arrow',
				stroke: colorToHex(line.strokeColor, '#000000'),
				strokeWidth: line.strokeWidth || 2,
				dashStyle: (child.data.dashStyle as DashStyle) || 'solid',
				opacity: Math.round((child.opacity ?? 1) * 100),
				groupId: child.data.groupId || undefined,
				label: textItem
					? {
							id: textItem.data.id,
							html: textItem.data.html || '',
							fontFamily: textItem.data.fontFamily || 'Poppins, sans-serif',
							color: textItem.data.fillColor || '#000000'
						}
					: undefined
			};
			items.push(arrow);
		} else if (type === 'text') {
			const ft: SceneFreeText = {
				kind: 'text',
				id: child.data.id,
				x: child.position.x,
				y: child.position.y,
				html: child.data.html || '',
				fontFamily: child.data.fontFamily || 'Poppins, sans-serif',
				color: child.data.fillColor || '#000000',
				fontSize: child.data.fontSize || 14,
				justify: (child.data.justify as TextJustify) || 'left',
				opacity: Math.round((child.opacity ?? 1) * 100),
				groupId: child.data.groupId || undefined
			};
			items.push(ft);
		} else if (type === 'image') {
			const raster = child as paper.Raster;
			const b = raster.bounds;
			const href =
				typeof raster.toDataURL === 'function'
					? raster.toDataURL()
					: (raster.source as string) || '';
			const img: SceneImage = {
				kind: 'image',
				id: child.data.id,
				x: b.x,
				y: b.y,
				width: b.width,
				height: b.height,
				href,
				opacity: Math.round((child.opacity ?? 1) * 100),
				groupId: child.data.groupId || undefined
			};
			items.push(img);
		}
	}

	return {
		version: 1,
		background,
		backgroundCustomColor,
		items
	};
}

export function exportPaperLayerToSvg(
	drawingLayer: paper.Layer,
	background: BackgroundMode,
	backgroundCustomColor: string
): string {
	return sceneToSvg(paperLayerToScene(drawingLayer, background, backgroundCustomColor));
}
