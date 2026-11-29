import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const data = {};
let listener, port, connections = 0;
const event = () => ({ addListener(fn) { this.fn = fn; } });
const chrome = {
  tabs: { async create(value) { data.tab = value; } },
  storage: { local: {
    async get() { return structuredClone(data); },
    async set(value) { Object.assign(data, structuredClone(value)); }
  } },
  runtime: {
    onInstalled: { addListener() {} },
    id: 'test', getURL: p => 'chrome-extension://test/' + p,
    onMessage: { addListener(fn) { listener = fn; } },
    connectNative() {
      connections++;
      port = { onMessage: event(), onDisconnect: event(), messages: [], closed: false,
        postMessage(m) { this.messages.push(m); },
        disconnect() { this.closed = true; this.onDisconnect.fn(); } };
      return port;
    }
  }
};
const context = { chrome, crypto, setTimeout, clearTimeout, AbortController,
  CrowHelper: { isCompatible: host => host.hostVersion === '0.7.1' || host.hostProtocol === 2 },
  CrowContentFiles: ['content/main.js']
};
vm.runInNewContext(fs.readFileSync(new URL('../chrome-extension/background.js', import.meta.url), 'utf8'), { ...context });
const send = message => new Promise(resolve => listener(message,
  { id: 'test', url: chrome.runtime.getURL('popup/popup.html') }, resolve));
const tick = () => new Promise(resolve => setImmediate(resolve));
const payload = { html: 'x'.repeat(500000), equations: [{ script: 'a over b' }], diagnostics: { omittedEquations: [{number: 31, reason: 'unsupported test command'}] } };
assert.equal((await send({ type: 'START_HWP_EXPORT', requestId: 'one', payload })).ok, true);
assert.equal(port.messages.filter(m => m.type === 'chunk').length, 3);
assert.equal(JSON.parse(port.messages.filter(m => m.type === 'chunk').map(m => m.data).join('')).html, payload.html);
// No popup callback is kept alive while the native host waits for access approval.
assert.equal(port.closed, false);
assert.equal(data.hwpExportJob.state, 'running');
assert.equal(JSON.stringify(data).includes(payload.html), false);
assert.equal((await send({ type: 'START_HWP_EXPORT', requestId: 'two', payload })).ok, false);
assert.equal(connections, 1);
port.onMessage.fn({ requestId: 'wrong', ok: true });
await tick(); assert.equal(data.hwpExportJob.state, 'running');
port.onMessage.fn({ requestId: 'one', ok: true, outputPath: 'saved.hwpx', openWarning: 'open failed' });
await tick();
assert.equal(port.closed, true);
assert.equal((await send({ type: 'GET_HWP_EXPORT' })).hwpExportJob.outputPath, 'saved.hwpx');
assert.equal(data.hwpExportJob.openWarning, 'open failed');
assert.equal(data.hwpExportJob.omittedEquationCount, 1);
assert.match(data.hwpExportJob.omissionSummary, /31번: unsupported/);
await send({ type: 'START_HWP_EXPORT', requestId: 'three', payload });
chrome.runtime.lastError = { message: 'host exited' };
port.onDisconnect.fn(); await tick();
assert.equal(data.hwpExportJob.state, 'error');
assert.equal(data.hwpExportJob.error, 'host exited');
data.hwpExportJob.state = 'running';
vm.runInNewContext(fs.readFileSync(new URL('../chrome-extension/background.js', import.meta.url), 'utf8'), { ...context });
assert.equal((await send({ type: 'GET_HWP_EXPORT' })).hwpExportJob.state, 'error');

chrome.tabs.get = async id => ({ id, windowId: 42 });
chrome.tabs.query = async query => {
  assert.deepEqual({ ...query }, { active: true, windowId: 42 });
  return [{ id: 12 }];
};
chrome.scripting = { executeScript: async ({ target }) => assert.equal(target.tabId, 12) };
let finishExtraction;
let cancelledExtractionId;
chrome.tabs.sendMessage = async (tabId, message) => {
  assert.equal(tabId, 12);
  assert.ok(message.exportId);
  if (message.type === "AI_CHAT_EXPORTER_CANCEL") {
    cancelledExtractionId = message.exportId;
    finishExtraction({ ok: false, error: "cancelled" });
    return { ok: true };
  }
  assert.equal(message.target, 'hwpx');
  return new Promise(resolve => { finishExtraction = resolve; });
};
await send({ type: 'START_FULL_HWP_EXPORT', tabId: 12, mode: 'conversation', settings: {} });
assert.equal(data.hwpExportJob.phase, 'preparing');
port.onMessage.fn({ requestId: port.messages[0].requestId, ok: true, hostVersion: '0.7.1' });
await tick();
assert.equal(data.hwpExportJob.phase, 'extracting');
finishExtraction({ ok: true, package: payload });
await tick();
assert.equal(data.hwpExportJob.phase, 'converting');
assert.equal(port.messages.filter(message => message.type === 'chunk').length, 3);
port.onMessage.fn({ requestId: data.hwpExportJob.requestId, ok: true, outputPath: 'complete.hwpx' });
await tick();
assert.equal(data.hwpExportJob.phase, 'success');
assert.equal(data.hwpExportJob.hostProtocol, null);

await send({ type: 'START_FULL_HWP_EXPORT', tabId: 12, mode: 'current', settings: {} });
const cancelledPort = port;
port.onMessage.fn({ requestId: port.messages[0].requestId, ok: true, hostVersion: '0.7.1' });
await tick();
assert.equal((await send({ type: 'CANCEL_HWP_EXPORT' })).ok, true);
assert.equal(cancelledPort.closed, true);
assert.ok(cancelledExtractionId, 'worker cancels extraction in the content script');
await tick();
assert.equal(data.hwpExportJob.phase, 'error');
assert.equal(cancelledPort.messages.length, 1, 'cancelled extraction must never submit a payload');
assert.equal((await send({ type: 'START_FULL_HWP_EXPORT', tabId: 12, mode: 'current', settings: {} })).ok, true);
port.onMessage.fn({ requestId: port.messages[0].requestId, ok: true, hostProtocol: 2 });
await tick();
finishExtraction({ ok: true, package: payload });
await tick();
port.onMessage.fn({ requestId: data.hwpExportJob.requestId, ok: true, outputPath: 'retry.hwpx', hostProtocol: 2 });
await tick();
assert.equal(data.hwpExportJob.state, 'success');
assert.equal(data.hwpExportJob.hostProtocol, 2);

// Chrome can grant the permission while an existing worker is still missing
// connectNative. A fresh, short-lived extension page can use the granted API.
delete chrome.runtime.connectNative;
chrome.permissions = { contains: async () => true };
const relayListeners = new Set();
chrome.runtime.onConnect = {
  addListener: fn => relayListeners.add(fn),
  removeListener: fn => relayListeners.delete(fn)
};
let relayClosed = false;
let relayNative;
chrome.tabs.remove = async id => { assert.equal(id, 18); relayClosed = true; };
chrome.tabs.create = async ({ url, active }) => {
  assert.equal(active, false);
  const location = new URL(url);
  const workerChannel = { sender: { id: 'test', url, tab: { id: 18 } }, onMessage: event(), onDisconnect: event() };
  const pageChannel = { onMessage: event(), onDisconnect: event() };
  workerChannel.postMessage = message => pageChannel.onMessage.fn(message);
  pageChannel.postMessage = message => workerChannel.onMessage.fn(message);
  workerChannel.disconnect = () => pageChannel.onDisconnect.fn();
  queueMicrotask(() => vm.runInNewContext(
    fs.readFileSync(new URL('../chrome-extension/native-bridge.js', import.meta.url), 'utf8'),
    { location, setInterval, clearInterval, close() {}, chrome: { runtime: {
      connect({ name }) {
        workerChannel.name = name;
        for (const listener of relayListeners) listener(workerChannel);
        return pageChannel;
      },
      connectNative(name) {
        assert.equal(name, 'com.ai_chat_exporter.hwp');
        relayNative = { messages: [], onMessage: event(), onDisconnect: event(), disconnect() {},
          postMessage(message) { this.messages.push(message); } };
        return relayNative;
      }
    } } }
  ));
  return { id: 18 };
};
assert.equal((await send({ type: 'START_FULL_HWP_EXPORT', tabId: 12, mode: 'current', settings: {} })).ok, true);
relayNative.onMessage.fn({ requestId: relayNative.messages[0].requestId, ok: true, hostProtocol: 2 });
await tick();
finishExtraction({ ok: true, package: payload });
await tick();
assert.equal(relayNative.messages.filter(message => message.type === 'chunk').length, 3);
relayNative.onMessage.fn({ requestId: data.hwpExportJob.requestId, ok: true, outputPath: 'relay.hwpx' });
await tick();
assert.equal(data.hwpExportJob.state, 'success');
assert.equal(relayClosed, true);
assert.equal(relayListeners.size, 0);

chrome.permissions.contains = async () => false;
relayClosed = false;
const denied = await send({ type: 'START_HWP_EXPORT', requestId: 'permission-denied', payload });
assert.equal(denied.ok, false);
assert.match(denied.error, /연결 권한/);
assert.equal(relayClosed, false);
console.log('PASS: worker export, cancellation, recovery and missing-connectNative fallback with optional permission.');
