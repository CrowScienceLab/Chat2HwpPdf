import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const configuration = process.env.AICE_LIVE_FIXTURES;
if (!configuration) {
  if (!process.argv.includes('--if-configured')) throw new Error('AICE_LIVE_FIXTURES에 실서비스 검증용 JSON 경로를 지정하세요.');
  console.log('SKIP: live LLM fixtures not configured. Local LLM regression fixtures run separately.');
} else {
  const fixtures = JSON.parse(fs.readFileSync(configuration, 'utf8'));
  assert.ok(Array.isArray(fixtures) && fixtures.length > 0, 'At least one live fixture is required.');
  const extension = new URL('../chrome-extension/', import.meta.url);
  const read = file => fs.readFileSync(new URL(file, extension), 'utf8');
  const scriptList = vm.runInNewContext(read('content-files.js'));
  const scripts = scriptList.filter(file => !file.endsWith('/main.js')).map(read);
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const failures = [];
  try {
    for (const fixture of fixtures) {
      let context;
      try {
        assert.equal(new URL(fixture.url).protocol, 'https:');
        assert.ok(typeof fixture.site === 'string' && fixture.site.length > 0);
        assert.ok(Number.isInteger(fixture.answers) && fixture.answers > 0);
        context = await browser.newContext({ storageState: fixture.storageState });
        const page = await context.newPage();
        await page.goto(fixture.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.evaluate(scripts.join('\n'));
        await page.waitForFunction(expected => {
          const app = globalThis.AIChatExporter;
          const site = app.siteDetector.identify();
          if (site?.label !== expected.site) return false;
          const adapter = app.adapters[site.id];
          return adapter.getMessages().filter(message => message.role === 'assistant').length === expected.answers &&
            Boolean(adapter.getLatestAssistantMessage());
        }, { site: fixture.site, answers: fixture.answers }, { timeout: 12000 });
        console.log(`PASS: ${fixture.site} · ${fixture.answers} answers`);
      } catch (_) {
        failures.push(fixture?.site || 'unknown');
        console.error(`FAIL: ${fixture?.site || 'unknown'} · page unavailable or expected answers not found`);
      } finally {
        await context?.close();
      }
    }
  } finally {
    await browser.close();
  }
  assert.deepEqual(failures, [], 'Live compatibility checks failed.');
}
