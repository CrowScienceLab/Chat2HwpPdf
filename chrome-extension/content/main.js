(() => {
  "use strict";
  const AICE = globalThis.AIChatExporter ||= {};
  if (AICE.mainVersion === 4) return;
  const previousMainVersion = AICE.mainVersion;
  AICE.mainVersion = 4;
  AICE.debug = false;

  function getAdapter() {
    const site = AICE.siteDetector.detect();
    const adapter = site && AICE.adapters?.[site];
    if (!adapter?.detect()) throw new Error("현재 페이지에서는 사용할 수 없습니다.");
    return adapter;
  }

  function appendMessage(container, cloned, role) {
    const article = document.createElement("article");
    article.className = `aice-message aice-message-${role}`;
    const label = document.createElement("div");
    label.className = "aice-role-label";
    label.textContent = role === "user" ? "질문" : "답변";
    article.append(label, cloned);
    container.append(article);
  }

  async function buildContent(mode, adapter, settings) {
    let mathCount = 0;
    if (mode === "selection") {
      const selection = getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) throw new Error("내보낼 영역을 먼저 선택하세요.");
      const range = selection.getRangeAt(0);
      await AICE.imageHandler.prepareSelection(range, settings);
      return AICE.domCloner.cloneSelection(adapter, settings);
    }

    if (mode === "note") {
      const source = adapter.getCurrentNote();
      if (!source) throw new Error("현재 열린 메모를 찾지 못했습니다. 메모를 연 뒤 다시 시도해 주세요.");
      await AICE.imageHandler.prepare(source, settings);
      return AICE.domCloner.cloneNode(source, adapter, settings);
    }

    if (mode === "current") {
      const source = adapter.getLatestAssistantMessage();
      if (!source) throw new Error("현재 답변을 찾지 못했습니다. 로그인 안내만 보이면 로그인한 뒤 다시 시도해 주세요. 본문이 보이면 선택 영역을 사용할 수 있습니다.");
      await AICE.imageHandler.prepare(source, settings);
      return AICE.domCloner.cloneNode(source, adapter, settings);
    }

    if (mode === "conversation") {
      const messages = adapter.getMessages().filter(({ role }) => role === "user" ? settings.includeUser : settings.includeAssistant);
      if (!messages.length) throw new Error("대화 구조를 인식하지 못했습니다. 본문을 드래그한 뒤 선택 영역을 사용하세요.");
      const container = document.createElement("section");
      container.className = "aice-conversation";
      for (const { node, role } of messages) {
        await AICE.imageHandler.prepare(node, settings);
        const result = AICE.domCloner.cloneNode(node, adapter, settings);
        mathCount += result.mathCount;
        appendMessage(container, result.clone, role);
      }
      return { clone: container, mathCount, missingUser: settings.includeUser && !messages.some(message => message.role === 'user') };
    }
    throw new Error("지원하지 않는 내보내기 모드입니다.");
  }

  let activeExport;
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "AI_CHAT_EXPORTER_CANCEL") {
      if (!activeExport || activeExport.id !== message.exportId) { sendResponse({ ok: true }); return; }
      activeExport.controller.abort(new Error("내보내기 작업을 취소했습니다."));
      activeExport.done.then(() => sendResponse({ ok: true }));
      return true;
    }
    if (message?.type === "AI_CHAT_EXPORTER_PROBE_V2" || (!previousMainVersion && message?.type === "AI_CHAT_EXPORTER_PROBE")) {
      try {
        const adapter = getAdapter();
        const answers = adapter.getMessages().filter(message => message.role === 'assistant');
        const mathCount = answers.reduce((count, { node }) => count + AICE.mathPreserver.findMath(node).length, 0);
        sendResponse({ ok: true, answers: answers.length, mathCount, note: Boolean(adapter.getCurrentNote()), shared: /^\/share\//.test(location.pathname) });
      } catch (_) {
        sendResponse({ ok: false });
      }
      return;
    }
    const legacyExport = !previousMainVersion && ["AI_CHAT_EXPORTER_EXPORT_V2", "AI_CHAT_EXPORTER_EXPORT"].includes(message?.type);
    if (message?.type !== "AI_CHAT_EXPORTER_EXPORT_V3" && !legacyExport) return;
    if (activeExport) { sendResponse({ok:false,error:"이미 내보내는 중입니다."}); return; }
    const controller = new AbortController();
    const { signal } = controller;
    const job = { id: message.exportId, controller };
    activeExport = job;
    job.done = (async () => {
      try {
        const adapter = getAdapter();
        AICE.imageHandler.begin({ exportId: message.exportId, signal });
        const result = await buildContent(message.mode, adapter, message.settings || {});
        signal.throwIfAborted();
        if (AICE.debug) {
          console.info("[AI Chat Exporter] adapter:", adapter.id);
          console.info("[AI Chat Exporter] messages:", adapter.getMessages().length);
        }
        if (message.target === "hwpx") {
          const documentPackage = await AICE.hwpPackage.create({
            content: result.clone,
            title: adapter.getTitle(),
            siteLabel: adapter.label,
            settings: message.settings,
            signal,
            mathCount: result.mathCount
          });
          signal.throwIfAborted();
          documentPackage.diagnostics.media = AICE.imageHandler.getDiagnostics();
          documentPackage.diagnostics.missingUser = result.missingUser;
          sendResponse({ ok: true, package: documentPackage });
          return;
        }
        await AICE.printEngine.print({
          content: result.clone,
          title: adapter.getTitle(),
          siteLabel: adapter.label,
          settings: message.settings,
          mathCount: result.mathCount,
          printCss: message.printCss
        });
        sendResponse({ ok: true, media: AICE.imageHandler.getDiagnostics(), missingUser: result.missingUser });
      } catch (error) {
        if (AICE.debug) console.error("[AI Chat Exporter]", error);
        sendResponse({ ok: false, error: error?.message || String(error) });
      } finally { activeExport = undefined; }
    })();
    return true;
  });
})();
