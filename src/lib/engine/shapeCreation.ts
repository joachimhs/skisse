// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type paper from 'paper';
import { dashStyleToArray } from '../models.js';

export function createPreview(
	ps: paper.PaperScope,
	tool: string,
	from: paper.Point,
	to: paper.Point
): paper.Item | null {
	const rect = new ps.Rectangle(from, to);
	let item: paper.Item | null = null;

	if (tool === 'rectangle') {
		item = new ps.Path.Rectangle(rect);
	} else if (tool === 'circle') {
		item = new ps.Path.Ellipse(rect);
	} else if (tool === 'triangle') {
		const center = rect.center;
		const radius = Math.min(rect.width, rect.height) / 2;
		item = new ps.Path.RegularPolygon({ center, sides: 3, radius });
	} else if (tool === 'diamond') {
		const c = rect.center;
		const hw = rect.width / 2;
		const hh = rect.height / 2;
		item = new ps.Path([
			new ps.Point(c.x, c.y - hh),
			new ps.Point(c.x + hw, c.y),
			new ps.Point(c.x, c.y + hh),
			new ps.Point(c.x - hw, c.y)
		]);
		(item as paper.Path).closed = true;
	}

	if (item) {
		(item as paper.Path).strokeColor = new ps.Color('#000000');
		(item as paper.Path).strokeWidth = 1;
		(item as paper.Path).dashArray = [4, 4];
	}

	return item;
}

export function createFinalShape(
	ps: paper.PaperScope,
	tool: string,
	from: paper.Point,
	to: paper.Point,
	defaults: {
		fill: string;
		stroke: string;
		strokeWidth: number;
		cornerRadius?: number;
		opacity: number;
		dashStyle?: string;
		noFill?: boolean;
	},
	id: string
): paper.Item | null {
	const rect = new ps.Rectangle(from, to);
	let shape: paper.Item | null = null;

	const applyStyle = (s: paper.Item) => {
		(s as paper.Path).fillColor = defaults.noFill ? (null as unknown as paper.Color) : new ps.Color(defaults.fill);
		const noStroke = !defaults.stroke || defaults.stroke === 'none' || defaults.strokeWidth <= 0;
		(s as paper.Path).strokeColor = noStroke ? (null as unknown as paper.Color) : new ps.Color(defaults.stroke);
		(s as paper.Path).strokeWidth = noStroke ? 0 : defaults.strokeWidth;
		(s as paper.Path).dashArray = dashStyleToArray(defaults.dashStyle);
	};

	if (tool === 'rectangle') {
		const cr = defaults.cornerRadius || 0;
		shape =
			cr > 0 ? new ps.Path.Rectangle({ rectangle: rect, radius: cr }) : new ps.Path.Rectangle(rect);
		applyStyle(shape);
		shape.data.cornerRadius = cr;
	} else if (tool === 'circle') {
		shape = new ps.Path.Ellipse(rect);
		applyStyle(shape);
	} else if (tool === 'triangle') {
		const center = rect.center;
		const radius = Math.min(rect.width, rect.height) / 2;
		shape = new ps.Path.RegularPolygon({ center, sides: 3, radius });
		applyStyle(shape);
	} else if (tool === 'diamond') {
		const c = rect.center;
		const hw = rect.width / 2;
		const hh = rect.height / 2;
		shape = new ps.Path([
			new ps.Point(c.x, c.y - hh),
			new ps.Point(c.x + hw, c.y),
			new ps.Point(c.x, c.y + hh),
			new ps.Point(c.x - hw, c.y)
		]);
		(shape as paper.Path).closed = true;
		applyStyle(shape);
	}

	if (shape) {
		shape.data.type = tool;
		shape.data.id = id;
		shape.data.dashStyle = defaults.dashStyle || 'solid';
		shape.data.noFill = !!defaults.noFill;
		shape.opacity = defaults.opacity / 100;
	}

	return shape;
}
