const { defineConfig } = require('@playwright/test')
module.exports = defineConfig({
  testDir: __dirname,
  testMatch: '*.spec.cjs',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : 3,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173/textarea/',
    browserName: 'chromium',
    headless: true,
    trace: 'retain-on-failure',
  },
  globalSetup: require.resolve('./global-setup.cjs'),
})
