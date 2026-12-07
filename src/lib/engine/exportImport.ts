// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type paper from 'paper';
import { generateId } from '../util/uuid.js';

export function serializeDrawingToJson(
	drawingLayer: paper.Layer,
	exportBg: string,
	exportBgCustomColor: string
): string {
	return JSON.stringify({
		version: 1,
		background: exportBg,
		backgroundCustomColor: exportBgCustomColor,
		drawing: drawingLayer.exportJSON()
	});
}

export function downloadBlob(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.download = filename;
	link.href = url;
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
	URL.revokeObjectURL(url);
}

export function exportJson(
	drawingLayer: paper.Layer,
	exportBg: string,
	exportBgCustomColor: string,
	filename = 'skisse-diagram.json'
): void {
	const json = serializeDrawingToJson(drawingLayer, exportBg, exportBgCustomColor);
	downloadBlob(new Blob([json], { type: 'application/json' }), filename);
}

export function importJson(
	drawingLayer: paper.Layer,
	jsonString: string,
	undoStack: string[],
	maxHistory: number
): { exportBg: string; exportBgCustomColor: string } | null {
	undoStack.push(drawingLayer.exportJSON());
	if (undoStack.length > maxHistory) undoStack.shift();

	let drawingJson = jsonString;
	let result: { exportBg: string; exportBgCustomColor: string } | null = null;
	try {
		const parsed = JSON.parse(jsonString);
		if (parsed.version && parsed.drawing) {
			drawingJson = parsed.drawing;
			result = {
				exportBg: parsed.background || 'white',
				exportBgCustomColor: parsed.backgroundCustomColor || '#f0f4f8'
			};
		}
	} catch {
		// Legacy raw Paper.js JSON
	}

	drawingLayer.removeChildren();
	drawingLayer.importJSON(drawingJson);
	return result;
}

export function importImage(
	paperScope: paper.PaperScope,
	file: File,
	onSaveState: () => void
): void {
	const reader = new FileReader();
	reader.onload = () => {
		const raster = new paperScope.Raster(reader.result as string);
		raster.position = paperScope.view.center;
		raster.data.type = 'image';
		raster.data.id = generateId('img');
		raster.onLoad = () => {
			const maxDim = Math.min(paperScope.view.size.width, paperScope.view.size.height) * 0.5;
			if (raster.width > maxDim || raster.height > maxDim) {
				const scale = maxDim / Math.max(raster.width, raster.height);
				raster.scale(scale);
			}
			onSaveState();
		};
	};
	reader.readAsDataURL(file);
}

export async function generatePngBlob(
	paperScope: paper.PaperScope,
	canvasEl: HTMLCanvasElement,
	exportBg: string,
	exportBgCustomColor: string
): Promise<Blob | null> {
	const drawingLayer = paperScope.project.layers.find((l) => l.name === 'drawing');
	if (!drawingLayer || drawingLayer.children.length === 0) return null;

	const hl = paperScope.project.layers.find((l) => l.name === 'handles');
	if (hl) hl.visible = false;

	const padding = 20;
	const contentBounds = drawingLayer.bounds;
	const exportWidth = Math.max(1, Math.ceil(contentBounds.width + padding * 2));
	const exportHeight = Math.max(1, Math.ceil(contentBounds.height + padding * 2));

	const savedCenter = paperScope.view.center.clone();
	const savedSize = paperScope.view.viewSize.clone();
	const savedZoom = paperScope.view.zoom;

	const offscreen = document.createElement('canvas');
	offscreen.width = exportWidth;
	offscreen.height = exportHeight;
	const ctx = offscreen.getContext('2d')!;

	if (exportBg !== 'transparent') {
		const bgColor = exportBg === 'white' ? '#ffffff' : exportBgCustomColor;
		ctx.fillStyle = bgColor;
		ctx.fillRect(0, 0, exportWidth, exportHeight);
	}

	paperScope.view.zoom = 1;
	paperScope.view.viewSize = new paperScope.Size(exportWidth, exportHeight);
	paperScope.view.center = contentBounds.center;
	paperScope.view.update();
	ctx.drawImage(canvasEl, 0, 0);

	paperScope.view.zoom = savedZoom;
	paperScope.view.viewSize = savedSize;
	paperScope.view.center = savedCenter;
	if (hl) hl.visible = true;
	paperScope.view.update();

	return new Promise((resolve) => {
		offscreen.toBlob((blob) => resolve(blob), 'image/png');
	});
}
