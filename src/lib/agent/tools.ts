// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Standard JSON Schema tool definitions for LLM tool-calling (OpenAI, Anthropic, Gemini, MCP).
 * Bind these directly to a SkisseController (headless or live).
 */
export const SKISSE_TOOL_DEFINITIONS = [
	{
		name: 'skisse_inspect',
		description:
			'Read the current Skisse diagram as a compact semantic snapshot (shapes, connected arrows, bendOffsets, labels, groups, user selection, and layout diagnostics). Always call this before modifying an existing diagram.',
		inputSchema: {
			type: 'object',
			properties: {},
			additionalProperties: false
		}
	},
	{
		name: 'skisse_apply_commands',
		description:
			'Atomically apply a batch of Skisse commands (addShape, updateShape, moveItems, resizeShape, setShapeText, deleteItems, addArrow, connectArrow, bendArrow, setArrowCaps, setArrowLabel, updateArrowStyle, addFreeText, updateFreeText, setBackground, groupItems, ungroupItems, setZOrder, alignItems, distributeItems, autoLayout). Rolls back completely if any command fails and returns actionable hints.',
		inputSchema: {
			type: 'object',
			required: ['commands'],
			properties: {
				dryRun: {
					type: 'boolean',
					description: 'If true, validate commands without mutating the diagram.'
				},
				label: {
					type: 'string',
					description: 'Short description of this edit batch.'
				},
				commands: {
					type: 'array',
					items: {
						type: 'object',
						required: ['op'],
						properties: {
							op: {
								type: 'string',
								enum: [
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
							}
						},
						additionalProperties: true
					}
				}
			},
			additionalProperties: false
		}
	},
	{
		name: 'skisse_validate_svg',
		description:
			'Validate a Skisse SVG string for broken arrow references, invalid connection sides, duplicate IDs, overlapping parallel arrows, or text overflow.',
		inputSchema: {
			type: 'object',
			required: ['svg'],
			properties: {
				svg: { type: 'string', description: 'The SVG markup to validate.' }
			},
			additionalProperties: false
		}
	},
	{
		name: 'skisse_export_svg',
		description:
			'Export the current Skisse diagram as a standalone, round-trip SVG with data-skisse-* metadata, vector labels, arrowheads, and readable white arrow-label backdrops.',
		inputSchema: {
			type: 'object',
			properties: {},
			additionalProperties: false
		}
	}
] as const;
