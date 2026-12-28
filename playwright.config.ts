import { defineConfig } from '@playwright/test';

export default defineConfig({
	webServer: { command: 'pnpm run build && pnpm run preview', port: 4173, timeout: 120_000 },
	testMatch: '**/*.e2e.{ts,js}',
	use: {
		// This Windows workspace ships with Edge but not Playwright's bundled browsers.
		channel: process.platform === 'win32' ? 'msedge' : undefined
	}
});
