import { defineConfig, devices } from '@playwright/test';

/**
 * Tests navigateur (smoke + traversée des écrans) sur le build de production.
 * PW_CHROMIUM permet de viser un Chromium déjà installé (machines sans `playwright install`).
 */
// Lu via globalThis : le projet ne charge pas les types Node pour le code du jeu.
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const executablePath = env.PW_CHROMIUM;
const PORT = Number(env.PW_PORT ?? 4180);

export default defineConfig({
  testDir: 'e2e/specs',
  outputDir: 'e2e/out/specs',
  fullyParallel: true,
  forbidOnly: !!env.CI,
  retries: env.CI ? 1 : 0,
  workers: env.CI ? 2 : undefined,
  timeout: 60_000,
  // Captures de référence du canvas : petite tolérance pour l'anticrénelage, qui peut varier
  // d'une version de Chromium à l'autre ; un vrai changement visuel dépasse largement ce seuil.
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.015, threshold: 0.2 } },
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{-projectName}{ext}',
  reporter: env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'e2e/out/report' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'off',
    screenshot: 'only-on-failure',
    launchOptions: executablePath ? { executablePath } : {},
  },
  projects: [
    { name: 'bureau', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, testIgnore: /mobile.*\.spec\.ts/ },
    { name: 'mobile', use: { ...devices['iPhone 13 landscape'], defaultBrowserType: 'chromium' }, testMatch: /mobile.*\.spec\.ts/ },
  ],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    // Jamais de réutilisation : sur une machine partagée, le port pourrait servir un autre projet.
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
