// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type paper from 'paper';
import {
	DEFAULT_FONT_FAMILY,
	type ArrowCap,
	type BackgroundMode,
	type ConnectionSide,
	type DashStyle,
	type ShapeType,
	type TextJustify
} from '../models.js';
import { generateId } from '../util/uuid.js';
import { createFinalShape } from '../engine/shapeCreation.js';
import { createArrow, refreshArrowConnections } from '../engine/arrowUtils.js';
import { renderRichTextToRaster } from '../engine/textEditing.js';
import {
	createEmptyScene,
	type Point2D,
	type SceneArrow,
	type SceneFreeText,
	type SceneImage,
	type SceneShape,
	type SkisseScene
} from './svgTypes.js';

interface XmlNode {
	tag: string;
	attrs: Record<string, string>;
	children: XmlNode[];
	text: string;
}

interface CssRule {
	selector: string;
	decls: Record<string, string>;
}

const INHERITED_SVG_PROPS = [
	'fill',
	'stroke',
	'stroke-width',
	'stroke-dasharray',
	'font-family',
	'font-size',
	'font-weight',
	'font-style',
	'text-decoration',
	'text-anchor',
	'dominant-baseline',
	'opacity'
] as const;

function unescapeXml(str: string): string {
	return str
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&apos;/g, "'")
		.replace(/&amp;/g, '&');
}

function parseAttrs(raw: string): Record<string, string> {
	const attrs: Record<string, string> = {};
	const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(raw)) !== null) {
		attrs[m[1]] = unescapeXml(m[2] ?? m[3] ?? '');
	}
	return attrs;
}

function parseInlineStyle(styleStr: string | undefined): Record<string, string> {
	const decls: Record<string, string> = {};
	if (!styleStr) return decls;
	for (const part of styleStr.split(';')) {
		const idx = part.indexOf(':');
		if (idx <= 0) continue;
		const k = part.slice(0, idx).trim().toLowerCase();
		const v = part.slice(idx + 1).trim();
		if (k && v) decls[k] = v;
	}
	return decls;
}

function parseCssStylesheet(cssText: string): CssRule[] {
	const rules: CssRule[] = [];
	const cleaned = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
	const blockRe = /([^{}]+)\{([^{}]+)\}/g;
	let m: RegExpExecArray | null;
	while ((m = blockRe.exec(cleaned)) !== null) {
		const selectors = m[1].split(',').map((s) => s.trim()).filter(Boolean);
		const decls = parseInlineStyle(m[2]);
		for (const selector of selectors) {
			rules.push({ selector, decls });
		}
	}
	return rules;
}

function matchesSimpleSelector(node: XmlNode, selector: string): boolean {
	// Support tag, .class, #id, tag.class (take last compound if descendant selector)
	const compound = selector.trim().split(/\s+/).pop() || '';
	if (!compound || compound.includes(':')) return false;
	const classes = (node.attrs.class || '').split(/\s+/).filter(Boolean);
	const id = node.attrs.id || '';

	const idMatch = compound.match(/#([a-zA-Z0-9_-]+)/);
	if (idMatch && idMatch[1] !== id) return false;

	const classMatches = Array.from(compound.matchAll(/\.([a-zA-Z0-9_-]+)/g)).map((x) => x[1]);
	for (const cls of classMatches) {
		if (!classes.includes(cls)) return false;
	}

	const tagMatch = compound.match(/^([a-zA-Z][a-zA-Z0-9_-]*)/);
	if (tagMatch && tagMatch[1].toLowerCase() !== node.tag) return false;

	return Boolean(idMatch || classMatches.length > 0 || tagMatch);
}

function parseTranslate(transform: string | undefined): Point2D {
	if (!transform) return { x: 0, y: 0 };
	let tx = 0;
	let ty = 0;
	const re = /translate\(\s*([^)]+)\s*\)/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(transform)) !== null) {
		const parts = m[1]
			.trim()
			.split(/[\s,]+/)
			.map(Number)
			.filter(Number.isFinite);
		if (parts.length >= 1) tx += parts[0];
		if (parts.length >= 2) ty += parts[1];
	}
	return { x: tx, y: ty };
}

/** Lightweight DOM-independent XML parser for SVG documents (works in Node.js and browser). */
export function parseSvgXml(svgString: string): XmlNode | null {
	const cleaned = svgString
		.replace(/<\?[\s\S]*?\?>/g, '')
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<!DOCTYPE[\s\S]*?>/gi, '');

	const stack: XmlNode[] = [];
	let root: XmlNode | null = null;

	const tokenRe = /<(\/?)([a-zA-Z0-9_:-]+)([^>]*?)(\/?)>|([^<]+)/g;
	let m: RegExpExecArray | null;
	while ((m = tokenRe.exec(cleaned)) !== null) {
		if (m[5] !== undefined) {
			if (stack.length > 0) {
				stack[stack.length - 1].text += unescapeXml(m[5]);
			}
			continue;
		}
		const isClose = m[1] === '/';
		const tag = m[2].toLowerCase();
		const attrRaw = m[3] || '';
		const isSelfClosing = m[4] === '/';

		if (isClose) {
			if (stack.length > 0 && stack[stack.length - 1].tag === tag) {
				stack.pop();
			}
			continue;
		}

		const node: XmlNode = {
			tag,
			attrs: parseAttrs(attrRaw),
			children: [],
			text: ''
		};

		if (stack.length > 0) {
			stack[stack.length - 1].children.push(node);
		} else if (!root) {
			root = node;
		}

		if (!isSelfClosing) {
			stack.push(node);
		}
	}

	return root;
}

function num(v: string | undefined, fallback = 0): number {
	if (v === undefined || v === '') return fallback;
	const n = parseFloat(v);
	return Number.isFinite(n) ? n : fallback;
}

function parseDashStyle(attrs: Record<string, string>): DashStyle {
	const explicit = attrs['data-skisse-dash-style'];
	if (explicit === 'solid' || explicit === 'dashed' || explicit === 'dotted' || explicit === 'dash-dot') {
		return explicit;
	}
	const da = (attrs['stroke-dasharray'] || '').trim();
	if (!da || da === 'none') return 'solid';
	const parts = da.split(/[\s,]+/).map(Number).filter(Number.isFinite);
	if (parts.length >= 4) return 'dash-dot';
	if (parts.length >= 2 && parts[0] <= 3) return 'dotted';
	if (parts.length >= 1 && parts[0] > 0) return 'dashed';
	return 'solid';
}

function parsePointsAttr(raw: string | undefined, offset: Point2D): Point2D[] {
	if (!raw) return [];
	const nums = raw
		.trim()
		.split(/[\s,]+/)
		.map(Number)
		.filter(Number.isFinite);
	const pts: Point2D[] = [];
	for (let i = 0; i + 1 < nums.length; i += 2) {
		pts.push({ x: nums[i] + offset.x, y: nums[i + 1] + offset.y });
	}
	return pts;
}

/**
 * Real SVG path `d` command parser supporting M/m, L/l, H/h, V/v, Q/q, C/c, S/s, T/t, Z/z.
 * Returns exact start point, end point, and estimated bendOffset from midpoint.
 */
export function parsePathGeometry(
	d: string | undefined,
	offset: Point2D = { x: 0, y: 0 }
): { from: Point2D; to: Point2D; bendOffset: Point2D } {
	if (!d) {
		return {
			from: { x: offset.x, y: offset.y },
			to: { x: offset.x + 100, y: offset.y },
			bendOffset: { x: 0, y: 0 }
		};
	}

	const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g);
	if (!tokens || tokens.length === 0) {
		return {
			from: { x: offset.x, y: offset.y },
			to: { x: offset.x + 100, y: offset.y },
			bendOffset: { x: 0, y: 0 }
		};
	}

	let i = 0;
	let cmd = '';
	let cx = 0;
	let cy = 0;
	let startX = 0;
	let startY = 0;
	const visited: Point2D[] = [];

	const readNum = () => {
		const v = parseFloat(tokens[i++]);
		return Number.isFinite(v) ? v : 0;
	};
	const isNumNext = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]);

	while (i < tokens.length) {
		if (/^[a-zA-Z]$/.test(tokens[i])) {
			cmd = tokens[i++];
		}
		if (cmd === 'Z' || cmd === 'z') {
			cx = startX;
			cy = startY;
			visited.push({ x: cx, y: cy });
			cmd = '';
			continue;
		}
		if (!isNumNext()) break;

		switch (cmd) {
			case 'M': {
				cx = readNum();
				cy = readNum();
				startX = cx;
				startY = cy;
				visited.push({ x: cx, y: cy });
				cmd = 'L';
				break;
			}
			case 'm': {
				cx += readNum();
				cy += readNum();
				startX = cx;
				startY = cy;
				visited.push({ x: cx, y: cy });
				cmd = 'l';
				break;
			}
			case 'L': {
				cx = readNum();
				cy = readNum();
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'l': {
				cx += readNum();
				cy += readNum();
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'H': {
				cx = readNum();
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'h': {
				cx += readNum();
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'V': {
				cy = readNum();
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'v': {
				cy += readNum();
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'Q': {
				const qx = readNum();
				const qy = readNum();
				const x = readNum();
				const y = readNum();
				// Sample curve midpoint at t=0.5: 0.25*P0 + 0.5*Q + 0.25*P1
				visited.push({ x: 0.25 * cx + 0.5 * qx + 0.25 * x, y: 0.25 * cy + 0.5 * qy + 0.25 * y });
				cx = x;
				cy = y;
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'q': {
				const qx = cx + readNum();
				const qy = cy + readNum();
				const x = cx + readNum();
				const y = cy + readNum();
				visited.push({ x: 0.25 * cx + 0.5 * qx + 0.25 * x, y: 0.25 * cy + 0.5 * qy + 0.25 * y });
				cx = x;
				cy = y;
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'C': {
				const c1x = readNum();
				const c1y = readNum();
				const c2x = readNum();
				const c2y = readNum();
				const x = readNum();
				const y = readNum();
				visited.push({
					x: 0.125 * cx + 0.375 * c1x + 0.375 * c2x + 0.125 * x,
					y: 0.125 * cy + 0.375 * c1y + 0.375 * c2y + 0.125 * y
				});
				cx = x;
				cy = y;
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'c': {
				const c1x = cx + readNum();
				const c1y = cy + readNum();
				const c2x = cx + readNum();
				const c2y = cy + readNum();
				const x = cx + readNum();
				const y = cy + readNum();
				visited.push({
					x: 0.125 * cx + 0.375 * c1x + 0.375 * c2x + 0.125 * x,
					y: 0.125 * cy + 0.375 * c1y + 0.375 * c2y + 0.125 * y
				});
				cx = x;
				cy = y;
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'S':
			case 'T': {
				if (cmd === 'S') {
					readNum();
					readNum();
				}
				cx = readNum();
				cy = readNum();
				visited.push({ x: cx, y: cy });
				break;
			}
			case 's':
			case 't': {
				if (cmd === 's') {
					readNum();
					readNum();
				}
				cx += readNum();
				cy += readNum();
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'A': {
				readNum();
				readNum();
				readNum();
				readNum();
				readNum();
				cx = readNum();
				cy = readNum();
				visited.push({ x: cx, y: cy });
				break;
			}
			case 'a': {
				readNum();
				readNum();
				readNum();
				readNum();
				readNum();
				cx += readNum();
				cy += readNum();
				visited.push({ x: cx, y: cy });
				break;
			}
			default:
				i++;
				break;
		}
	}

	if (visited.length === 0) {
		return {
			from: { x: offset.x, y: offset.y },
			to: { x: offset.x + 100, y: offset.y },
			bendOffset: { x: 0, y: 0 }
		};
	}

	const from = { x: visited[0].x + offset.x, y: visited[0].y + offset.y };
	const to = {
		x: visited[visited.length - 1].x + offset.x,
		y: visited[visited.length - 1].y + offset.y
	};

	let bendOffset = { x: 0, y: 0 };
	if (visited.length >= 3) {
		const midPt = visited[Math.floor(visited.length / 2)];
		const straightMidX = (from.x + to.x) / 2;
		const straightMidY = (from.y + to.y) / 2;
		bendOffset = {
			x: Math.round((midPt.x + offset.x - straightMidX) * 100) / 100,
			y: Math.round((midPt.y + offset.y - straightMidY) * 100) / 100
		};
	}

	return { from, to, bendOffset };
}

function escHtml(s: string): string {
	return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function isBoldWeight(v: string | undefined): boolean {
	if (!v) return false;
	return v === 'bold' || v === 'bolder' || num(v, 400) >= 600;
}

/** Convert an SVG <text> node (with optional nested <tspan> formatting & computed styles) back to Skisse rich HTML. */
function svgTextNodeToHtml(node: XmlNode, resolvedStyle: Record<string, string>): string {
	const wrapFormatting = (content: string, style: Record<string, string>): string => {
		let out = content;
		if (isBoldWeight(style['font-weight'])) out = `<b>${out}</b>`;
		if (style['font-style'] === 'italic') out = `<i>${out}</i>`;
		if ((style['text-decoration'] || '').includes('underline')) out = `<u>${out}</u>`;
		return out;
	};

	const renderInline = (n: XmlNode): string => {
		const local = { ...n.attrs, ...parseInlineStyle(n.attrs.style) };
		let content = '';
		if (n.children.length === 0) {
			content = escHtml(n.text);
		} else {
			content = n.children.map((ch) => renderInline(ch)).join('');
			if (n.text.trim()) content = escHtml(n.text) + content;
		}
		return wrapFormatting(content, local);
	};

	const lineTspans = node.children.filter((c) => c.tag === 'tspan');
	let html: string;
	if (lineTspans.length === 0) {
		html = escHtml(node.text.trim());
	} else {
		const hasLineBreaks =
			lineTspans.length > 1 &&
			lineTspans.some((t) => 'y' in t.attrs || 'dy' in t.attrs || 'x' in t.attrs);
		html = hasLineBreaks
			? lineTspans.map((t) => renderInline(t)).join('<br>')
			: lineTspans.map((t) => renderInline(t)).join('');
	}

	return wrapFormatting(html, resolvedStyle);
}

function parseBoundsOfPrimitive(
	node: XmlNode,
	offset: Point2D
): { x: number; y: number; width: number; height: number; cornerRadius: number } {
	if (node.tag === 'rect') {
		return {
			x: num(node.attrs.x) + offset.x,
			y: num(node.attrs.y) + offset.y,
			width: Math.max(1, num(node.attrs.width, 100)),
			height: Math.max(1, num(node.attrs.height, 60)),
			cornerRadius: num(node.attrs.rx, num(node.attrs.ry, 0))
		};
	}
	if (node.tag === 'ellipse') {
		const rx = num(node.attrs.rx, 50);
		const ry = num(node.attrs.ry, 50);
		return {
			x: num(node.attrs.cx) + offset.x - rx,
			y: num(node.attrs.cy) + offset.y - ry,
			width: Math.max(1, rx * 2),
			height: Math.max(1, ry * 2),
			cornerRadius: 0
		};
	}
	if (node.tag === 'circle') {
		const r = num(node.attrs.r, 40);
		return {
			x: num(node.attrs.cx) + offset.x - r,
			y: num(node.attrs.cy) + offset.y - r,
			width: Math.max(1, r * 2),
			height: Math.max(1, r * 2),
			cornerRadius: 0
		};
	}
	if (node.tag === 'polygon') {
		const pts = parsePointsAttr(node.attrs.points, offset);
		if (pts.length > 0) {
			const xs = pts.map((p) => p.x);
			const ys = pts.map((p) => p.y);
			const minX = Math.min(...xs);
			const minY = Math.min(...ys);
			return {
				x: minX,
				y: minY,
				width: Math.max(1, Math.max(...xs) - minX),
				height: Math.max(1, Math.max(...ys) - minY),
				cornerRadius: 0
			};
		}
	}
	return { x: offset.x, y: offset.y, width: 100, height: 60, cornerRadius: 0 };
}

function extractOpacity(attrs: Record<string, string>): number {
	if (attrs.opacity === undefined) return 100;
	const n = parseFloat(attrs.opacity);
	if (!Number.isFinite(n)) return 100;
	return Math.max(0, Math.min(100, Math.round(n * 100)));
}

/**
 * Parse an SVG string into a canonical SkisseScene.
 * Supports both semantic Skisse SVGs (data-skisse-*) and plain SVGs (including <style> CSS classes,
 * <g transform="translate(...)">, orthogonal <path> commands, marker-start/end, and font sizes).
 */
export function svgToScene(svgString: string): SkisseScene {
	const scene = createEmptyScene();
	const root = parseSvgXml(svgString);
	if (!root || root.tag !== 'svg') return scene;

	const bg = root.attrs['data-skisse-bg'] as BackgroundMode | undefined;
	if (bg === 'white' || bg === 'transparent' || bg === 'custom') {
		scene.background = bg;
	}
	if (root.attrs['data-skisse-bg-color']) {
		scene.backgroundCustomColor = root.attrs['data-skisse-bg-color'];
	}

	// Collect all <style> CSS rules up-front
	const cssRules: CssRule[] = [];
	const collectStyles = (n: XmlNode) => {
		if (n.tag === 'style' && n.text) {
			cssRules.push(...parseCssStylesheet(n.text));
		}
		for (const c of n.children) collectStyles(c);
	};
	collectStyles(root);

	const resolveStyle = (node: XmlNode, inherited: Record<string, string>): Record<string, string> => {
		const merged: Record<string, string> = {};
		for (const prop of INHERITED_SVG_PROPS) {
			if (inherited[prop] !== undefined) merged[prop] = inherited[prop];
		}
		for (const rule of cssRules) {
			if (matchesSimpleSelector(node, rule.selector)) {
				Object.assign(merged, rule.decls);
			}
		}
		// Presentation attributes override CSS rules in SVG; inline style overrides both
		for (const [k, v] of Object.entries(node.attrs)) {
			if (k !== 'style') merged[k] = v;
		}
		Object.assign(merged, parseInlineStyle(node.attrs.style));
		return merged;
	};

	const orphanShapeTexts: Array<{ parentId: string; id: string; html: string; fontFamily: string; color: string; fontSize: number }> = [];
	const orphanArrowTexts: Array<{ parentId: string; id: string; html: string; fontFamily: string; color: string; fontSize: number }> = [];
	const plainTextsForHeuristics: SceneFreeText[] = [];
	let isSkisseSvg = !!root.attrs['data-skisse-version'];

	const visit = (node: XmlNode, inheritedStyle: Record<string, string>, offset: Point2D, inheritedGroupId?: string) => {
		const role = node.attrs['data-skisse-role'];
		if (role === 'background' || node.tag === 'defs' || node.tag === 'style' || node.tag === 'title' || node.tag === 'desc') {
			return;
		}

		const style = resolveStyle(node, inheritedStyle);
		const localTranslate = parseTranslate(node.attrs.transform);
		const curOffset: Point2D = { x: offset.x + localTranslate.x, y: offset.y + localTranslate.y };

		const skType = node.attrs['data-skisse-type'];
		if (skType) isSkisseSvg = true;
		const groupId = node.attrs['data-skisse-group'] || inheritedGroupId;

		// --- Skisse semantic shape group ---
		if (skType === 'rectangle' || skType === 'circle' || skType === 'triangle' || skType === 'diamond') {
			const id = node.attrs['data-skisse-id'] || generateId('shp');
			const prim =
				node.tag === 'g'
					? node.children.find((c) => ['rect', 'ellipse', 'circle', 'polygon'].includes(c.tag)) ?? node
					: node;
			const primStyle = prim === node ? style : resolveStyle(prim, style);
			const primTranslate = prim === node ? { x: 0, y: 0 } : parseTranslate(prim.attrs.transform);
			const bounds = parseBoundsOfPrimitive(prim, {
				x: curOffset.x + primTranslate.x,
				y: curOffset.y + primTranslate.y
			});
			const fillRaw = primStyle.fill ?? '#ffffff';
			const noFill = node.attrs['data-skisse-no-fill'] === 'true' || fillRaw === 'none' || fillRaw === 'transparent';

			const textChild = node.children.find(
				(c) => c.tag === 'text' && (c.attrs['data-skisse-type'] === 'shape-text' || !c.attrs['data-skisse-type'])
			);
			const textStyle = textChild ? resolveStyle(textChild, style) : {};

			const shape: SceneShape = {
				kind: 'shape',
				id,
				type: skType as ShapeType,
				x: bounds.x,
				y: bounds.y,
				width: bounds.width,
				height: bounds.height,
				fill: noFill ? '#ffffff' : fillRaw,
				stroke: primStyle.stroke ?? '#000000',
				strokeWidth: primStyle.stroke === 'none' ? 0 : num(primStyle['stroke-width'], 2),
				noFill,
				dashStyle: parseDashStyle(primStyle),
				cornerRadius: num(node.attrs['data-skisse-corner-radius'], bounds.cornerRadius),
				opacity: extractOpacity(style),
				groupId,
				label: textChild
					? {
							id: textChild.attrs['data-skisse-id'] || generateId('stxt'),
							html: svgTextNodeToHtml(textChild, textStyle),
							fontFamily: textStyle['data-skisse-font'] || textStyle['font-family'] || DEFAULT_FONT_FAMILY,
							color: textStyle.fill || '#000000',
							fontSize: num(textStyle['font-size'], 14)
						}
					: undefined
			};
			scene.items.push(shape);
			return;
		}

		// --- Skisse semantic arrow group ---
		if (skType === 'arrow') {
			const id = node.attrs['data-skisse-id'] || generateId('arr');
			const lineNode =
				node.tag === 'g'
					? node.children.find((c) => c.attrs['data-skisse-role'] === 'arrow-line' || c.tag === 'path' || c.tag === 'line')
					: node;
			const lineStyle = lineNode ? resolveStyle(lineNode, style) : style;

			let endpoints = { from: { x: curOffset.x, y: curOffset.y }, to: { x: curOffset.x + 100, y: curOffset.y } };
			if (lineNode?.tag === 'line') {
				endpoints = {
					from: { x: num(lineNode.attrs.x1) + curOffset.x, y: num(lineNode.attrs.y1) + curOffset.y },
					to: { x: num(lineNode.attrs.x2) + curOffset.x, y: num(lineNode.attrs.y2) + curOffset.y }
				};
			} else if (lineNode?.attrs.d) {
				const geom = parsePathGeometry(lineNode.attrs.d, curOffset);
				endpoints = { from: geom.from, to: geom.to };
			}

			const fromId = node.attrs['data-skisse-from-id'];
			const fromSide = node.attrs['data-skisse-from-side'] as ConnectionSide | undefined;
			const toId = node.attrs['data-skisse-to-id'];
			const toSide = node.attrs['data-skisse-to-side'] as ConnectionSide | undefined;

			const textChild = node.children.find((c) => c.tag === 'text');
			const textStyle = textChild ? resolveStyle(textChild, style) : {};
			const arrow: SceneArrow = {
				kind: 'arrow',
				id,
				from: endpoints.from,
				to: endpoints.to,
				fromRef: fromId && fromSide ? { id: fromId, side: fromSide } : null,
				toRef: toId && toSide ? { id: toId, side: toSide } : null,
				bendOffset: {
					x: num(node.attrs['data-skisse-bend-x'], 0),
					y: num(node.attrs['data-skisse-bend-y'], 0)
				},
				startCap: (node.attrs['data-skisse-start-cap'] as ArrowCap) || 'none',
				endCap: (node.attrs['data-skisse-end-cap'] as ArrowCap) || 'arrow',
				stroke: lineStyle.stroke ?? '#000000',
				strokeWidth: num(lineStyle['stroke-width'], 2),
				dashStyle: parseDashStyle(lineStyle),
				opacity: extractOpacity(style),
				groupId,
				label: textChild
					? {
							id: textChild.attrs['data-skisse-id'] || generateId('atxt'),
							html: svgTextNodeToHtml(textChild, textStyle),
							fontFamily: textStyle['data-skisse-font'] || textStyle['font-family'] || DEFAULT_FONT_FAMILY,
							color: textStyle.fill || '#000000',
							fontSize: num(textStyle['font-size'], 14)
						}
					: undefined
			};
			scene.items.push(arrow);
			return;
		}

		// --- Standalone Skisse shape-text / arrow-text ---
		if (skType === 'shape-text' && node.attrs['data-skisse-parent']) {
			orphanShapeTexts.push({
				parentId: node.attrs['data-skisse-parent'],
				id: node.attrs['data-skisse-id'] || generateId('stxt'),
				html: svgTextNodeToHtml(node, style),
				fontFamily: style['data-skisse-font'] || style['font-family'] || DEFAULT_FONT_FAMILY,
				color: style.fill || '#000000',
				fontSize: num(style['font-size'], 14)
			});
			return;
		}
		if (skType === 'arrow-text' && node.attrs['data-skisse-parent']) {
			orphanArrowTexts.push({
				parentId: node.attrs['data-skisse-parent'],
				id: node.attrs['data-skisse-id'] || generateId('atxt'),
				html: svgTextNodeToHtml(node, style),
				fontFamily: style['data-skisse-font'] || style['font-family'] || DEFAULT_FONT_FAMILY,
				color: style.fill || '#000000',
				fontSize: num(style['font-size'], 14)
			});
			return;
		}
		if (skType === 'arrow-text-bg') {
			return;
		}

		// --- Skisse free text ---
		if (skType === 'text') {
			const ft: SceneFreeText = {
				kind: 'text',
				id: node.attrs['data-skisse-id'] || generateId('txt'),
				x: num(node.attrs.x) + curOffset.x,
				y: num(node.attrs.y) + curOffset.y,
				html: svgTextNodeToHtml(node, style),
				fontFamily: style['data-skisse-font'] || style['font-family'] || DEFAULT_FONT_FAMILY,
				color: style.fill || '#000000',
				fontSize: num(style['font-size'], 14),
				justify: (node.attrs['data-skisse-justify'] as TextJustify) || 'left',
				opacity: extractOpacity(style),
				groupId
			};
			scene.items.push(ft);
			return;
		}

		// --- Skisse image ---
		if (skType === 'image' || node.tag === 'image') {
			const href = node.attrs.href || node.attrs['xlink:href'] || '';
			if (href) {
				const img: SceneImage = {
					kind: 'image',
					id: node.attrs['data-skisse-id'] || generateId('img'),
					x: num(node.attrs.x) + curOffset.x,
					y: num(node.attrs.y) + curOffset.y,
					width: Math.max(1, num(node.attrs.width, 100)),
					height: Math.max(1, num(node.attrs.height, 100)),
					href,
					opacity: extractOpacity(style),
					groupId
				};
				scene.items.push(img);
			}
			return;
		}

		// --- Plain SVG containers ---
		if (node.tag === 'g' || node.tag === 'svg') {
			for (const child of node.children) visit(child, style, curOffset, groupId);
			return;
		}

		// --- Plain SVG shapes ---
		if (node.tag === 'rect' || node.tag === 'circle' || node.tag === 'ellipse' || node.tag === 'polygon') {
			const bounds = parseBoundsOfPrimitive(node, curOffset);
			let inferredType: ShapeType = 'rectangle';
			if (node.tag === 'circle' || node.tag === 'ellipse') inferredType = 'circle';
			else if (node.tag === 'polygon') {
				const pts = parsePointsAttr(node.attrs.points, curOffset);
				inferredType = pts.length === 3 ? 'triangle' : 'diamond';
			}
			const fillRaw = style.fill ?? '#000000';
			const noFill = fillRaw === 'none' || fillRaw === 'transparent';
			// In SVG, omitting `stroke` means NO stroke (not black!)
			const hasStroke = style.stroke !== undefined && style.stroke !== 'none' && style.stroke !== 'transparent';
			scene.items.push({
				kind: 'shape',
				id: node.attrs.id || generateId('shp'),
				type: inferredType,
				x: bounds.x,
				y: bounds.y,
				width: bounds.width,
				height: bounds.height,
				fill: noFill ? '#ffffff' : fillRaw,
				stroke: hasStroke ? style.stroke : 'none',
				strokeWidth: hasStroke ? num(style['stroke-width'], 1.5) : 0,
				noFill,
				dashStyle: parseDashStyle(style),
				cornerRadius: bounds.cornerRadius,
				opacity: extractOpacity(style),
				groupId
			});
			return;
		}

		// --- Plain SVG lines / paths / polylines ---
		if (node.tag === 'line' || node.tag === 'path' || node.tag === 'polyline') {
			let from: Point2D;
			let to: Point2D;
			let bendOffset: Point2D = { x: 0, y: 0 };

			if (node.tag === 'line') {
				from = { x: num(node.attrs.x1) + curOffset.x, y: num(node.attrs.y1) + curOffset.y };
				to = { x: num(node.attrs.x2) + curOffset.x, y: num(node.attrs.y2) + curOffset.y };
			} else if (node.tag === 'polyline') {
				const pts = parsePointsAttr(node.attrs.points, curOffset);
				from = pts[0] ?? curOffset;
				to = pts[pts.length - 1] ?? { x: curOffset.x + 100, y: curOffset.y };
				if (pts.length >= 3) {
					const midPt = pts[Math.floor(pts.length / 2)];
					bendOffset = {
						x: midPt.x - (from.x + to.x) / 2,
						y: midPt.y - (from.y + to.y) / 2
					};
				}
			} else {
				const geom = parsePathGeometry(node.attrs.d, curOffset);
				from = geom.from;
				to = geom.to;
				bendOffset = geom.bendOffset;
			}

			const hasStartMarker = Boolean(style['marker-start'] && style['marker-start'] !== 'none');
			const hasEndMarker = Boolean(style['marker-end'] && style['marker-end'] !== 'none');
			const strokeColor =
				style.stroke && style.stroke !== 'none' ? style.stroke : '#1e293b';

			scene.items.push({
				kind: 'arrow',
				id: node.attrs.id || generateId('arr'),
				from,
				to,
				fromRef: null,
				toRef: null,
				bendOffset,
				startCap: hasStartMarker ? 'arrow' : 'none',
				endCap: hasEndMarker ? 'arrow' : 'none',
				stroke: strokeColor,
				strokeWidth: num(style['stroke-width'], 2),
				dashStyle: parseDashStyle(style),
				opacity: extractOpacity(style),
				groupId
			});
			return;
		}

		// --- Plain SVG <text> ---
		if (node.tag === 'text') {
			const html = svgTextNodeToHtml(node, style);
			if (!html.replace(/<[^>]+>/g, '').trim()) return;
			const anchor = style['text-anchor'];
			const justify: TextJustify = anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left';
			const fontSize = num(style['font-size'], 14);
			// In SVG, y is the baseline by default unless dominant-baseline="central"|"middle".
			// Shift slightly up when using baseline so optical center matches Paper.js raster center.
			const baseline = style['dominant-baseline'];
			const yAdjust = baseline === 'central' || baseline === 'middle' ? 0 : -fontSize * 0.3;

			plainTextsForHeuristics.push({
				kind: 'text',
				id: node.attrs.id || generateId('txt'),
				x: num(node.attrs.x) + curOffset.x,
				y: num(node.attrs.y) + curOffset.y + yAdjust,
				html,
				fontFamily: style['font-family'] || DEFAULT_FONT_FAMILY,
				color: style.fill && style.fill !== 'none' ? style.fill : '#1e293b',
				fontSize,
				justify,
				opacity: extractOpacity(style),
				groupId
			});
		}
	};

	visit(root, {}, { x: 0, y: 0 });

	// Attach orphan semantic shape-text / arrow-text
	for (const st of orphanShapeTexts) {
		const shape = scene.items.find((i): i is SceneShape => i.kind === 'shape' && i.id === st.parentId);
		if (shape) {
			shape.label = {
				id: st.id,
				html: st.html,
				fontFamily: st.fontFamily,
				color: st.color,
				fontSize: st.fontSize
			};
		}
	}
	for (const at of orphanArrowTexts) {
		const arrow = scene.items.find((i): i is SceneArrow => i.kind === 'arrow' && i.id === at.parentId);
		if (arrow) {
			arrow.label = {
				id: at.id,
				html: at.html,
				fontFamily: at.fontFamily,
				color: at.color,
				fontSize: at.fontSize
			};
		}
	}

	// Smart heuristic for plain SVGs:
	// Only attach a plain <text> as a shape's centered label if:
	//  1. It is the ONLY plain <text> inside that shape,
	//  2. That shape does NOT contain other nested shapes (i.e. not an outer container box), and
	//  3. The text is already positioned near the vertical center of the shape.
	// Otherwise keep every <text> at its exact SVG coordinates so multi-line cards and container titles never collide!
	if (!isSkisseSvg && plainTextsForHeuristics.length > 0) {
		const shapes = scene.items.filter((i): i is SceneShape => i.kind === 'shape');
		const containsOtherShape = (s: SceneShape) =>
			shapes.some(
				(other) =>
					other !== s &&
					other.x >= s.x - 2 &&
					other.y >= s.y - 2 &&
					other.x + other.width <= s.x + s.width + 2 &&
					other.y + other.height <= s.y + s.height + 2
			);

		const textsInside = new Map<string, SceneFreeText[]>();
		for (const pt of plainTextsForHeuristics) {
			// Find smallest enclosing shape
			let smallest: SceneShape | null = null;
			let smallestArea = Infinity;
			for (const s of shapes) {
				if (pt.x >= s.x && pt.x <= s.x + s.width && pt.y >= s.y && pt.y <= s.y + s.height) {
					const area = s.width * s.height;
					if (area < smallestArea) {
						smallestArea = area;
						smallest = s;
					}
				}
			}
			if (smallest) {
				const list = textsInside.get(smallest.id) ?? [];
				list.push(pt);
				textsInside.set(smallest.id, list);
			}
		}

		const attached = new Set<string>();
		for (const s of shapes) {
			if (s.label || containsOtherShape(s)) continue;
			const inside = textsInside.get(s.id);
			if (inside && inside.length === 1) {
				const pt = inside[0];
				const cy = s.y + s.height / 2;
				if (Math.abs(pt.y - cy) <= s.height * 0.25) {
					s.label = {
						id: pt.id,
						html: pt.html,
						fontFamily: pt.fontFamily,
						color: pt.color,
						fontSize: pt.fontSize
					};
					attached.add(pt.id);
				}
			}
		}

		for (const pt of plainTextsForHeuristics) {
			if (!attached.has(pt.id)) scene.items.push(pt);
		}
	} else {
		for (const pt of plainTextsForHeuristics) scene.items.push(pt);
	}

	return scene;
}

/** Hydrate a live Paper.js drawing layer from a canonical SkisseScene. */
export function sceneToPaperLayer(paperScope: paper.PaperScope, scene: SkisseScene): void {
	const dl = paperScope.project.layers.find((l) => l.name === 'drawing');
	if (!dl) return;

	dl.activate();
	dl.removeChildren();

	// 1. Create shapes, images, and free texts first so arrows can connect to them
	for (const item of scene.items) {
		if (item.kind === 'shape') {
			const from = new paperScope.Point(item.x, item.y);
			const to = new paperScope.Point(item.x + item.width, item.y + item.height);
			const shape = createFinalShape(
				paperScope,
				item.type,
				from,
				to,
				{
					fill: item.fill,
					stroke: item.stroke,
					strokeWidth: item.strokeWidth,
					cornerRadius: item.cornerRadius,
					opacity: item.opacity,
					dashStyle: item.dashStyle,
					noFill: item.noFill
				},
				item.id
			);
			if (shape) {
				if (item.groupId) shape.data.groupId = item.groupId;
				if (item.label) {
					const fontSize = item.label.fontSize ?? 14;
					const raster = renderRichTextToRaster(
						paperScope,
						item.label.html,
						item.label.fontFamily,
						fontSize,
						item.label.color,
						'center'
					);
					raster.position = shape.bounds.center;
					raster.data.type = 'shape-text';
					raster.data.id = item.label.id;
					raster.data.html = item.label.html;
					raster.data.fontFamily = item.label.fontFamily;
					raster.data.fontSize = fontSize;
					raster.data.fillColor = item.label.color;
					raster.data.justify = 'center';
					raster.data.parentShapeId = item.id;
					shape.data.textItemId = item.label.id;
					raster.onLoad = () => {
						raster.position = shape.bounds.center;
					};
				}
			}
		} else if (item.kind === 'text') {
			const fontSize = item.fontSize ?? 14;
			const raster = renderRichTextToRaster(
				paperScope,
				item.html,
				item.fontFamily,
				fontSize,
				item.color,
				item.justify
			);
			raster.position = new paperScope.Point(item.x, item.y);
			raster.data.type = 'text';
			raster.data.id = item.id;
			raster.data.html = item.html;
			raster.data.fontFamily = item.fontFamily;
			raster.data.fontSize = fontSize;
			raster.data.fillColor = item.color;
			raster.data.justify = item.justify;
			raster.opacity = item.opacity / 100;
			if (item.groupId) raster.data.groupId = item.groupId;
			// Align raster horizontally according to SVG text-anchor once dimensions are known
			raster.onLoad = () => {
				if (item.justify === 'left') {
					raster.position = new paperScope.Point(item.x + raster.bounds.width / 2, item.y);
				} else if (item.justify === 'right') {
					raster.position = new paperScope.Point(item.x - raster.bounds.width / 2, item.y);
				} else {
					raster.position = new paperScope.Point(item.x, item.y);
				}
			};
		} else if (item.kind === 'image') {
			const raster = new paperScope.Raster(item.href);
			raster.position = new paperScope.Point(item.x + item.width / 2, item.y + item.height / 2);
			raster.data.type = 'image';
			raster.data.id = item.id;
			raster.opacity = item.opacity / 100;
			if (item.groupId) raster.data.groupId = item.groupId;
			raster.onLoad = () => {
				if (raster.width > 0 && raster.height > 0) {
					raster.scale(item.width / raster.width, item.height / raster.height);
					raster.position = new paperScope.Point(item.x + item.width / 2, item.y + item.height / 2);
				}
			};
		}
	}

	// 2. Create arrows and attach arrow-text labels
	for (const item of scene.items) {
		if (item.kind !== 'arrow') continue;
		const from = new paperScope.Point(item.from.x, item.from.y);
		const to = new paperScope.Point(item.to.x, item.to.y);
		const bend = new paperScope.Point(item.bendOffset.x, item.bendOffset.y);
		const arrow = createArrow(
			paperScope,
			from,
			to,
			{
				stroke: item.stroke,
				strokeWidth: item.strokeWidth,
				startCap: item.startCap,
				endCap: item.endCap,
				opacity: item.opacity,
				dashStyle: item.dashStyle
			},
			item.id,
			bend
		);
		arrow.data.connections = {
			fromId: item.fromRef?.id ?? null,
			fromSide: item.fromRef?.side ?? null,
			toId: item.toRef?.id ?? null,
			toSide: item.toRef?.side ?? null
		};
		if (item.groupId) arrow.data.groupId = item.groupId;
	}

	// 3. Snap connected arrows to exact shape connection points
	refreshArrowConnections(paperScope);

	// 4. Create arrow labels positioned at final midpoints
	for (const item of scene.items) {
		if (item.kind !== 'arrow' || !item.label) continue;
		const arrow = dl.children.find((c) => c.data?.id === item.id) as paper.Group | undefined;
		if (!arrow) continue;
		const midpoint = (arrow.children[0] as paper.Path).segments[1].point;
		const fontSize = item.label.fontSize ?? 14;
		const raster = renderRichTextToRaster(
			paperScope,
			item.label.html,
			item.label.fontFamily,
			fontSize,
			item.label.color,
			'center'
		);
		raster.position = midpoint;
		raster.data.type = 'arrow-text';
		raster.data.id = item.label.id;
		raster.data.html = item.label.html;
		raster.data.fontFamily = item.label.fontFamily;
		raster.data.fontSize = fontSize;
		raster.data.fillColor = item.label.color;
		raster.data.justify = 'center';
		raster.data.parentArrowId = item.id;
		arrow.data.textItemId = item.label.id;

		const labelId = item.label.id;
		const pillStroke = item.stroke || '#475569';
		raster.onLoad = () => {
			const liveArrow = dl.children.find((c) => c.data?.id === item.id) as paper.Group | undefined;
			const liveMid = liveArrow
				? (liveArrow.children[0] as paper.Path).segments[1].point
				: midpoint;
			raster.position = liveMid;
			const pillRect = raster.bounds.expand(24, 8);
			const bg = new paperScope.Path.Rectangle({
				rectangle: pillRect,
				radius: Math.min(pillRect.width, pillRect.height) / 2,
				fillColor: '#ffffff' as unknown as paper.Color,
				strokeColor: pillStroke as unknown as paper.Color,
				strokeWidth: 1.25
			});
			bg.data.type = 'arrow-text-bg';
			bg.data.parentTextId = labelId;
			bg.insertBelow(raster);
		};
	}
}
