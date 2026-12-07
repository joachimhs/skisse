// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type paper from 'paper';
import { generateId } from '../util/uuid.js';

export interface TextEditingContext {
	paperScope: paper.PaperScope;
	canvasEl: HTMLCanvasElement;
	getDrawingLayer(): paper.Layer | undefined;
}

export interface TextRun {
	text: string;
	bold: boolean;
	italic: boolean;
	underline: boolean;
}

/** DOM-independent rich-text HTML parser supporting <b>, <strong>, <i>, <em>, <u>, <br>, <div>, <p>. */
export function parseHtmlStringToRuns(html: string): TextRun[][] {
	const lines: TextRun[][] = [[]];
	const normalized = (html || '').replace(/\r\n/g, '\n');

	let bold = 0;
	let italic = 0;
	let underline = 0;

	const pushText = (raw: string) => {
		const decoded = raw
			.replace(/&nbsp;/g, ' ')
			.replace(/&lt;/g, '<')
			.replace(/&gt;/g, '>')
			.replace(/&quot;/g, '"')
			.replace(/&#39;/g, "'")
			.replace(/&amp;/g, '&');
		if (!decoded) return;
		const parts = decoded.split('\n');
		for (let i = 0; i < parts.length; i++) {
			if (i > 0) lines.push([]);
			if (parts[i]) {
				lines[lines.length - 1].push({
					text: parts[i],
					bold: bold > 0,
					italic: italic > 0,
					underline: underline > 0
				});
			}
		}
	};

	const tokenRegex = /<(\/?)([a-zA-Z0-9]+)[^>]*>|([^<]+)/g;
	let match: RegExpExecArray | null;
	while ((match = tokenRegex.exec(normalized)) !== null) {
		if (match[3] !== undefined) {
			pushText(match[3]);
		} else {
			const isClosing = match[1] === '/';
			const tag = match[2].toLowerCase();
			if (tag === 'br') {
				lines.push([]);
			} else if (tag === 'div' || tag === 'p') {
				if (!isClosing && lines[lines.length - 1].length > 0) {
					lines.push([]);
				} else if (isClosing) {
					lines.push([]);
				}
			} else if (tag === 'b' || tag === 'strong') {
				bold = isClosing ? Math.max(0, bold - 1) : bold + 1;
			} else if (tag === 'i' || tag === 'em') {
				italic = isClosing ? Math.max(0, italic - 1) : italic + 1;
			} else if (tag === 'u') {
				underline = isClosing ? Math.max(0, underline - 1) : underline + 1;
			}
		}
	}

	while (lines.length > 1 && lines[lines.length - 1].length === 0) {
		lines.pop();
	}
	return lines;
}

export function stripHtmlToPlainText(html: string): string {
	return parseHtmlStringToRuns(html)
		.map((line) => line.map((r) => r.text).join(''))
		.join('\n')
		.trim();
}

export function renderRichTextToRaster(
	ps: paper.PaperScope,
	html: string,
	fontFamily: string,
	fontSize: number,
	color: string,
	justify: string
): paper.Raster {
	const lines = parseHtmlStringToRuns(html);
	const lineHeight = fontSize * 1.5;
	const scale = typeof window !== 'undefined' && window.devicePixelRatio >= 2 ? 4 : 3;
	const padding = 4;
	const canvas = document.createElement('canvas');
	const ctx = canvas.getContext('2d')!;

	let maxWidth = 0;
	for (const line of lines) {
		let w = 0;
		for (const run of line) {
			ctx.font = `${run.italic ? 'italic ' : ''}${run.bold ? 'bold ' : ''}${fontSize}px ${fontFamily}`;
			w += ctx.measureText(run.text).width;
		}
		maxWidth = Math.max(maxWidth, w);
	}

	ctx.font = `${fontSize}px ${fontFamily}`;
	const metrics = ctx.measureText('Mg');
	const ascent = metrics.fontBoundingBoxAscent || metrics.actualBoundingBoxAscent || fontSize * 0.8;
	const descent = metrics.fontBoundingBoxDescent || metrics.actualBoundingBoxDescent || fontSize * 0.25;

	const lineCount = Math.max(1, lines.length);
	const textHeight = (lineCount - 1) * lineHeight + ascent + descent;

	const totalW = Math.max(10, Math.ceil(maxWidth) + padding * 2);
	const totalH = Math.max(10, Math.ceil(textHeight) + padding * 2);

	canvas.width = totalW * scale;
	canvas.height = totalH * scale;
	ctx.scale(scale, scale);

	let y = padding + ascent;
	for (const line of lines) {
		let lineW = 0;
		if (justify === 'center' || justify === 'right') {
			for (const run of line) {
				ctx.font = `${run.italic ? 'italic ' : ''}${run.bold ? 'bold ' : ''}${fontSize}px ${fontFamily}`;
				lineW += ctx.measureText(run.text).width;
			}
		}
		let x =
			justify === 'center'
				? (totalW - lineW) / 2
				: justify === 'right'
					? totalW - padding - lineW
					: padding;
		for (const run of line) {
			ctx.font = `${run.italic ? 'italic ' : ''}${run.bold ? 'bold ' : ''}${fontSize}px ${fontFamily}`;
			ctx.fillStyle = color;
			ctx.fillText(run.text, x, y);
			const w = ctx.measureText(run.text).width;
			if (run.underline) {
				ctx.beginPath();
				ctx.moveTo(x, y + 2);
				ctx.lineTo(x + w, y + 2);
				ctx.strokeStyle = color;
				ctx.lineWidth = 1;
				ctx.stroke();
			}
			x += w;
		}
		y += lineHeight;
	}

	const raster = new ps.Raster(canvas.toDataURL('image/png'));
	raster.scale(1 / scale);
	return raster;
}

export function createTextEditWrapper(
	viewX: number,
	viewY: number,
	width: string,
	initialHtml: string,
	align: string,
	fontFamily = 'Poppins, sans-serif'
): { wrapper: HTMLDivElement; editor: HTMLDivElement } {
	const wrapper = document.createElement('div');
	wrapper.style.position = 'absolute';
	wrapper.style.left = `${viewX}px`;
	wrapper.style.top = `${viewY}px`;
	wrapper.style.zIndex = '100';

	const toolbar = document.createElement('div');
	toolbar.style.cssText =
		'display:flex;gap:2px;padding:3px 4px;background:#f0f4f8;border:2px solid #007bff;border-bottom:none;border-radius:4px 4px 0 0;';

	function createFmtBtn(label: string, cmd: string): HTMLButtonElement {
		const btn = document.createElement('button');
		btn.innerHTML = label;
		btn.style.cssText =
			'padding:2px 7px;border:1px solid #cbd5e1;border-radius:3px;background:white;color:#1e293b;cursor:pointer;font-size:13px;font-family:serif;line-height:1.2;min-width:28px;';
		btn.addEventListener('mousedown', (e) => {
			e.preventDefault();
			document.execCommand(cmd, false);
			updateBtnStates();
		});
		return btn;
	}

	const boldBtn = createFmtBtn('<b>B</b>', 'bold');
	const italicBtn = createFmtBtn('<i>I</i>', 'italic');
	const underlineBtn = createFmtBtn('<u>U</u>', 'underline');
	toolbar.appendChild(boldBtn);
	toolbar.appendChild(italicBtn);
	toolbar.appendChild(underlineBtn);

	function updateBtnStates() {
		[
			{ btn: boldBtn, cmd: 'bold' },
			{ btn: italicBtn, cmd: 'italic' },
			{ btn: underlineBtn, cmd: 'underline' }
		].forEach(({ btn, cmd }) => {
			const active = document.queryCommandState(cmd);
			btn.style.background = active ? '#007bff' : 'white';
			btn.style.color = active ? 'white' : '#1e293b';
		});
	}

	const editor = document.createElement('div');
	editor.contentEditable = 'true';
	editor.style.cssText = `width:${width};min-width:220px;min-height:80px;max-height:300px;overflow-y:auto;font-family:${fontFamily};font-size:14px;text-align:${align};border:2px solid #007bff;border-top:none;border-bottom:none;padding:8px 10px;background:white;outline:none;box-sizing:border-box;white-space:pre-wrap;word-break:break-word;line-height:1.5;`;
	editor.innerHTML = initialHtml || '';

	const hint = document.createElement('div');
	hint.textContent = 'Enter = bekreft · Shift+Enter = linjeskift · Ctrl+B/I/U · Esc = avbryt';
	hint.style.cssText =
		'font-family:Poppins,sans-serif;font-size:10px;color:#64748b;background:#f0f4f8;border-radius:0 0 4px 4px;border:2px solid #007bff;border-top:none;padding:2px 6px;white-space:nowrap;';

	wrapper.appendChild(toolbar);
	wrapper.appendChild(editor);
	wrapper.appendChild(hint);

	editor.addEventListener('keyup', updateBtnStates);
	editor.addEventListener('mouseup', updateBtnStates);
	editor.addEventListener('keydown', (e) => {
		if (e.key === 'Enter' && !e.shiftKey) {
			e.preventDefault();
			editor.blur();
		}
		if (e.key === 'Escape') {
			editor.dataset.cancelled = 'true';
			editor.blur();
		}
	});

	setTimeout(updateBtnStates, 10);
	return { wrapper, editor };
}

export function createTextOverlay(
	ctx: TextEditingContext,
	canvasPoint: paper.Point,
	getToolDefaults: (type: string) => Record<string, unknown>,
	onSaveState: () => void
): void {
	const { paperScope, canvasEl } = ctx;
	const viewPoint = paperScope.view.projectToView(canvasPoint);
	const textDefaults = getToolDefaults('text');
	const fontFamily = (textDefaults.fontFamily as string) || 'Poppins, sans-serif';
	const { wrapper, editor } = createTextEditWrapper(
		viewPoint.x,
		viewPoint.y,
		'auto',
		'',
		'left',
		fontFamily
	);

	canvasEl.parentElement!.appendChild(wrapper);
	setTimeout(() => editor.focus(), 0);

	editor.addEventListener('blur', () => {
		const html = editor.innerHTML;
		const plainText = editor.textContent?.trim() || '';
		if (plainText && editor.dataset.cancelled !== 'true') {
			const color = (textDefaults.fill as string) || '#000000';
			const raster = renderRichTextToRaster(paperScope, html, fontFamily, 14, color, 'left');
			raster.position = canvasPoint;
			raster.data.type = 'text';
			raster.data.id = generateId('txt');
			raster.data.html = html;
			raster.data.fontFamily = fontFamily;
			raster.data.fillColor = color;
			raster.data.justify = 'left';
			raster.opacity = ((textDefaults.opacity as number) ?? 100) / 100;
			onSaveState();
		}
		wrapper.remove();
	});
}

export function editFreeText(
	ctx: TextEditingContext,
	item: paper.Item,
	onSaveState: () => void,
	onClearSelection: () => void,
	onSetSelected: (item: paper.Item) => void
): void {
	const { paperScope, canvasEl } = ctx;
	const pos = item.position.clone();
	const existingHtml =
		item.data.html || item.data.content || (item as unknown as { content?: string }).content || '';
	const fontFamily = item.data.fontFamily || 'Poppins, sans-serif';
	const fontSize = item.data.fontSize || 14;
	const color = item.data.fillColor || '#000000';
	const justify = item.data.justify || 'left';
	const viewPoint = paperScope.view.projectToView(pos);

	const { wrapper, editor } = createTextEditWrapper(
		viewPoint.x,
		viewPoint.y,
		'auto',
		existingHtml,
		justify,
		fontFamily
	);

	item.visible = false;
	canvasEl.parentElement!.appendChild(wrapper);
	setTimeout(() => {
		editor.focus();
		const range = document.createRange();
		range.selectNodeContents(editor);
		const sel = window.getSelection();
		sel?.removeAllRanges();
		sel?.addRange(range);
	}, 0);

	editor.addEventListener('blur', () => {
		if (editor.dataset.cancelled === 'true') {
			item.visible = true;
			wrapper.remove();
			return;
		}
		const html = editor.innerHTML;
		const plainText = editor.textContent?.trim() || '';
		if (plainText) {
			item.remove();
			const raster = renderRichTextToRaster(paperScope, html, fontFamily, fontSize, color, justify);
			raster.position = pos;
			raster.data.type = item.data.type;
			raster.data.id = item.data.id;
			raster.data.html = html;
			raster.data.fontFamily = fontFamily;
			raster.data.fontSize = fontSize;
			raster.data.fillColor = color;
			raster.data.justify = justify;
			if (item.data.groupId) raster.data.groupId = item.data.groupId;
			raster.opacity = item.opacity ?? 1;
			onSetSelected(raster);
			onSaveState();
		} else {
			item.remove();
			onClearSelection();
			onSaveState();
		}
		wrapper.remove();
	});
}

export function editTextInShape(
	ctx: TextEditingContext,
	item: paper.Item,
	getToolDefaults: (type: string) => Record<string, unknown>,
	onSaveState: () => void
): void {
	const { paperScope, canvasEl } = ctx;
	const textDefaults = getToolDefaults('text');
	const fontFamily = (textDefaults.fontFamily as string) || 'Poppins, sans-serif';
	const color = (textDefaults.fill as string) || '#000000';

	let existingTextItem: paper.Item | null = null;
	if (item.data.textItemId) {
		const dl = ctx.getDrawingLayer();
		if (dl) {
			existingTextItem =
				dl.children.find((c: paper.Item) => c.data?.id === item.data.textItemId) ?? null;
		}
	}

	const existingHtml =
		existingTextItem?.data.html ||
		(existingTextItem as unknown as { content?: string })?.content ||
		'';

	const viewTL = paperScope.view.projectToView(item.bounds.topLeft);
	const viewBR = paperScope.view.projectToView(item.bounds.bottomRight);
	const viewWidth = Math.max(120, viewBR.x - viewTL.x);
	const viewHeight = Math.max(36, viewBR.y - viewTL.y);
	const viewCenterX = (viewTL.x + viewBR.x) / 2;
	const toolbarHeight = 30;

	const { wrapper, editor } = createTextEditWrapper(
		viewCenterX - viewWidth / 2,
		viewTL.y - toolbarHeight,
		`${viewWidth}px`,
		existingHtml,
		'center',
		fontFamily
	);

	editor.style.minWidth = '0';
	editor.style.minHeight = `${viewHeight}px`;
	editor.style.maxHeight = `${viewHeight}px`;

	if (existingTextItem) existingTextItem.visible = false;
	canvasEl.parentElement!.appendChild(wrapper);
	setTimeout(() => {
		editor.focus();
		if (existingHtml) {
			const range = document.createRange();
			range.selectNodeContents(editor);
			const sel = window.getSelection();
			sel?.removeAllRanges();
			sel?.addRange(range);
		}
	}, 0);

	const shapeId = item.data.id;
	editor.addEventListener('blur', () => {
		if (editor.dataset.cancelled === 'true') {
			if (existingTextItem) existingTextItem.visible = true;
			wrapper.remove();
			return;
		}
		const html = editor.innerHTML;
		const plainText = editor.textContent?.trim() || '';

		const dl = ctx.getDrawingLayer();
		const liveShape = dl?.children.find((c: paper.Item) => c.data?.id === shapeId);

		if (existingTextItem) {
			existingTextItem.remove();
			if (liveShape) liveShape.data.textItemId = null;
		}

		if (plainText && liveShape) {
			const raster = renderRichTextToRaster(paperScope, html, fontFamily, 14, color, 'center');
			raster.position = liveShape.bounds.center;
			raster.data.type = 'shape-text';
			raster.data.id = existingTextItem?.data.id || generateId('stxt');
			raster.data.html = html;
			raster.data.fontFamily = fontFamily;
			raster.data.fillColor = color;
			raster.data.justify = 'center';
			raster.data.parentShapeId = shapeId;
			liveShape.data.textItemId = raster.data.id;
		}

		onSaveState();
		wrapper.remove();
	});
}

export function moveTextWithShape(
	getDrawingLayer: () => paper.Layer | undefined,
	item: paper.Item
): void {
	if (!item.data?.textItemId) return;
	const dl = getDrawingLayer();
	if (!dl) return;
	const textItem = dl.children.find((c: paper.Item) => c.data?.id === item.data.textItemId);
	if (textItem) {
		textItem.position = item.bounds.center;
	}
}

export function editTextOnArrow(
	ctx: TextEditingContext,
	arrowGroup: paper.Item,
	getToolDefaults: (type: string) => Record<string, unknown>,
	onSaveState: () => void
): void {
	const { paperScope, canvasEl } = ctx;
	const textDefaults = getToolDefaults('text');
	const fontFamily = (textDefaults.fontFamily as string) || 'Poppins, sans-serif';
	const color = (textDefaults.fill as string) || '#000000';

	let existingTextItem: paper.Item | null = null;
	if (arrowGroup.data.textItemId) {
		const dl = ctx.getDrawingLayer();
		if (dl) {
			existingTextItem =
				dl.children.find((c: paper.Item) => c.data?.id === arrowGroup.data.textItemId) ?? null;
		}
	}

	const existingHtml =
		existingTextItem?.data.html ||
		(existingTextItem as unknown as { content?: string })?.content ||
		'';
	const midpoint = ((arrowGroup as paper.Group).children[0] as paper.Path).segments[1].point;
	const viewPoint = paperScope.view.projectToView(midpoint);

	const { wrapper, editor } = createTextEditWrapper(
		viewPoint.x - 110,
		viewPoint.y - 60,
		'220px',
		existingHtml,
		'center',
		fontFamily
	);

	if (existingTextItem) existingTextItem.visible = false;
	canvasEl.parentElement!.appendChild(wrapper);
	setTimeout(() => {
		editor.focus();
		if (existingHtml) {
			const range = document.createRange();
			range.selectNodeContents(editor);
			const sel = window.getSelection();
			sel?.removeAllRanges();
			sel?.addRange(range);
		}
	}, 0);

	const arrowId = arrowGroup.data.id;
	editor.addEventListener('blur', () => {
		if (editor.dataset.cancelled === 'true') {
			if (existingTextItem) existingTextItem.visible = true;
			wrapper.remove();
			return;
		}
		const html = editor.innerHTML;
		const plainText = editor.textContent?.trim() || '';

		const dl = ctx.getDrawingLayer();
		const liveArrow = dl?.children.find((c: paper.Item) => c.data?.id === arrowId);

		if (existingTextItem) {
			if (dl) {
				const bg = dl.children.find(
					(c: paper.Item) =>
						c.data?.type === 'arrow-text-bg' && c.data?.parentTextId === existingTextItem!.data.id
				);
				bg?.remove();
			}
			existingTextItem.remove();
			if (liveArrow) liveArrow.data.textItemId = null;
		}

		if (plainText && liveArrow) {
			const arrowMidpoint = ((liveArrow as paper.Group).children[0] as paper.Path).segments[1].point;
			const raster = renderRichTextToRaster(paperScope, html, fontFamily, 14, color, 'center');
			raster.position = arrowMidpoint;
			raster.data.type = 'arrow-text';
			raster.data.id = existingTextItem?.data.id || generateId('atxt');
			raster.data.html = html;
			raster.data.fontFamily = fontFamily;
			raster.data.fillColor = color;
			raster.data.justify = 'center';
			raster.data.parentArrowId = arrowId;
			liveArrow.data.textItemId = raster.data.id;

			const textId = raster.data.id;
			const arrowLine = (liveArrow as paper.Group).children[0] as paper.Path | undefined;
			const pillStroke = arrowLine?.strokeColor || ('#475569' as unknown as paper.Color);
			raster.onLoad = () => {
				raster.position = arrowMidpoint;
				const pillRect = raster.bounds.expand(24, 8);
				const bg = new paperScope.Path.Rectangle({
					rectangle: pillRect,
					radius: Math.min(pillRect.width, pillRect.height) / 2,
					fillColor: '#ffffff' as unknown as paper.Color,
					strokeColor: pillStroke,
					strokeWidth: 1.25
				});
				bg.data.type = 'arrow-text-bg';
				bg.data.parentTextId = textId;
				bg.insertBelow(raster);
				onSaveState();
			};
		}

		onSaveState();
		wrapper.remove();
	});
}

export function moveTextWithArrow(
	getDrawingLayer: () => paper.Layer | undefined,
	arrowGroup: paper.Item
): void {
	if (!arrowGroup.data?.textItemId) return;
	const dl = getDrawingLayer();
	if (!dl) return;

	const midpoint = ((arrowGroup as paper.Group).children[0] as paper.Path).segments[1].point;
	const textItem = dl.children.find((c: paper.Item) => c.data?.id === arrowGroup.data.textItemId);
	if (!textItem) return;

	textItem.position = midpoint;
	const bg = dl.children.find(
		(c: paper.Item) => c.data?.type === 'arrow-text-bg' && c.data?.parentTextId === textItem.data.id
	);
	if (bg) {
		bg.position = midpoint;
	}
}
