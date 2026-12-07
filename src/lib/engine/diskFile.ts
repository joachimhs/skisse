// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

/** Minimal File System Access API typings (Chromium / Edge). */
export interface SkisseFileHandle {
	readonly name: string;
	getFile(): Promise<File>;
	createWritable(): Promise<{
		write(data: string | Blob): Promise<void>;
		close(): Promise<void>;
	}>;
}

interface PickerWindow extends Window {
	showOpenFilePicker?: (options?: {
		multiple?: boolean;
		types?: Array<{ description?: string; accept: Record<string, string[]> }>;
	}) => Promise<SkisseFileHandle[]>;
	showSaveFilePicker?: (options?: {
		suggestedName?: string;
		types?: Array<{ description?: string; accept: Record<string, string[]> }>;
	}) => Promise<SkisseFileHandle>;
}

const SVG_FILE_TYPES = [
	{
		description: 'Skisse SVG-diagram',
		accept: { 'image/svg+xml': ['.svg'] }
	}
];

const OPEN_FILE_TYPES = [
	{
		description: 'Skisse SVG / JSON',
		accept: {
			'image/svg+xml': ['.svg'],
			'application/json': ['.json']
		}
	}
];

export function supportsDiskFile(): boolean {
	if (typeof window === 'undefined') return false;
	const w = window as PickerWindow;
	return typeof w.showOpenFilePicker === 'function' && typeof w.showSaveFilePicker === 'function';
}

export async function openSvgFromDisk(): Promise<{
	handle: SkisseFileHandle;
	name: string;
	content: string;
	kind: 'svg' | 'json';
} | null> {
	if (!supportsDiskFile()) return null;
	const w = window as PickerWindow;
	try {
		const [handle] = await w.showOpenFilePicker!({
			multiple: false,
			types: OPEN_FILE_TYPES
		});
		if (!handle) return null;
		const file = await handle.getFile();
		const content = await file.text();
		const kind = file.name.toLowerCase().endsWith('.json') ? 'json' : 'svg';
		return { handle, name: file.name, content, kind };
	} catch (err: unknown) {
		if (err instanceof DOMException && err.name === 'AbortError') return null;
		throw err;
	}
}

export async function saveSvgAsToDisk(
	svg: string,
	suggestedName = 'skisse-diagram.svg'
): Promise<{ handle: SkisseFileHandle; name: string } | null> {
	if (!supportsDiskFile()) return null;
	const w = window as PickerWindow;
	try {
		const handle = await w.showSaveFilePicker!({
			suggestedName: suggestedName.endsWith('.svg') ? suggestedName : `${suggestedName}.svg`,
			types: SVG_FILE_TYPES
		});
		const writable = await handle.createWritable();
		await writable.write(svg);
		await writable.close();
		return { handle, name: handle.name };
	} catch (err: unknown) {
		if (err instanceof DOMException && err.name === 'AbortError') return null;
		throw err;
	}
}

export async function saveSvgToDisk(
	svg: string,
	existingHandle?: SkisseFileHandle | null,
	suggestedName = 'skisse-diagram.svg'
): Promise<{ handle: SkisseFileHandle; name: string } | null> {
	if (!supportsDiskFile()) return null;
	if (existingHandle) {
		const writable = await existingHandle.createWritable();
		await writable.write(svg);
		await writable.close();
		return { handle: existingHandle, name: existingHandle.name };
	}
	return saveSvgAsToDisk(svg, suggestedName);
}
