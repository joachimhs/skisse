// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type paper from 'paper';

const GUIDE_COLOR = '#ff00ff';
const GUIDE_DASH = [4, 4];
const PROXIMITY_PX = 300;

export interface SnapResult {
	snapDelta: { x: number; y: number };
	guides: { from: { x: number; y: number }; to: { x: number; y: number } }[];
}

function getRefValues(bounds: paper.Rectangle) {
	return {
		xs: [bounds.left, bounds.center.x, bounds.right],
		ys: [bounds.top, bounds.center.y, bounds.bottom]
	};
}

export function computeSnapAndGuides(
	selectionBounds: paper.Rectangle,
	otherItems: paper.Item[],
	threshold = 2
): SnapResult {
	const sel = getRefValues(selectionBounds);

	let bestSnapX: number | null = null;
	let bestDistX = Infinity;
	let bestGuideX: { selVal: number; targetBounds: paper.Rectangle } | null = null;

	let bestSnapY: number | null = null;
	let bestDistY = Infinity;
	let bestGuideY: { selVal: number; targetBounds: paper.Rectangle } | null = null;

	for (const item of otherItems) {
		const ib = item.bounds;
		if (
			ib.right < selectionBounds.left - PROXIMITY_PX ||
			ib.left > selectionBounds.right + PROXIMITY_PX ||
			ib.bottom < selectionBounds.top - PROXIMITY_PX ||
			ib.top > selectionBounds.bottom + PROXIMITY_PX
		) {
			continue;
		}

		const target = getRefValues(ib);

		for (const sx of sel.xs) {
			for (const tx of target.xs) {
				const dist = Math.abs(sx - tx);
				if (dist < threshold && dist < bestDistX) {
					bestDistX = dist;
					bestSnapX = tx - sx;
					bestGuideX = { selVal: tx, targetBounds: item.bounds };
				}
			}
		}

		for (const sy of sel.ys) {
			for (const ty of target.ys) {
				const dist = Math.abs(sy - ty);
				if (dist < threshold && dist < bestDistY) {
					bestDistY = dist;
					bestSnapY = ty - sy;
					bestGuideY = { selVal: ty, targetBounds: item.bounds };
				}
			}
		}
	}

	const snapDelta = { x: bestSnapX ?? 0, y: bestSnapY ?? 0 };
	const guides: { from: { x: number; y: number }; to: { x: number; y: number } }[] = [];

	if (bestGuideX) {
		const x = bestGuideX.selVal;
		const snappedTop = selectionBounds.top + snapDelta.y;
		const snappedBottom = selectionBounds.bottom + snapDelta.y;
		const minY = Math.min(snappedTop, bestGuideX.targetBounds.top);
		const maxY = Math.max(snappedBottom, bestGuideX.targetBounds.bottom);
		guides.push({ from: { x, y: minY }, to: { x, y: maxY } });
	}

	if (bestGuideY) {
		const y = bestGuideY.selVal;
		const snappedLeft = selectionBounds.left + snapDelta.x;
		const snappedRight = selectionBounds.right + snapDelta.x;
		const minX = Math.min(snappedLeft, bestGuideY.targetBounds.left);
		const maxX = Math.max(snappedRight, bestGuideY.targetBounds.right);
		guides.push({ from: { x: minX, y }, to: { x: maxX, y } });
	}

	return { snapDelta, guides };
}

export function drawGuides(
	paperScope: paper.PaperScope,
	handlesLayer: paper.Layer,
	guides: { from: { x: number; y: number }; to: { x: number; y: number } }[],
	zoom: number
): void {
	const prevActive = paperScope.project.activeLayer;
	handlesLayer.activate();

	for (const g of guides) {
		const from = new paperScope.Point(g.from.x, g.from.y);
		const to = new paperScope.Point(g.to.x, g.to.y);
		const line = new paperScope.Path.Line(from, to);
		line.strokeColor = new paperScope.Color(GUIDE_COLOR);
		line.strokeWidth = 1 / zoom;
		line.dashArray = GUIDE_DASH.map((d) => d / zoom);
		line.data = { isSmartGuide: true };
	}

	prevActive.activate();
}

export function clearGuides(handlesLayer: paper.Layer): void {
	const toRemove: paper.Item[] = [];
	for (let i = 0; i < handlesLayer.children.length; i++) {
		if (handlesLayer.children[i].data?.isSmartGuide) {
			toRemove.push(handlesLayer.children[i]);
		}
	}
	for (const item of toRemove) {
		item.remove();
	}
}
