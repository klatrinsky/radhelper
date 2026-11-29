const path = require('node:path');
const { defineConfig } = require('@playwright/test');

const origin = 'http://127.0.0.1:4191';
const baseURL = origin + '/' + encodeURIComponent(path.basename(__dirname)) + '/';

module.exports = defineConfig({
  testDir: './tests',
  testMatch: '*.spec.cjs',
  outputDir: './test-results',
  workers: 2,
  use: { baseURL, browserName: 'chromium' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: 'python3 -m http.server 4191 --bind 127.0.0.1',
    cwd: path.dirname(__dirname),
    url: baseURL,
    stderr: 'ignore',
  },
});
