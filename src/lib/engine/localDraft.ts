// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

const DRAFT_KEY = 'skisse:standalone:draft:v1';

export interface LocalDraft {
	svg: string;
	updatedAt: string;
}

export function saveLocalDraft(svg: string): void {
	if (typeof localStorage === 'undefined') return;
	try {
		const payload: LocalDraft = { svg, updatedAt: new Date().toISOString() };
		localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
	} catch {
		// Ignore quota errors
	}
}

export function loadLocalDraft(): LocalDraft | null {
	if (typeof localStorage === 'undefined') return null;
	try {
		const raw = localStorage.getItem(DRAFT_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as LocalDraft;
		return parsed && typeof parsed.svg === 'string' ? parsed : null;
	} catch {
		return null;
	}
}

export function clearLocalDraft(): void {
	if (typeof localStorage === 'undefined') return;
	try {
		localStorage.removeItem(DRAFT_KEY);
	} catch {
		// Ignore
	}
}
