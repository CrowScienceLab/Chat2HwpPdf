(() => {
  "use strict";
  const AICE = globalThis.AIChatExporter ||= {};
  AICE.adapters ||= {};
  // Use explicit author roles only. Unknown layouts must use user selection;
  // do not export an entire page or guess speakers from alternating elements.
  class GenericAdapter extends AICE.SiteAdapter {
    constructor() { super('generic', AICE.siteDetector.identify()?.label || '기타 LLM', {}); }
    detect() { return /^https?:$/.test(location.protocol); }
    getMessages() {
      const root = document.querySelector('main, [role="main"]') || document.body;
      const roles = ['user', 'assistant'];
      const messages = roles.flatMap(role => {
        const selectors = [`[data-message-author-role="${role}"]`, `[data-role="${role}"]`, `[data-message-role="${role}"]`, `[data-testid="${role}-message"]`];
        if (this.label === 'Grok') {
          selectors.push(...(role === 'assistant'
            ? ['[role="article"][aria-label="Grok" i]', '.message-bubble:has(.response-content-markdown)']
            : ['[role="article"][aria-label="You" i]', '[role="article"][aria-label="User" i]', '[role="article"][aria-label="당신"]', '.items-end .message-bubble:not(:has(.response-content-markdown))']));
        }
        if (this.label === 'Perplexity' && /^\/(search|page)\//.test(location.pathname)) {
          selectors.push(...(role === 'assistant' ? ['.prose:not(h1)'] : ['[data-testid="thread-title"]', 'h1.font-display']));
        }
        if (this.label === 'DeepSeek' && role === 'user') {
          selectors.push('.ds-chat-message:not(:has(.ds-markdown)):not(.ds-markdown)');
        }
        return AICE.domUtils.uniqueTopLevel([...root.querySelectorAll(selectors.join(','))].filter(node => this.isMessageAvailable(node))).map(node => ({ node, role }));
      });
      // Site-specific response renderers are a fallback, never an alternating-role guess.
      const fallback = location.hostname === 'chat.deepseek.com' ? '.ds-markdown'
        : /(^|\.)meta.ai$/.test(location.hostname) ? '[data-testid="bot-message"], [data-testid="assistant-response"]' : null;
      if (fallback) AICE.domUtils.uniqueTopLevel([...root.querySelectorAll(fallback)]).forEach(node => {
        if (!messages.some(message => message.node.contains(node) || node.contains(message.node))) messages.push({ node, role: 'assistant' });
      });
      return messages.filter(({node}) => this.isMessageAvailable(node)).sort((a,b) => a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    }
    getLatestAssistantMessage() { return this.getMessages().filter(message => message.role === 'assistant').at(-1)?.node || null; }
    cleanNode(node) { node.querySelectorAll('button, [role="button"], [role="toolbar"], .thinking-container, .ds-think-content, [data-testid*="thought"], [data-testid*="thinking"], textarea, input, script, style').forEach(control => control.remove()); }
  }
  AICE.adapters.generic = new GenericAdapter();
})();
