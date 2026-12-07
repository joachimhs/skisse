// Copyright (C) 2026 Skaperiet
// SPDX-License-Identifier: AGPL-3.0-only

export interface CapabilityState {
	available: boolean;
	reason?: string;
}

export interface StorageCapabilities {
	cloud: CapabilityState & { canWrite: boolean };
	diskFile: CapabilityState;
	download: CapabilityState;
}

export function detectBrowserStorage(): Pick<StorageCapabilities, 'diskFile' | 'download'> {
	const hasWindow = typeof window !== 'undefined';
	const hasFileSystemAccess =
		hasWindow && typeof (window as unknown as Record<string, unknown>).showOpenFilePicker === 'function';
	return {
		diskFile: {
			available: hasFileSystemAccess,
			reason: hasFileSystemAccess ? undefined : 'File System Access API not supported in this browser'
		},
		download: {
			available: hasWindow && typeof Blob !== 'undefined' && typeof URL !== 'undefined'
		}
	};
}
