// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type paper from 'paper';
import { dashStyleToArray } from '../models.js';

const SNAP_THRESHOLD = 20;

export function getConnectionPoints(item: paper.Item): { point: paper.Point; side: string }[] {
	const path = item as paper.Path;
	const itemType = item.data?.type;

	if ((itemType === 'triangle' || itemType === 'diamond') && path.segments) {
		const segs = path.segments;
		const points: { point: paper.Point; side: string }[] = [];
		for (let i = 0; i < segs.length; i++) {
			points.push({ point: segs[i].point, side: `vertex-${i}` });
			const next = segs[(i + 1) % segs.length];
			const mid = segs[i].point.add(next.point).divide(2);
			points.push({ point: mid, side: `edge-${i}` });
		}
		return points;
	}

	const b = item.bounds;
	return [
		{ point: b.topCenter, side: 'top' },
		{ point: b.rightCenter, side: 'right' },
		{ point: b.bottomCenter, side: 'bottom' },
		{ point: b.leftCenter, side: 'left' }
	];
}

export function findNearestConnectionPoint(
	paperScope: paper.PaperScope,
	point: paper.Point,
	excludeItem?: paper.Item
): { item: paper.Item; point: paper.Point; side: string } | null {
	let nearest: { item: paper.Item; point: paper.Point; side: string } | null = null;
	let minDist = SNAP_THRESHOLD;

	const dl = paperScope.project.layers.find((l) => l.name === 'drawing');
	if (!dl) return null;

	for (const child of dl.children) {
		if (child === excludeItem) continue;
		const t = child.data?.type;
		if (t === 'arrow' || t === 'line' || t === 'shape-text' || t === 'arrow-text' || t === 'arrow-text-bg') {
			continue;
		}

		const points = getConnectionPoints(child);
		for (const cp of points) {
			const dist = point.getDistance(cp.point);
			if (dist < minDist) {
				minDist = dist;
				nearest = { item: child, point: cp.point, side: cp.side };
			}
		}
	}

	return nearest;
}

export function createCapPath(
	ps: paper.PaperScope,
	point: paper.Point,
	tangent: paper.Point,
	capType: string,
	color: paper.Color,
	strokeW: number
): paper.Item | null {
	const dir = tangent.length > 0 ? tangent.normalize(10) : new ps.Point(10, 0);
	if (capType === 'arrow') {
		const left = dir.rotate(150, new ps.Point(0, 0));
		const right = dir.rotate(-150, new ps.Point(0, 0));
		const cap = new ps.Path([point.add(left), point, point.add(right)]);
		cap.closed = true;
		cap.fillColor = color;
		cap.strokeColor = color;
		cap.strokeWidth = strokeW;
		return cap;
	} else if (capType === 'circle') {
		const cap = new ps.Path.Circle(point, 5);
		cap.fillColor = color;
		cap.strokeColor = color;
		cap.strokeWidth = strokeW;
		return cap;
	} else if (capType === 'cross') {
		const size = 6;
		const perp = dir.rotate(90, new ps.Point(0, 0)).normalize(size);
		const along = dir.normalize(size);
		const cap = new ps.Group([
			new ps.Path.Line(point.subtract(perp), point.add(perp)),
			new ps.Path.Line(point.subtract(along), point.add(along))
		]);
		(cap.children[0] as paper.Path).strokeColor = color;
		(cap.children[0] as paper.Path).strokeWidth = strokeW;
		(cap.children[1] as paper.Path).strokeColor = color;
		(cap.children[1] as paper.Path).strokeWidth = strokeW;
		return cap;
	}
	return null;
}

export function createArrow(
	ps: paper.PaperScope,
	from: paper.Point,
	to: paper.Point,
	defaults: {
		stroke: string;
		strokeWidth: number;
		startCap: string;
		endCap: string;
		opacity: number;
		dashStyle?: string;
	},
	id: string,
	bendOffset?: paper.Point
): paper.Group {
	const sc = defaults.startCap;
	const ec = defaults.endCap;
	const strokeColor = new ps.Color(defaults.stroke);
	const sw = defaults.strokeWidth;

	const mid = from.add(to).divide(2);
	const bend = bendOffset ? mid.add(bendOffset) : mid;

	const line = new ps.Path([from, bend, to]);
	line.smooth({ type: 'continuous' });
	line.fillColor = null as unknown as paper.Color;
	line.strokeColor = strokeColor;
	line.strokeWidth = sw;
	line.dashArray = dashStyleToArray(defaults.dashStyle);

	const startTangent = line.getTangentAt(0).multiply(-1);
	const startCapItem = createCapPath(ps, from, startTangent, sc, strokeColor, sw);

	const endTangent = line.getTangentAt(line.length);
	const endCapItem = createCapPath(ps, to, endTangent, ec, strokeColor, sw);

	const children: paper.Item[] = [line];
	if (startCapItem) children.push(startCapItem);
	if (endCapItem) children.push(endCapItem);

	const group = new ps.Group(children);
	group.data.type = 'arrow';
	group.data.id = id;
	group.data.startCap = sc;
	group.data.endCap = ec;
	group.data.dashStyle = defaults.dashStyle || 'solid';
	group.data.bendOffset = bendOffset ? { x: bendOffset.x, y: bendOffset.y } : { x: 0, y: 0 };
	group.data.connections = {
		fromId: null,
		toId: null,
		fromSide: null,
		toSide: null
	};
	group.opacity = defaults.opacity / 100;

	return group;
}

export function rebuildArrowCaps(ps: paper.PaperScope, group: paper.Group): void {
	const line = group.children[0] as paper.Path;
	const from = line.firstSegment.point;
	const to = line.lastSegment.point;
	const color = line.strokeColor || new ps.Color('#000000');
	const strokeW = line.strokeWidth || 2;

	while (group.children.length > 1) {
		group.children[group.children.length - 1].remove();
	}

	const startCap = group.data.startCap || 'none';
	const endCap = group.data.endCap || 'arrow';

	const startTangent = line.getTangentAt(0).multiply(-1);
	const startCapItem = createCapPath(ps, from, startTangent, startCap, color as paper.Color, strokeW);
	if (startCapItem) group.addChild(startCapItem);

	const endTangent = line.getTangentAt(line.length);
	const endCapItem = createCapPath(ps, to, endTangent, endCap, color as paper.Color, strokeW);
	if (endCapItem) group.addChild(endCapItem);
}

export function updateArrowGeometry(
	ps: paper.PaperScope,
	group: paper.Group,
	newFrom: paper.Point,
	newTo: paper.Point
): void {
	const line = group.children[0] as paper.Path;
	const bo = group.data.bendOffset || { x: 0, y: 0 };
	const mid = newFrom.add(newTo).divide(2).add(new ps.Point(bo.x, bo.y));

	line.segments[0].point = newFrom;
	line.segments[1].point = mid;
	line.segments[2].point = newTo;
	line.smooth({ type: 'continuous' });
	line.fillColor = null as unknown as paper.Color;

	rebuildArrowCaps(ps, group);
}

export function refreshArrowConnections(paperScope: paper.PaperScope, movedIds?: Set<string>): void {
	const dl = paperScope.project.layers.find((l) => l.name === 'drawing');
	if (!dl) return;

	const byId = new Map<string, paper.Item>();
	for (const child of dl.children) {
		if (child.data?.id) byId.set(child.data.id, child);
	}

	for (const child of dl.children) {
		if (child.data?.type !== 'arrow') continue;
		const conn = child.data.connections;
		if (!conn) continue;

		if (
			movedIds &&
			!movedIds.has(child.data.id) &&
			!(conn.fromId && movedIds.has(conn.fromId)) &&
			!(conn.toId && movedIds.has(conn.toId))
		) {
			continue;
		}

		const group = child as paper.Group;
		const line = group.children[0] as paper.Path;
		let newFrom = line.firstSegment.point;
		let newTo = line.lastSegment.point;
		let needsUpdate = false;

		if (conn.fromId) {
			const shape = byId.get(conn.fromId);
			if (shape) {
				const cp = getConnectionPoints(shape).find((p) => p.side === conn.fromSide);
				if (cp) {
					newFrom = cp.point;
					needsUpdate = true;
				}
			}
		}
		if (conn.toId) {
			const shape = byId.get(conn.toId);
			if (shape) {
				const cp = getConnectionPoints(shape).find((p) => p.side === conn.toSide);
				if (cp) {
					newTo = cp.point;
					needsUpdate = true;
				}
			}
		}

		if (needsUpdate) {
			updateArrowGeometry(paperScope, group, newFrom, newTo);
		}
	}
}

export function createSnapManager(paperScope: paper.PaperScope, handlesLayer: paper.Layer) {
	let indicators: paper.Item[] = [];

	return {
		clear() {
			for (const indicator of indicators) {
				indicator.remove();
			}
			indicators = [];
		},

		show(pt: paper.Point, snapped = false) {
			const prevActive = paperScope.project.activeLayer;
			handlesLayer.activate();
			const circle = new paperScope.Path.Circle(pt, snapped ? 5 : 4);
			circle.fillColor = new paperScope.Color(snapped ? '#007bff' : 'rgba(0,123,255,0.3)');
			circle.strokeColor = new paperScope.Color(snapped ? '#0056b3' : 'rgba(0,123,255,0.6)');
			circle.strokeWidth = snapped ? 1.5 : 1;
			indicators.push(circle);
			prevActive.activate();
		},

		showNear(point: paper.Point, excludeItem?: paper.Item) {
			const dl = paperScope.project.layers.find((l) => l.name === 'drawing');
			if (!dl) return;

			const HOVER_THRESHOLD = 60;

			for (const child of dl.children) {
				if (child === excludeItem) continue;
				const t = child.data?.type;
				if (t === 'arrow' || t === 'line' || t === 'shape-text' || t === 'arrow-text' || t === 'arrow-text-bg') {
					continue;
				}

				const dist = point.getDistance(child.bounds.center);
				const maxDim = Math.max(child.bounds.width, child.bounds.height);
				if (dist < maxDim / 2 + HOVER_THRESHOLD) {
					const points = getConnectionPoints(child);
					for (const cp of points) {
						this.show(cp.point, false);
					}
				}
			}
		}
	};
}
