// Copyright © 2026 Crow Science Lab. · 이제물리 (Now That Physics)
"use strict";
if (typeof importScripts === 'function') importScripts('content-files.js', 'release-config.js', 'helper-client.js');
// Remove document handoffs left by the retired 0.4.0 editor.
if (typeof indexedDB !== "undefined") indexedDB.deleteDatabase("crow-document-handoff");
chrome.runtime.onInstalled.addListener(details => {
  if (details.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('setup/setup.html') });
  if (details.reason === 'update' && details.previousVersion !== chrome.runtime.getManifest().version) {
    return chrome.storage.local.set({ extensionUpdate: { installed: chrome.runtime.getManifest().version } });
  }
});
chrome.runtime.onUpdateAvailable?.addListener(({ version }) => {
  return chrome.storage.local.set({ extensionUpdate: { available: version } });
});

// The worker owns each job independently of the short-lived popup.
let activeJob = null;
let cancelActiveJob;
const recovered = chrome.storage.local.get("hwpExportJob").then(async ({ hwpExportJob }) => {
  if (hwpExportJob?.state === "running") {
    await chrome.storage.local.set({ hwpExportJob: { ...hwpExportJob, state: "error", phase: "error",
      error: "브라우저 또는 확장이 다시 시작되어 작업이 중단되었습니다. 저장 폴더를 확인한 뒤 다시 시도해 주세요." } });
  }
});

async function openNativeBridge(onReply, onFailure, signal) {
  if (!await chrome.permissions.contains({ permissions: ["nativeMessaging"] })) {
    throw new Error("HWPX 내보내기에는 로컬 도우미 연결 권한이 필요합니다.");
  }
  signal.throwIfAborted();
  const page = chrome.runtime.getURL("native-bridge.html");
  const token = crypto.randomUUID();
  let tabId, channel, listener, timer, abort;
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    try { channel?.disconnect(); } catch (_) { /* The tab may already be closed. */ }
    if (tabId !== undefined) void chrome.tabs.remove(tabId).catch(() => {});
  }
  try {
    const connected = new Promise((resolve, reject) => {
      listener = candidate => {
        if (channel || candidate.name !== "crow-native:" + token || candidate.sender?.id !== chrome.runtime.id ||
            candidate.sender?.url?.split("#")[0] !== page) return;
        channel = candidate;
        resolve(candidate);
      };
      chrome.runtime.onConnect.addListener(listener);
      timer = setTimeout(() => reject(new Error("도우미 연결 탭이 응답하지 않습니다. 다시 시도해 주세요.")), 10000);
      abort = () => { close(); reject(signal.reason); };
      signal.addEventListener("abort", abort, { once: true });
    });
    const created = chrome.tabs.create({ url: page + "#" + token, active: false }).then(tab => {
      tabId = tab.id;
      if (closed) void chrome.tabs.remove(tabId).catch(() => {});
      return tab;
    });
    const [tab, relay] = await Promise.all([created, connected]);
    signal.throwIfAborted();
    if (relay.sender.tab?.id !== tab.id) throw new Error("도우미 연결 탭을 확인하지 못했습니다.");
    relay.onMessage.addListener(message => {
      if (message.type === "reply") onReply(message.reply);
      if (message.type === "failure") onFailure(message.error);
    });
    relay.onDisconnect.addListener(() => {
      onFailure(chrome.runtime.lastError?.message || "한글 도우미 연결 탭이 닫혔습니다.");
    });
    return { postMessage: message => relay.postMessage(message), disconnect: close };
  } catch (error) {
    close();
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    chrome.runtime.onConnect.removeListener(listener);
  }
}

async function startExport(request) {
  await recovered;
  if (activeJob) throw new Error("이미 한글 문서를 만드는 중입니다.");
  const fullExport = !request.payload;
  const job = { requestId: request.requestId, state: "running", phase: fullExport ? "preparing" : "converting" };
  activeJob = job;
  let port;
  let timer;
  let exportId;
  let extracting = false;
  let settled = false;
  let bridgeController;
  async function finish(result) {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    bridgeController?.abort(new Error("도우미 연결 작업이 끝났습니다."));
    if (exportId) mediaExports.delete(exportId);
    try {
      if (extracting) {
        await chrome.tabs.sendMessage(request.tabId, { type: "AI_CHAT_EXPORTER_CANCEL", exportId }).catch(() => {});
      }
      await chrome.storage.local.set({ hwpExportJob: { ...job, ...result, phase: result.state } });
    } finally {
      activeJob = null;
      cancelActiveJob = null;
      try { port?.disconnect(); } catch (_) { /* Already disconnected. */ }
    }
  }
  function sendPayload(payload) {
    const serialized = JSON.stringify(payload);
    const chunkSize = 240000;
    const totalChunks = Math.ceil(serialized.length / chunkSize);
    port.postMessage({ type: "start", requestId: job.requestId, totalChunks });
    for (let index = 0; index < totalChunks; index++) {
      port.postMessage({ type: "chunk", requestId: job.requestId, index,
        data: serialized.slice(index * chunkSize, (index + 1) * chunkSize) });
    }
    port.postMessage({ type: "finish", requestId: job.requestId });
  }
  async function convert(payload) {
    const { diagnostics } = payload;
    const media = diagnostics?.media;
    Object.assign(job, {
      phase: "converting",
      missingUser: Boolean(diagnostics?.missingUser),
      equationCount: payload.equations?.length || 0,
      omittedEquationCount: diagnostics?.omittedEquations?.length || 0,
      omissionSummary: (diagnostics?.omittedEquations || []).slice(0, 3).map(item => `${item.number}번: ${item.reason}`).join(' · '),
      media: media ? { requested: media.requested, included: media.included, omitted: media.omitted, excluded: media.excluded } : null,
      warnings: diagnostics?.warnings || []
    });
    await chrome.storage.local.set({ hwpExportJob: job });
    if (settled) return;
    if (fullExport) {
      clearTimeout(timer);
      timer = setTimeout(() => finish({ state: "error", error: "한글 변환 응답 시간이 지났습니다. 한글 창과 저장 폴더를 확인한 뒤 다시 시도해 주세요." }), 90000);
    }
    sendPayload(payload);
  }
  async function extract(host) {
    if (!host.ok) throw new Error(host.error || "한글 도우미를 확인하지 못했습니다.");
    if (!CrowHelper.isCompatible(host)) throw new Error(CrowHelper.versionMessage(host));
    const target = await chrome.tabs.get(request.tabId);
    const [tab] = await chrome.tabs.query({ active: true, windowId: target.windowId });
    if (settled) return;
    if (tab?.id !== request.tabId) throw new Error("내보낼 대화 탭에서 다시 시도해 주세요.");
    clearTimeout(timer);
    timer = setTimeout(() => finish({ state: "error", error: "대화 준비 시간이 지났습니다. 범위를 줄여 다시 시도해 주세요." }), 300000);
    job.phase = "extracting";
    job.hostProtocol = host.hostProtocol ?? null;
    await chrome.storage.local.set({ hwpExportJob: job });
    if (settled) return;
    exportId = beginMediaExport(request.tabId);
    await chrome.scripting.executeScript({ target: { tabId: request.tabId }, files: CrowContentFiles });
    if (settled) return;
    extracting = true;
    let response;
    try {
      response = await chrome.tabs.sendMessage(request.tabId, {
        type: "AI_CHAT_EXPORTER_EXPORT_V3", target: "hwpx", exportId, mode: request.mode, settings: request.settings
      });
    } finally { extracting = false; }
    mediaExports.delete(exportId);
    if (settled) return;
    if (!response?.ok) throw new Error(response?.error || "내보낼 콘텐츠를 만들지 못했습니다.");
    await convert(response.package);
  }
  try {
    await chrome.storage.local.set({ hwpExportJob: job });
    cancelActiveJob = () => finish({ state: "error", error: "작업을 초기화했습니다. 한글 창과 저장 폴더를 확인한 뒤 다시 시도해 주세요." });
    function receive(message) {
      if (settled) return;
      if (fullExport && message?.requestId === job.requestId + '-settings' && job.phase === 'preparing') {
        void extract(message).catch(error => finish({ state: "error", error: error.message }));
        return;
      }
      if (message?.requestId !== job.requestId) return;
      void finish(message.ok
        ? { state: "success", outputPath: message.outputPath, hostProtocol: message.hostProtocol ?? job.hostProtocol ?? null, openWarning: message.openWarning || "" }
        : { state: "error", error: message.error || "한글 문서를 만들지 못했습니다." });
    }
    function connectionFailed(reason) {
      void finish({ state: "error", error: reason || "로컬 도우미 연결이 종료되었습니다." });
    }
    if (typeof chrome.runtime.connectNative === "function") {
      port = chrome.runtime.connectNative("com.ai_chat_exporter.hwp");
      port.onMessage.addListener(receive);
      port.onDisconnect.addListener(() => connectionFailed(chrome.runtime.lastError?.message));
    } else {
      bridgeController = new AbortController();
      port = await openNativeBridge(receive, connectionFailed, bridgeController.signal);
      if (settled) {
        port.disconnect();
        return { ok: true };
      }
    }
    if (fullExport) {
      timer = setTimeout(() => finish({ state: "error", error: "한글 도우미가 응답하지 않습니다." }), 10000);
      port.postMessage({ type: "settings", requestId: job.requestId + '-settings' });
      return { ok: true };
    }
    await convert(request.payload);
    return { ok: true };
  } catch (error) {
    if (settled) return { ok: true };
    await finish({ state: "error", error: error.message });
    throw error;
  }
}

const mediaExports = new Map();
function beginMediaExport(tabId) {
  const id = crypto.randomUUID();
  for (const [key, value] of mediaExports) if (Date.now() > value.expires) mediaExports.delete(key);
  mediaExports.set(id, { tabId, expires: Date.now() + 300000, captures: 0 });
  return id;
}
let lastCapture = 0;
let captureChain = Promise.resolve();
async function captureExportView(message, sender) {
  const session = mediaExports.get(message.exportId);
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.tab || !session || session.tabId !== sender.tab.id || Date.now() > session.expires) throw new Error('그림 내보내기를 다시 시작해 주세요.');
  const [active] = await chrome.tabs.query({active:true, windowId:sender.tab.windowId});
  if (active?.id !== sender.tab.id) throw new Error('내보내는 동안 원래 대화 탭을 유지해 주세요.');
  if (session.captures++ >= 120) throw new Error('그림이 많습니다. 대화를 나누어 내보내 주세요.');
  const delay = Math.max(0,600-(Date.now()-lastCapture));
  if (delay) await new Promise(resolve=>setTimeout(resolve,delay));
  // Recheck after the delay so switching tabs never captures another page.
  const [current] = await chrome.tabs.query({active:true, windowId:sender.tab.windowId});
  if(current?.id!==sender.tab.id)throw new Error('원래 대화 탭에서 다시 내보내 주세요.');
  if (mediaExports.get(message.exportId) !== session || Date.now() > session.expires) throw new Error('그림 내보내기가 끝났습니다.');
  lastCapture=Date.now();
  const dataUrl = await chrome.tabs.captureVisibleTab(sender.tab.windowId,{format:'png'});
  const [after] = await chrome.tabs.query({active:true,windowId:sender.tab.windowId});
  if(after?.id!==sender.tab.id || mediaExports.get(message.exportId) !== session)throw new Error('캡처 작업이 변경되었습니다. 원래 탭에서 다시 시도하세요.');
  return {ok:true,dataUrl};
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if(message?.type==='CAPTURE_EXPORT_VIEW'){
    const run=captureChain.then(()=>captureExportView(message,sender));
    captureChain=run.catch(()=>{});
    run.then(respond,error=>respond({ok:false,error:error.message}));return true;
  }
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL("popup/popup.html")) return;
  if(message?.type==='BEGIN_MEDIA_EXPORT'){
    respond({ok:true,exportId:beginMediaExport(message.tabId)});return;
  }
  if(message?.type==='END_MEDIA_EXPORT'){mediaExports.delete(message.exportId);respond({ok:true});return;}
  if (message?.type === "START_HWP_EXPORT") {
    startExport(message).then(respond, (error) => respond({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === "START_FULL_HWP_EXPORT") {
    if (!Number.isInteger(message.tabId) || !['current', 'conversation', 'selection', 'note'].includes(message.mode)) {
      respond({ ok: false, error: "내보낼 탭과 범위를 확인해 주세요." });
      return;
    }
    const { tabId, mode, settings } = message;
    const requestId = typeof message.requestId === "string" && /^[0-9a-f-]{36}$/i.test(message.requestId) ? message.requestId : crypto.randomUUID();
    startExport({ tabId, mode, settings: settings || {}, requestId })
      .then(respond, error => respond({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === "CANCEL_HWP_EXPORT") {
    Promise.resolve(cancelActiveJob?.()).then(() => respond({ ok: true }), error => respond({ ok: false, error: error.message }));
    return true;
  }
  if (message?.type === "GET_HWP_EXPORT") {
    recovered.then(() => chrome.storage.local.get("hwpExportJob")).then(respond);
    return true;
  }
});
