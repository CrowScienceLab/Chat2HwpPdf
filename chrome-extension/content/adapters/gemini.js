(() => {
  "use strict";
  const AICE = globalThis.AIChatExporter ||= {};
  if (AICE.adapters?.gemini?.version === 2) return;
  AICE.adapters ||= {};
  const { queryAll, first, uniqueTopLevel, isVisible } = AICE.domUtils;

  const SELECTORS = {
    assistant: ['model-response', '[data-test-id="model-response"]', '.model-response-text', 'share-turn-viewer .response-container', 'message-content:not(model-thoughts message-content)', '[data-message-author-role="assistant"]'],
    user: ['user-query', '[data-test-id="user-query"]', '.query-text', '[data-message-author-role="user"]'],
    title: ['[data-test-id="conversation-title"]', 'h1', 'title'],
    controls: ['button', '[role="button"]', 'mat-icon', '.response-footer', '.buttons-container', 'model-thoughts', '[data-test-id*="thought"]', '.thoughts-container']
  };

  class GeminiAdapter extends AICE.SiteAdapter {
    constructor() { super("gemini", "Gemini", SELECTORS); this.version = 2; }
    detect() { return location.hostname === "gemini.google.com"; }
    getRoleNodes(role) { return uniqueTopLevel(queryAll(document, SELECTORS[role]).filter(node => this.isMessageAvailable(node) && !node.closest("model-thoughts"))); }
    getMessages() {
      return [
        ...this.getRoleNodes("user").map((node) => ({ node, role: "user" })),
        ...this.getRoleNodes("assistant").map((node) => ({ node, role: "assistant" }))
      ].sort((a, b) => a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    }
    getLatestAssistantMessage() {
      const nodes = this.getRoleNodes("assistant");
      return [...nodes].reverse().find(isVisible) || nodes.at(-1) || null;
    }
    getTitle() { return super.getTitle(SELECTORS.title); }
    getCurrentNote() {
      return queryAll(document, ["immersive-editor", "deep-research-immersive-panel", "code-immersive-panel"]).find(node => isVisible(node) && node.textContent.trim()) || null;
    }
    cleanNode(node) { queryAll(node, SELECTORS.controls).forEach((control) => control.remove()); }
  }
  AICE.adapters.gemini = new GeminiAdapter();
})();
