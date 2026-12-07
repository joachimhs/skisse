// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import type {
	ArrowCap,
	BackgroundMode,
	ConnectionSide,
	DashStyle,
	ShapeType,
	SkisseColorPreset,
	TextJustify
} from '../models.js';
import type { Point2D, Rect2D } from '../svg/svgTypes.js';

export type ArrowEndpointInput = { id: string; side: ConnectionSide } | Point2D;

export interface ShapeStyleInput {
	fill?: string;
	stroke?: string;
	strokeWidth?: number;
	noFill?: boolean;
	dashStyle?: DashStyle;
	cornerRadius?: number;
	opacity?: number;
}

export interface ArrowStyleInput {
	stroke?: string;
	strokeWidth?: number;
	dashStyle?: DashStyle;
	opacity?: number;
}

export type SkisseCommand =
	| {
			op: 'addShape';
			id?: string;
			type: ShapeType;
			x: number;
			y: number;
			width: number;
			height: number;
			label?: string;
			fontFamily?: string;
			textColor?: string;
			preset?: string;
			style?: ShapeStyleInput;
			groupId?: string;
	  }
	| {
			op: 'updateShape';
			id: string;
			preset?: string;
			style?: ShapeStyleInput;
	  }
	| {
			op: 'moveItems';
			ids: string[];
			dx?: number;
			dy?: number;
			x?: number;
			y?: number;
	  }
	| {
			op: 'resizeShape';
			id: string;
			width: number;
			height: number;
	  }
	| {
			op: 'setShapeText';
			id: string;
			html: string;
			fontFamily?: string;
			color?: string;
	  }
	| {
			op: 'deleteItems';
			ids: string[];
	  }
	| {
			op: 'addArrow';
			id?: string;
			from: ArrowEndpointInput;
			to: ArrowEndpointInput;
			bendOffset?: Point2D;
			startCap?: ArrowCap;
			endCap?: ArrowCap;
			label?: string;
			fontFamily?: string;
			textColor?: string;
			style?: ArrowStyleInput;
			groupId?: string;
	  }
	| {
			op: 'connectArrow';
			id: string;
			from?: ArrowEndpointInput;
			to?: ArrowEndpointInput;
	  }
	| {
			op: 'bendArrow';
			id: string;
			bendOffset: Point2D;
	  }
	| {
			op: 'setArrowCaps';
			id: string;
			startCap?: ArrowCap;
			endCap?: ArrowCap;
	  }
	| {
			op: 'setArrowLabel';
			id: string;
			html: string;
			fontFamily?: string;
			color?: string;
	  }
	| {
			op: 'updateArrowStyle';
			id: string;
			style: ArrowStyleInput;
	  }
	| {
			op: 'addFreeText';
			id?: string;
			x: number;
			y: number;
			html: string;
			fontFamily?: string;
			color?: string;
			justify?: TextJustify;
			opacity?: number;
			groupId?: string;
	  }
	| {
			op: 'updateFreeText';
			id: string;
			html?: string;
			x?: number;
			y?: number;
			fontFamily?: string;
			color?: string;
			justify?: TextJustify;
	  }
	| {
			op: 'setBackground';
			mode: BackgroundMode;
			customColor?: string;
	  }
	| {
			op: 'groupItems';
			ids: string[];
			groupId?: string;
	  }
	| {
			op: 'ungroupItems';
			groupId?: string;
			ids?: string[];
	  }
	| {
			op: 'setZOrder';
			ids: string[];
			action: 'front' | 'back' | 'forward' | 'backward';
	  }
	| {
			op: 'alignItems';
			ids: string[];
			edge: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';
	  }
	| {
			op: 'distributeItems';
			ids: string[];
			axis: 'horizontal' | 'vertical';
			gap?: number;
	  }
	| {
			op: 'autoLayout';
			direction?: 'LR' | 'TB';
			nodeGap?: number;
			rankGap?: number;
			ids?: string[];
	  };

export type DiagnosticCode =
	| 'OVERLAPPING_SHAPES'
	| 'OVERLAPPING_ARROWS'
	| 'TEXT_OVERFLOW'
	| 'DETACHED_ARROW';

export interface DiagnosticItem {
	severity: 'warning' | 'info';
	code: DiagnosticCode;
	itemIds: string[];
	message: string;
}

export interface SkisseShapeSummary {
	id: string;
	type: ShapeType;
	x: number;
	y: number;
	width: number;
	height: number;
	label?: string;
	style: {
		fill: string;
		stroke: string;
		strokeWidth: number;
		noFill: boolean;
		dashStyle: DashStyle;
		cornerRadius: number;
		opacity: number;
	};
	groupId?: string;
	validSides: ConnectionSide[];
}

export interface SkisseArrowSummary {
	id: string;
	from: { id: string; side: ConnectionSide } | Point2D;
	to: { id: string; side: ConnectionSide } | Point2D;
	bendOffset: Point2D;
	startCap: ArrowCap;
	endCap: ArrowCap;
	label?: string;
	style: {
		stroke: string;
		strokeWidth: number;
		dashStyle: DashStyle;
		opacity: number;
	};
	groupId?: string;
}

export interface SkisseFreeTextSummary {
	id: string;
	x: number;
	y: number;
	html: string;
	fontFamily: string;
	fillColor: string;
	justify: TextJustify;
	groupId?: string;
}

export type SkisseItemSummary = SkisseShapeSummary | SkisseArrowSummary | SkisseFreeTextSummary;

export interface SkisseSnapshot {
	version: 1;
	background: { mode: BackgroundMode; customColor: string };
	bounds: Rect2D | null;
	shapes: SkisseShapeSummary[];
	arrows: SkisseArrowSummary[];
	freeTexts: SkisseFreeTextSummary[];
	groups: Array<{ id: string; memberIds: string[] }>;
	diagnostics: DiagnosticItem[];
}

export type CommandErrorCode =
	| 'UNKNOWN_ID'
	| 'DUPLICATE_ID'
	| 'INVALID_SIDE'
	| 'INVALID_GEOMETRY'
	| 'INVALID_COMMAND';

export interface CommandError {
	commandIndex: number;
	code: CommandErrorCode;
	message: string;
	hint?: string;
}

export interface ApplyResult {
	ok: boolean;
	appliedCount: number;
	createdIds: Record<number, string>;
	errors: CommandError[];
	warnings: DiagnosticItem[];
	snapshot: SkisseSnapshot;
}

export interface SkisseCapabilities {
	shapes: ShapeType[];
	connectionSides: Record<ShapeType, ConnectionSide[]>;
	arrowCaps: ArrowCap[];
	dashStyles: DashStyle[];
	colorPresets: readonly SkisseColorPreset[];
	richTextTags: string[];
	commands: SkisseCommand['op'][];
}

export type SkisseApiEvent =
	| { type: 'documentChanged'; snapshot: SkisseSnapshot }
	| { type: 'selectionChanged'; ids: string[] };

export interface SkisseController {
	getSnapshot(): SkisseSnapshot;
	getItem(id: string): SkisseItemSummary | null;
	getSelection(): string[];
	getCapabilities(): SkisseCapabilities;

	apply(
		commands: SkisseCommand[],
		options?: { dryRun?: boolean; label?: string }
	): ApplyResult;

	loadSvg(svg: string): ApplyResult;
	exportSvg(): string;
	exportPng?(): Promise<Blob | null>;

	selectItems(ids: string[]): void;
	highlightItems(ids: string[], durationMs?: number): void;
	focusItems(ids: string[]): void;
	zoomToFit(): void;

	subscribe(listener: (event: SkisseApiEvent) => void): () => void;
}
