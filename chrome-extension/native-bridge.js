(() => {
  "use strict";
  const token = location.hash.slice(1);
  if (!/^[0-9a-f-]{36}$/i.test(token)) return;
  const channel = chrome.runtime.connect({ name: "crow-native:" + token });
  let native;
  let heartbeat;
  channel.onMessage.addListener(message => {
    try {
      if (!native) {
        if (typeof chrome.runtime.connectNative !== "function") {
          throw new Error("Chrome이 도우미 연결 권한을 적용하지 못했습니다. 확장을 새로고침한 뒤 다시 시도해 주세요.");
        }
        native = chrome.runtime.connectNative("com.ai_chat_exporter.hwp");
        native.onMessage.addListener(reply => channel.postMessage({ type: "reply", reply }));
        native.onDisconnect.addListener(() => {
          channel.postMessage({ type: "failure", error: chrome.runtime.lastError?.message || "로컬 도우미 연결이 종료되었습니다." });
        });
        // Bridged ports are not native ports in the worker. Messages keep
        // Chromium from suspending it while Hancom waits for user approval.
        heartbeat = setInterval(() => channel.postMessage({ type: "heartbeat" }), 15000);
      }
      native.postMessage(message);
    } catch (error) {
      channel.postMessage({ type: "failure", error: error.message });
    }
  });
  channel.onDisconnect.addListener(() => {
    clearInterval(heartbeat);
    try { native?.disconnect(); } catch (_) { /* Already disconnected. */ }
    close();
  });
})();
