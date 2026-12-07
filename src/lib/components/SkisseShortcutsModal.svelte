<!-- Copyright (C) 2026 Skaperiet — SPDX-License-Identifier: AGPL-3.0-only -->
<script lang="ts">
	import Icon from './icons/Icon.svelte';

	let { onClose = () => {} }: { onClose: () => void } = $props();

	const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.userAgent);
	const mod = isMac ? '⌘' : 'Ctrl';

	const sections = [
		{
			title: 'Verktøy',
			shortcuts: [
				{ keys: 'Esc', desc: 'Peker / avbryt verktøy' },
				{ keys: 'V', desc: 'Merk flere (dra en ramme)' },
				{ keys: 'F', desc: 'Rektangel' },
				{ keys: 'S', desc: 'Sirkel' },
				{ keys: 'K', desc: 'Trekant' },
				{ keys: 'D', desc: 'Diamant' },
				{ keys: 'L', desc: 'Linje / pil' },
				{ keys: 'T', desc: 'Tekst' },
				{ keys: 'Dobbeltklikk', desc: 'Lås verktøyet (på verktøyknappen)' }
			]
		},
		{
			title: 'Merking',
			shortcuts: [
				{ keys: 'Klikk', desc: 'Merk figur' },
				{ keys: 'Shift+klikk', desc: 'Legg til eller fjern fra utvalget' },
				{ keys: `${mod}+A`, desc: 'Merk alt' },
				{ keys: 'Dobbeltklikk', desc: 'Rediger tekst i figur, på pil eller fritekst' }
			]
		},
		{
			title: 'Gruppering',
			shortcuts: [
				{ keys: `${mod}+G`, desc: 'Grupper merkede figurer' },
				{ keys: `${mod}+Shift+G`, desc: 'Avgrupper' }
			]
		},
		{
			title: 'Redigering',
			shortcuts: [
				{ keys: `${mod}+Z`, desc: 'Angre' },
				{ keys: `${mod}+Y / ${mod}+Shift+Z`, desc: 'Gjør om' },
				{ keys: `${mod}+C / X / V`, desc: 'Kopier / klipp ut / lim inn' },
				{ keys: `${mod}+D`, desc: 'Dupliser' },
				{ keys: 'Delete', desc: 'Slett merkede' },
				{ keys: `${mod}+S`, desc: 'Lagre skissen' }
			]
		},
		{
			title: 'Flytting og visning',
			shortcuts: [
				{ keys: 'Piltaster', desc: 'Flytt merkede figurer' },
				{ keys: 'Dra i bakgrunnen', desc: 'Panorer tegneflaten' },
				{ keys: '?', desc: 'Vis eller skjul denne listen' }
			]
		}
	];
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class="modal-backdrop"
	role="dialog"
	aria-modal="true"
	tabindex="-1"
	onclick={onClose}
	onkeydown={(e) => {
		if (e.key === 'Escape') onClose();
	}}
>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div class="modal-content" role="document" onclick={(e) => e.stopPropagation()} onkeydown={() => {}}>
		<div class="modal-header">
			<h3><Icon name="keyboard" size={16} /> Hurtigtaster</h3>
			<button class="close-btn" onclick={onClose} aria-label="Lukk">
				<Icon name="close" size={16} />
			</button>
		</div>
		<div class="modal-body">
			{#each sections as section}
				<div class="shortcut-section">
					<h4>{section.title}</h4>
					{#each section.shortcuts as shortcut}
						<div class="shortcut-row">
							<kbd class="shortcut-keys">{shortcut.keys}</kbd>
							<span class="shortcut-desc">{shortcut.desc}</span>
						</div>
					{/each}
				</div>
			{/each}
		</div>
	</div>
</div>

<style>
	.modal-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1500;
	}
	.modal-content {
		background: var(--skisse-card-bg, var(--card-bg, #ffffff));
		border-radius: 12px;
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
		width: 480px;
		max-width: 92vw;
		max-height: 80vh;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		font-family: var(--skisse-font, 'Poppins', sans-serif);
	}
	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
	}
	.modal-header h3 {
		margin: 0;
		font-size: 1rem;
		display: flex;
		align-items: center;
		gap: 0.45rem;
		color: var(--skisse-text, var(--text-primary, #1e293b));
	}
	.close-btn {
		border: none;
		background: transparent;
		color: var(--skisse-text-muted, var(--text-secondary, #64748b));
		cursor: pointer;
		padding: 4px;
		border-radius: 4px;
		display: flex;
	}
	.close-btn:hover {
		background: var(--skisse-primary-light, #eff6ff);
	}
	.modal-body {
		padding: 1rem 1.25rem;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	.shortcut-section h4 {
		margin: 0 0 0.4rem 0;
		font-size: 0.78rem;
		color: var(--skisse-text-muted, var(--text-secondary, #64748b));
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.shortcut-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.25rem 0;
	}
	.shortcut-keys {
		font-family: inherit;
		font-size: 0.72rem;
		background: var(--skisse-main-bg, var(--main-bg, #f1f5f9));
		border: 1px solid var(--skisse-border, var(--border-color, #e2e8f0));
		border-radius: 4px;
		padding: 2px 8px;
		color: var(--skisse-text, var(--text-primary, #1e293b));
		min-width: 60px;
		text-align: center;
		white-space: nowrap;
	}
	.shortcut-desc {
		font-size: 0.78rem;
		color: var(--skisse-text, var(--text-primary, #1e293b));
		text-align: right;
		flex: 1;
		margin-left: 1rem;
	}
</style>
