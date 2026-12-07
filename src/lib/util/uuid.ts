// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

/** Generate a compact UUID-like identifier safe for use in SVG data-skisse-id attributes. */
export function generateId(prefix = ''): string {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		const raw = crypto.randomUUID();
		return prefix ? `${prefix}-${raw}` : raw;
	}
	const fallback =
		'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
			const r = (Math.random() * 16) | 0;
			const v = c === 'x' ? r : (r & 0x3) | 0x8;
			return v.toString(16);
		});
	return prefix ? `${prefix}-${fallback}` : fallback;
}
