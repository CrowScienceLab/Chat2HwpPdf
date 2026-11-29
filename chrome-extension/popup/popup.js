// Copyright © 2026 Crow Science Lab. · 이제물리 (Now That Physics)
(() => {
  "use strict";

  const DEFAULTS = {
    orientation: "portrait",
    margin: "default",
    includeTitle: true,
    includeDate: true,
    includeUser: true,
    includeAssistant: true,
    includeImages: true,
    wrapCode: true,
    uiTheme: "editorial",
    preferredFormat: "hwpx"
  };

  const $ = (selector) => document.querySelector(selector);
  let activeTab;
  let settings = { ...DEFAULTS };
  let lastJob;
  let localBusy = false;
  let checkingNative = false;
  let requestedHwpJob;
  let connectedHelper;

  function showSetup() {
    return chrome.tabs.create({ url: chrome.runtime.getURL("setup/setup.html") });
  }

  function openSetupForFailure(requestId, error) {
    if (requestedHwpJob !== requestId || !/native messaging host not found|access to the specified native messaging host is forbidden/i.test(String(error))) return;
    requestedHwpJob = undefined;
    void showSetup().catch(() => {});
  }

  function readForm() {
    return {
      orientation: document.querySelector('[name="orientation"]:checked').value,
      margin: document.querySelector('[name="margin"]:checked').value,
      includeTitle: $("#include-title").checked,
      includeDate: $("#include-date").checked,
      includeUser: $("#include-user").checked,
      includeAssistant: $("#include-assistant").checked,
      includeImages: !$("#exclude-images").checked,
      wrapCode: $("#wrap-code").checked,
      mathSource: $("#math-source").value,
      uiTheme: $("#ui-theme").value,
      preferredFormat: $('[name="format"]:checked').value
    };
  }

  function fillForm(value) {
    const orientation = document.querySelector(`[name="orientation"][value="${value.orientation}"]`);
    const margin = document.querySelector(`[name="margin"][value="${value.margin}"]`);
    if (orientation) orientation.checked = true;
    if (margin) margin.checked = true;
    $("#include-title").checked = value.includeTitle;
    $("#include-date").checked = value.includeDate;
    $("#include-user").checked = value.includeUser;
    $("#include-assistant").checked = value.includeAssistant;
    $("#wrap-code").checked = value.wrapCode;
    $("#exclude-images").checked = value.includeImages === false;
    $("#math-source").value = ['auto','latex','mathml'].includes(value.mathSource) ? value.mathSource : 'auto';
    $("#ui-theme").value = ['editorial', 'bento', 'obsidian'].includes(value.uiTheme) ? value.uiTheme : 'editorial';
    $(`[name="format"][value="${value.preferredFormat === 'pdf' ? 'pdf' : 'hwpx'}"]`).checked = true;
    updateLayout();
  }

  function updateLayout() {
    const { dataset } = document.documentElement;
    dataset.uiTheme = $("#ui-theme").value;
    dataset.format = $('[name="format"]:checked').value;
    const names = { current: "현재 답변", conversation: "전체 대화", selection: "선택 영역", note: "현재 메모·자료" };
    for (const button of document.querySelectorAll('[data-mode],[data-hwp-mode]')) {
      const mode = button.dataset.mode || button.dataset.hwpMode;
      const format = button.dataset.mode ? 'PDF' : 'HWPX';
      button.textContent = dataset.uiTheme === 'editorial' ? `${names[mode]}${mode === 'current' ? ' ' + format + ' 저장' : ''}` : format;
      button.setAttribute('aria-label', `${names[mode]} ${format}`);
    }
  }

  async function persistSettings() {
    settings = readForm();
    updateLayout();
    await chrome.storage.local.set({ exportSettings: settings });
  }

  function shortError(error) {
    const message = String(error?.message || error || "처리하지 못했습니다.");
    if (/specified native messaging host not found/i.test(message)) return "도우미가 필요합니다. 설치 · 저장 폴더에서 확인하세요.";
    if (/access to the specified native messaging host is forbidden/i.test(message)) return "확장 ID가 다릅니다. 도우미를 복구 설치해 주세요.";
    if (/native host has exited/i.test(message)) return "도우미가 종료됐습니다. 다시 시도해 주세요.";
    return message.length > 85 ? message.slice(0, 82) + "…" : message;
  }

  function mediaSummary(media) {
    if (!media?.requested && !media?.excluded) return '';
    if (media.excluded) return ' 그림 제외.';
    return ' 그림 ' + media.included + '/' + media.requested + '개 포함' + (media.omitted ? ' · ' + media.omitted + '개 실패(문서의 사유 확인)' : '') + '.';
  }

  function setBusy(busy) {
    localBusy = busy;
    for (const button of document.querySelectorAll("[data-mode],[data-hwp-mode],#scope-hwpx,#scope-pdf")) {
      button.disabled = localBusy || lastJob?.state === "running";
    }
  }

  async function exportMode(mode) {
    let mediaExportId;
    const status = $("#status");
    delete status.dataset.hwpRequest;
    status.className = "status";
    status.textContent = "PDF 준비 중…";
    setBusy(true);
    try {
      if (!Number.isInteger(activeTab?.id)) throw new Error("내보낼 대화 탭을 찾지 못했습니다.");
      await persistSettings();
      const mediaSession = await chrome.runtime.sendMessage({ type:'BEGIN_MEDIA_EXPORT', tabId:activeTab.id });
      if (!mediaSession?.ok) throw new Error(mediaSession?.error || '내보내기 준비 실패');
      mediaExportId = mediaSession.exportId;
      if (settings.includeImages) status.textContent = "그림을 포함하는 중… 이 탭을 유지해 주세요.";
      const styleResponse = await fetch(chrome.runtime.getURL("styles/print.css"));
      if (!styleResponse.ok) throw new Error("확장 프로그램의 인쇄 스타일을 불러오지 못했습니다.");
      const printCss = await styleResponse.text();
      await chrome.scripting.executeScript({ target: { tabId: activeTab.id }, files: CrowContentFiles });
      const response = await chrome.tabs.sendMessage(activeTab.id, {
        type: "AI_CHAT_EXPORTER_EXPORT_V3",
        exportId: mediaExportId,
        mode,
        settings,
        printCss
      });
      if (!response?.ok) throw new Error(response?.error || "내보내기를 시작하지 못했습니다.");
      status.className = "status success";
      status.textContent = "PDF 인쇄 창 열기 완료." + (response.missingUser ? " 질문을 찾지 못했습니다." : "") + mediaSummary(response.media);
    } catch (error) {
      status.textContent = shortError(error);
    } finally {
      if (mediaExportId) await chrome.runtime.sendMessage({type:"END_MEDIA_EXPORT",exportId:mediaExportId}).catch(() => {});
      setBusy(false);
    }
  }

  function renderHwpJob(job) {
    lastJob = job;
    const block = $("#hwp-job");
    block.hidden = !job;
    setBusy(localBusy);
    if (!job) return;
    block.dataset.state = job.state;
    const status = $("#hwp-status");
    const message = $("#status");
    if (message.dataset.hwpRequest) {
      message.textContent = "";
      delete message.dataset.hwpRequest;
    }
    $("#cancel-job").hidden = job.state !== "running";
    renderHwpOutput();
    const progress = {
      preparing: "1/4 · 도우미와 대화 탭 확인 중…",
      extracting: "2/4 · 대화·수식·그림 준비 중…",
      converting: "3/4 · 한글 문서 변환·저장 중… 보안 확인 창이 열렸는지 확인해 주세요."
    };
    const warning = job.openWarning || job.omittedEquationCount || job.missingUser || job.warnings?.length || job.media?.omitted;
    status.className = "status " + (job.state === "success" ? (warning ? "warning" : "success") : job.state === "running" ? "running" : "");
    status.textContent = job.state === "running"
      ? "HWPX · " + (progress[job.phase] || "변환 중…")
      : job.state === "success"
        ? ["4/4 · HWPX 저장 완료.", job.omittedEquationCount ? `수식 ${job.omittedEquationCount}개 생략 (${job.omissionSummary}${job.omittedEquationCount > 3 ? ' 외' : ''})` : "", job.openWarning ? "한글 자동 열기에 실패했습니다. 파일 열기 또는 저장 폴더 열기를 사용하세요." : "", job.missingUser ? "질문을 찾지 못했습니다." : "", job.warnings?.length ? "일부 수식 표현 확인 필요." : "", mediaSummary(job.media)].filter(Boolean).join(' ')
        : "HWPX · " + shortError(job.error);
    if (job.state === "error") openSetupForFailure(job.requestId, job.error);
    if (job.state !== "running" && requestedHwpJob === job.requestId) requestedHwpJob = undefined;
  }

  function renderHwpOutput() {
    const output = lastJob?.state === "success" && lastJob.outputPath;
    // Jobs saved before the protocol field was added can use the current connection.
    const helper = lastJob?.hostProtocol === undefined ? connectedHelper : lastJob;
    const canOpen = output && CrowHelper.canOpenOutput(helper);
    $("#open-file").hidden = $("#open-folder").hidden = !canOpen;
    $("#hwp-output-path").textContent = output && !canOpen ? output : "";
  }

  async function exportHwp(mode) {
    const status = $("#status");
    const requestId = crypto.randomUUID();
    requestedHwpJob = requestId;
    status.dataset.hwpRequest = requestId;
    status.className = "status";
    status.textContent = "HWPX 준비 중…";
    setBusy(true);
    try {
      if (!Number.isInteger(activeTab?.id)) throw new Error("내보낼 대화 탭을 찾지 못했습니다.");
      const granted = await chrome.permissions.request({ permissions: ["nativeMessaging"] });
      if (!granted) throw new Error("HWPX 내보내기에는 로컬 도우미 연결 권한이 필요합니다.");
      const saved = persistSettings();
      const pending = chrome.runtime.sendMessage({
        type: "START_FULL_HWP_EXPORT", requestId, tabId: activeTab.id, mode, settings
      });
      const [result] = await Promise.all([pending, saved]);
      if (!result?.ok) throw new Error(result?.error || "내보내기를 시작하지 못했습니다.");
    } catch (error) {
      if (lastJob?.requestId !== requestId) {
        status.dataset.hwpRequest = requestId;
        status.textContent = "HWPX · " + shortError(error);
      }
      openSetupForFailure(requestId, error.message);
      if (requestedHwpJob === requestId) requestedHwpJob = undefined;
    } finally {
      setBusy(false);
    }
  }

  async function init() {
    $("#app-version").textContent = chrome.runtime.getManifest().version;
    $("#open-setup").addEventListener("click", showSetup);
    $("#cancel-job").addEventListener("click", async () => {
      const result = await chrome.runtime.sendMessage({ type: "CANCEL_HWP_EXPORT" }).catch(error => ({ error: error.message }));
      if (result?.error) $("#hwp-status").textContent = "HWPX · " + shortError(result.error);
    });
    for (const id of ['open-file', 'open-folder']) {
      $("#" + id).addEventListener("click", async () => {
        try { await CrowHelper.request(id, false, lastJob?.outputPath); }
        catch (_) { $("#hwp-status").textContent = lastJob?.outputPath || "설정에서 저장 폴더를 확인해 주세요."; }
      });
    }
    function showUpdate(update) {
      const notice = $("#extension-update");
      notice.textContent = update?.available ? `확장 v${update.available} · Chrome이 자동으로 업데이트합니다.`
        : update?.installed ? `확장이 v${update.installed}로 업데이트되었습니다.` : "";
      notice.hidden = !notice.textContent;
    }
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.hwpExportJob) renderHwpJob(changes.hwpExportJob.newValue);
      if (area === "local" && changes.extensionUpdate?.newValue) showUpdate(changes.extensionUpdate.newValue);
    });
    const current = await chrome.runtime.sendMessage({ type: "GET_HWP_EXPORT" });
    renderHwpJob(current?.hwpExportJob);
    $("#check-native").addEventListener("click", () => checkNativeConnection(true));
    if (await chrome.permissions.contains({permissions:["nativeMessaging"]})) void checkNativeConnection(false);
    const stored = await chrome.storage.local.get("exportSettings");
    settings = { ...DEFAULTS, ...(stored.exportSettings || {}) };
    fillForm(settings);
    const { extensionUpdate } = await chrome.storage.local.get("extensionUpdate");
    showUpdate(extensionUpdate);
    if (extensionUpdate?.installed) await chrome.storage.local.remove("extensionUpdate");

    [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const site = AIChatExporter.siteDetector.identify(activeTab?.url || "");
    if (!site) {
      $("#site-label").textContent = "지원되지 않는 페이지";
      $("#unsupported").hidden = false;
      $("#settings-panel").hidden = true;
      return;
    }

    $("#site-label").textContent = site.label;
    $("#actions").hidden = false;
    $("#notebook-actions").hidden = site.id !== "notebooklm";
    $("#note-scope").hidden = $("#notebook-actions").hidden;
    $("#scope-hwpx").addEventListener('click', () => exportHwp($('[name="scope"]:checked').value));
    $("#scope-pdf").addEventListener('click', () => exportMode($('[name="scope"]:checked').value));
    document.querySelectorAll("button[data-mode]").forEach((button) => {
      button.addEventListener("click", () => exportMode(button.dataset.mode));
    });
    document.querySelectorAll("button[data-hwp-mode]").forEach((button) => {
      button.addEventListener("click", () => exportHwp(button.dataset.hwpMode));
    });
    document.querySelectorAll("input, select").forEach((input) => input.addEventListener("change", persistSettings));
    try {
      await chrome.scripting.executeScript({ target: { tabId: activeTab.id }, files: CrowContentFiles });
      const probe = await chrome.tabs.sendMessage(activeTab.id, { type: "AI_CHAT_EXPORTER_PROBE_V2" });
      if (!probe?.ok) return;
      $("#site-label").textContent = probe.answers
        ? `${site.label}${probe.shared ? ' 공유 대화' : ''} · 답변 ${probe.answers}개 · 수식 ${probe.mathCount}개`
        : probe.note ? `${site.label} · 메모·자료 내보내기 가능`
          : `${site.label} · 본문이 보이면 ‘선택 영역’을 사용하세요.`;
      if (probe.note) $("#notebook-actions").hidden = $("#note-scope").hidden = false;
    } catch (_) { /* Chrome may restrict injection on some web pages. */ }
  }

  function renderConnection(result) {
    connectedHelper = result;
    renderHwpOutput();
    const connected = Boolean(result);
    $("#helper-state").className = 'helper-state ' + (connected ? 'connected' : 'disconnected');
    $("#check-native").dataset.connection = connected ? 'connected' : 'disconnected';
    $("#helper-label").textContent = !connected ? '미연결' : !CrowHelper.isCompatible(result) ? '업데이트 필요' :
      result.hostVersion !== chrome.runtime.getManifest().version ? '연결됨 · 업데이트 권장' : '연결됨';
    $("#helper-state").classList.toggle('incompatible', connected && !CrowHelper.isCompatible(result));
    $("#helper-version").textContent = connected ? '확장 ' + chrome.runtime.getManifest().version + ' · 도우미 ' + result.hostVersion : '';
  }

  async function checkNativeConnection(askPermission = true) {
    if (checkingNative) return;
    checkingNative = true;
    const status = $("#status");
    if (askPermission) {
      delete status.dataset.hwpRequest;
      status.className = "status";
      status.textContent = "연결 확인 중…";
      $("#check-native").disabled = true;
    }
    try {
      const granted = askPermission ? await chrome.permissions.request({ permissions: ["nativeMessaging"] }) : await chrome.permissions.contains({permissions:["nativeMessaging"]});
      if (!granted) throw new Error("로컬 도우미 연결 권한이 필요합니다.");
      const result = await CrowHelper.request('settings');
      renderConnection(result);
      if (askPermission) status.textContent = CrowHelper.isCompatible(result) ? "" : CrowHelper.versionMessage(result);
    } catch (error) {
      renderConnection(null);
      if (askPermission) status.textContent = "연결 실패 · " + shortError(error);
    } finally {
      checkingNative = false;
      $("#check-native").disabled = false;
    }
  }

  init().catch((error) => {
    $("#site-label").textContent = "초기화 실패";
    $("#status").textContent = shortError(error);
  });
})();
