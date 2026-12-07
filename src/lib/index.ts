// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

// @skaperiet/skisse — public API
export { default as Skisse } from './components/Skisse.svelte';
export { default as SkisseViewer } from './components/SkisseViewer.svelte';

export type {
	SkisseStoragePort,
	SkisseSession,
	SkisseEmbedHelper,
	SkisseConfig
} from './config.js';
export { setSkisseConfig, getSkisseConfig } from './config.js';

export type { StorageCapabilities, CapabilityState } from './capabilities.js';
export { detectBrowserStorage } from './capabilities.js';

export type { SkisseTexts, SkisseLocale } from './texts.js';
export { NB_TEXTS, EN_TEXTS } from './texts.js';

export type {
	SkisseVisibility,
	ShapeType,
	DashStyle,
	ArrowCap,
	BackgroundMode,
	TextJustify,
	ConnectionSide,
	SkisseMeta,
	SkisseFolder,
	SkissePayload,
	SkisseColorPreset
} from './models.js';
export {
	SKISSE_COLOR_PRESETS,
	SKISSE_FONTS,
	DEFAULT_FONT_FAMILY,
	dashStyleToArray,
	getValidSidesForShape
} from './models.js';

export {
	supportsDiskFile,
	openSvgFromDisk,
	saveSvgToDisk,
	saveSvgAsToDisk
} from './engine/diskFile.js';
export type { SkisseFileHandle } from './engine/diskFile.js';

export * from './svg/index.js';
export * from './api/index.js';
export * from './agent/index.js';
