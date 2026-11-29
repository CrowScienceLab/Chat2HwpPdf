(() => {
  "use strict";
  const AICE = globalThis.AIChatExporter ||= {};
  AICE.adapters ||= {};
  const { queryAll, uniqueTopLevel, isVisible } = AICE.domUtils;
  const SELECTORS = {
    assistant: ['[data-testid="assistant-message"]', '[data-message-author-role="assistant"]', '.font-claude-message', '.font-claude-response'],
    user: ['[data-testid="user-message"]', '[data-message-author-role="user"]', '.font-user-message'],
    controls: ['button', '[role="button"]', '[role="toolbar"]', '[role="status"]', 'h2[data-find-omitted]', 'time', '[data-testid*="thinking"]', '[data-testid*="thought"]']
  };
  class ClaudeAdapter extends AICE.SiteAdapter {
    constructor() { super("claude", "Claude", SELECTORS); }
    detect() { return AICE.siteDetector.detect() === "claude"; }
    getMessages() {
      const root = document.querySelector('main [role="feed"], main [data-testid="transcript-list"], main') || document;
      const messages = ["user", "assistant"].flatMap(role => uniqueTopLevel(queryAll(root, SELECTORS[role]).filter(node => this.isMessageAvailable(node))).map(node => ({ node, role })));
      // Current Claude exposes semantic message articles; never infer roles from alternating order.
      root.querySelectorAll('article, [role="article"]').forEach(article => {
        if (!this.isMessageAvailable(article) || messages.some(message => article.contains(message.node))) return;
        const heading = article.querySelector('h2[data-find-omitted], h2.sr-only')?.textContent?.trim() || "";
        const role = /^(?:Claude 응답|Claude(?:'s)? response)\s*:/i.test(heading) ? "assistant"
          : /^(?:보낸 메시지|You said|Your message)\s*:/i.test(heading) ? "user" : null;
        if (role) messages.push({ node: article, role });
      });
      return messages.sort((a, b) => a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    }
    getLatestAssistantMessage() {
      const nodes = this.getMessages().filter(message => message.role === "assistant").map(message => message.node);
      return [...nodes].reverse().find(isVisible) || nodes.at(-1) || null;
    }
    getCurrentNote() {
      const selectors = location.hostname === "claude.site" ? ["main"] : ["[data-testid=artifact-window] .artifact-content", ".artifact-content", "[data-testid=artifact-window]"];
      return queryAll(document, selectors).find(node => isVisible(node) && node.textContent.trim()) || null;
    }
    cleanNode(node) { queryAll(node, SELECTORS.controls).forEach(control => control.remove()); }
  }
  AICE.adapters.claude = new ClaudeAdapter();
})();
