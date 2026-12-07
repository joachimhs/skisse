// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type paper from 'paper';

export const ATTACHMENT_TYPES = ['shape-text', 'arrow-text', 'arrow-text-bg'];

export function isAttachment(item: paper.Item | null | undefined): boolean {
	const type = item?.data?.type;
	return typeof type === 'string' && ATTACHMENT_TYPES.includes(type);
}

export function getSelectionBounds(items: paper.Item[]): paper.Rectangle | null {
	if (items.length === 0) return null;
	let bounds = items[0].bounds.clone();
	for (let i = 1; i < items.length; i++) {
		bounds = bounds.unite(items[i].bounds);
	}
	return bounds;
}

export function getAttachments(dl: paper.Layer | undefined, item: paper.Item): paper.Item[] {
	if (!dl || !item.data?.textItemId) return [];
	const textItem = dl.children.find((c: paper.Item) => c.data?.id === item.data.textItemId);
	if (!textItem) return [];

	const bg = dl.children.find(
		(c: paper.Item) => c.data?.type === 'arrow-text-bg' && c.data?.parentTextId === textItem.data.id
	);
	return bg ? [textItem, bg] : [textItem];
}

export function expandWithAttachments(dl: paper.Layer | undefined, items: paper.Item[]): paper.Item[] {
	const result: paper.Item[] = [];
	const seen = new Set<paper.Item>();
	for (const item of items) {
		if (!seen.has(item)) {
			seen.add(item);
			result.push(item);
		}
		for (const attachment of getAttachments(dl, item)) {
			if (!seen.has(attachment)) {
				seen.add(attachment);
				result.push(attachment);
			}
		}
	}
	return result;
}

export function removeWithAttachments(dl: paper.Layer | undefined, item: paper.Item): void {
	for (const attachment of getAttachments(dl, item)) attachment.remove();
	item.remove();
}

export function collectItemsInRect(dl: paper.Layer, rect: paper.Rectangle): paper.Item[] {
	return dl.children.filter((c: paper.Item) => !isAttachment(c) && rect.contains(c.bounds));
}

export function getGroupMembers(dl: paper.Layer | undefined, groupId: string): paper.Item[] {
	if (!dl) return [];
	return dl.children.filter((c: paper.Item) => c.data?.groupId === groupId);
}

export function expandWithGroupMembers(dl: paper.Layer | undefined, items: paper.Item[]): paper.Item[] {
	if (!dl) return items;

	const result: paper.Item[] = [];
	const seen = new Set<paper.Item>();
	const addedGroups = new Set<string>();

	for (const item of items) {
		if (!seen.has(item)) {
			seen.add(item);
			result.push(item);
		}

		const groupId = item.data?.groupId;
		if (!groupId || addedGroups.has(groupId)) continue;
		addedGroups.add(groupId);

		for (const member of getGroupMembers(dl, groupId)) {
			if (!seen.has(member)) {
				seen.add(member);
				result.push(member);
			}
		}
	}
	return result;
}

export function getGroupState(items: paper.Item[]): {
	canGroup: boolean;
	canUngroup: boolean;
	isWholeGroup: boolean;
} {
	if (items.length < 2) {
		return { canGroup: false, canUngroup: false, isWholeGroup: false };
	}

	const firstGroupId = items[0].data?.groupId ?? null;
	const allSameGroup = !!firstGroupId && items.every((i) => i.data?.groupId === firstGroupId);

	return { canGroup: !allSameGroup, canUngroup: allSameGroup, isWholeGroup: allSameGroup };
}

export function setGroupId(items: paper.Item[], groupId: string | null): void {
	for (const item of items) {
		if (!item.data) item.data = {};
		if (groupId) {
			item.data.groupId = groupId;
		} else {
			delete item.data.groupId;
		}
	}
}

export function assignFreshIds(
	items: paper.Item[],
	sourceData: Record<string, unknown>[],
	generateIdFn: () => string
): void {
	const idMap = new Map<string, string>();
	const groupIdMap = new Map<string, string>();

	items.forEach((item, i) => {
		const data = JSON.parse(JSON.stringify(sourceData[i] ?? {}));
		const oldId = data.id;
		data.id = generateIdFn();
		if (oldId) idMap.set(oldId, data.id);
		item.data = data;
	});

	const remap = (id: string | null | undefined) => (id ? idMap.get(id) ?? null : null);

	for (const item of items) {
		const data = item.data;
		if (data.groupId) {
			let fresh = groupIdMap.get(data.groupId);
			if (!fresh) {
				fresh = generateIdFn();
				groupIdMap.set(data.groupId, fresh);
			}
			data.groupId = fresh;
		}
		if (data.textItemId) data.textItemId = remap(data.textItemId);
		if (data.parentShapeId) data.parentShapeId = remap(data.parentShapeId);
		if (data.parentArrowId) data.parentArrowId = remap(data.parentArrowId);
		if (data.parentTextId) data.parentTextId = remap(data.parentTextId);
		if (data.connections) {
			const conn = { ...data.connections };
			if (conn.fromId) {
				conn.fromId = remap(conn.fromId);
				if (!conn.fromId) conn.fromSide = null;
			}
			if (conn.toId) {
				conn.toId = remap(conn.toId);
				if (!conn.toId) conn.toSide = null;
			}
			data.connections = conn;
		}
	}
}

export function renderSelectionHandles(
	ps: paper.PaperScope,
	handlesLayer: paper.Layer,
	items: paper.Item[]
): paper.Item[] {
	handlesLayer.removeChildren();
	const handles: paper.Item[] = [];
	if (items.length === 0) return handles;

	const prevActive = ps.project.activeLayer;
	handlesLayer.activate();

	if (items.length === 1) {
		const item = items[0];

		if (item.data?.type === 'arrow') {
			const group = item as paper.Group;
			const line = group.children[0] as paper.Path;

			const startHandle = new ps.Path.Circle(line.firstSegment.point, 6);
			startHandle.fillColor = new ps.Color('#007bff');
			startHandle.strokeColor = new ps.Color('#0056b3');
			startHandle.strokeWidth = 1;
			startHandle.data.handleType = 'arrow-start';
			handles.push(startHandle);

			if (line.segments.length >= 3) {
				const bendHandle = new ps.Path.Circle(line.segments[1].point, 7);
				bendHandle.fillColor = new ps.Color('#ff8c00');
				bendHandle.strokeColor = new ps.Color('#cc7000');
				bendHandle.strokeWidth = 1;
				bendHandle.data.handleType = 'arrow-bend';
				handles.push(bendHandle);
			}

			const endHandle = new ps.Path.Circle(line.lastSegment.point, 6);
			endHandle.fillColor = new ps.Color('#007bff');
			endHandle.strokeColor = new ps.Color('#0056b3');
			endHandle.strokeWidth = 1;
			endHandle.data.handleType = 'arrow-end';
			handles.push(endHandle);
		} else {
			const b = item.bounds;
			const handlePositions: { type: string; point: paper.Point }[] = [
				{ type: 'top-left', point: b.topLeft },
				{ type: 'top', point: b.topCenter },
				{ type: 'top-right', point: b.topRight },
				{ type: 'left', point: b.leftCenter },
				{ type: 'right', point: b.rightCenter },
				{ type: 'bottom-left', point: b.bottomLeft },
				{ type: 'bottom', point: b.bottomCenter },
				{ type: 'bottom-right', point: b.bottomRight }
			];

			for (const hp of handlePositions) {
				const size = 6;
				const rect = new ps.Rectangle(
					new ps.Point(hp.point.x - size / 2, hp.point.y - size / 2),
					new ps.Size(size, size)
				);
				const handle = new ps.Path.Rectangle(rect);
				handle.fillColor = new ps.Color('#007bff');
				handle.strokeColor = new ps.Color('#0056b3');
				handle.strokeWidth = 1;
				handle.data.handleType = hp.type;
				handles.push(handle);
			}
		}

		prevActive.activate();
		return handles;
	}

	const z = ps.view.zoom || 1;
	const { isWholeGroup } = getGroupState(items);

	for (const item of items) {
		const outline = new ps.Path.Rectangle(item.bounds);
		outline.strokeColor = new ps.Color('#007bff');
		outline.strokeWidth = 1 / z;
		outline.fillColor = null as unknown as paper.Color;
		outline.dashArray = [4 / z, 4 / z];
		outline.data.handleType = 'outline';
	}

	const combined = getSelectionBounds(items)!;
	const combinedOutline = new ps.Path.Rectangle(combined.expand(6 / z));
	combinedOutline.strokeColor = new ps.Color('#007bff');
	combinedOutline.strokeWidth = 1.5 / z;
	combinedOutline.fillColor = null as unknown as paper.Color;
	if (!isWholeGroup) combinedOutline.dashArray = [6 / z, 3 / z];
	combinedOutline.data.handleType = 'combined-outline';

	prevActive.activate();
	return handles;
}
