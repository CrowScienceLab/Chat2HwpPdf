(() => {
  "use strict";
  const AICE = globalThis.AIChatExporter ||= {};
  if (AICE.siteAdapterVersion === 2) return;
  AICE.siteAdapterVersion = 2;
  AICE.SiteAdapter = class SiteAdapter {
    constructor(id, label, selectors) { this.id = id; this.label = label; this.selectors = selectors; }
    detect() { return false; }
    getMessages() { return []; }
    getLatestAssistantMessage() { return null; }
    getCurrentNote() { return null; }
    isMessageAvailable(node) {
      return Boolean(node && !node.closest('nav,header,footer,aside,form,[role="dialog"],[aria-modal="true"],[hidden],[aria-hidden="true"],.hidden') &&
        !this.hasInlineHiddenAncestor(node));
    }
    hasInlineHiddenAncestor(node) {
      for (let current = node; current; current = current.parentElement) {
        if (current.style?.display === 'none') return true;
      }
      return false;
    }
    getTitle(selectors = []) {
      const welcome = /^(?:안녕하세요|무엇을 도와드릴까요|로그인|회원 가입|sign in|log in|what can i help with|meet gemini)(?:\b|[\s?!.,…]|$)/i;
      for (const selector of selectors) {
        for (const node of document.querySelectorAll(selector)) {
          if (node.localName === 'title') continue;
          if (node.closest('[role="dialog"],[aria-modal="true"],form,[hidden],[aria-hidden="true"]')) continue;
          if (node.closest('nav,header') && !node.matches('nav a[aria-current="page"]')) continue;
          const title = (node.value || node.textContent || '').trim();
          if (title && !welcome.test(title) && title !== this.label) return title;
        }
      }
      const title = document.title.trim()
        .replace(/^(ChatGPT|Gemini|NotebookLM|Claude|Grok)\s*[|–—-]\s*/i, '')
        .replace(/\s*[|–—-]\s*(ChatGPT|Gemini|NotebookLM|Claude|Grok)$/i, '').trim();
      return title && !welcome.test(title) && title !== this.label ? title : `${this.label} 대화 내보내기`;
    }
    cleanNode() {}
  };
})();
