const { defineConfig } = require('@playwright/test');
const { resolve } = require('node:path');
const standard = require('../../playwright.config.cjs');
const builtSite = process.env.RADHELPER_NECK_PAGES;
const baseURL = builtSite || 'http://127.0.0.1:4185';

module.exports = defineConfig({
  ...standard,
  testDir: '.',
  testMatch: 'neck.spec.cjs',
  outputDir: resolve(__dirname, '../../../test-results'),
  use: { ...standard.use, baseURL },
  webServer: builtSite ? undefined : {
    command: 'python3 tests/manual/ct-neck-preview/serve.py',
    cwd: resolve(__dirname, '../../..'),
    url: baseURL + '/tests/manual/ct-neck-preview/',
    reuseExistingServer: true,
    stderr: 'ignore',
  },
});
