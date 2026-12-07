// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

import { getContext, setContext } from 'svelte';
import type { SkisseFolder, SkisseMeta, SkissePayload, SkisseVisibility } from './models.js';
import type { StorageCapabilities } from './capabilities.js';
import type { SkisseLocale, SkisseTexts } from './texts.js';

/** PORT OUT — persistence. Host implements against its own backend (or omits for local/SVG mode). */
export interface SkisseStoragePort {
	load(id: string): Promise<{ meta: SkisseMeta; payload: SkissePayload } | null>;
	create(
		meta: Omit<SkisseMeta, 'createdDate' | 'updatedDate'>,
		payload: SkissePayload
	): Promise<SkisseMeta>;
	update(id: string, meta: SkisseMeta, payload: SkissePayload): Promise<SkisseMeta>;
	remove(id: string): Promise<void>;
	list(forceReload?: boolean): Promise<{ skisser: SkisseMeta[]; folders: SkisseFolder[] }>;

	/** Optional visibility toggle (e.g. PUBLIC/PRIVATE sharing). */
	setVisibility?(
		meta: SkisseMeta,
		visibility: SkisseVisibility,
		pngBlob: Blob | null
	): Promise<SkisseMeta>;

	/** Optional folder management. */
	createFolder?(name: string, parentId: string | null): Promise<void>;
	renameFolder?(folder: SkisseFolder, newName: string): Promise<void>;
	deleteFolder?(id: string): Promise<void>;
	moveSkisse?(skisse: SkisseMeta, folderId: string | null): Promise<void>;
	renameSkisse?(skisse: SkisseMeta, newName: string): Promise<void>;
}

/** PORT IN — current user session (reactive). */
export interface SkisseSession {
	readonly user: string | null;
	readonly authenticated: boolean;
	readonly isAdmin?: boolean;
}

/** Optional host-specific embed/link formatting (e.g. markdown skisse:// embeds). */
export interface SkisseEmbedHelper {
	formatMarkdown?: (meta: SkisseMeta) => string;
}

/** Host configuration shared across Skisse components via Svelte context. */
export interface SkisseConfig {
	storage?: SkisseStoragePort;
	session: SkisseSession;
	capabilities: StorageCapabilities;
	texts: SkisseTexts;
	locale: SkisseLocale;
	setLocale: (locale: SkisseLocale) => void;
	onSkisseIdChange?: (id: string) => void;
	embedHelper?: SkisseEmbedHelper;
}

const CONTEXT_KEY = Symbol('skisse-config');

export function setSkisseConfig(config: SkisseConfig): void {
	setContext(CONTEXT_KEY, config);
}

export function getSkisseConfig(): SkisseConfig {
	return getContext<SkisseConfig>(CONTEXT_KEY);
}
