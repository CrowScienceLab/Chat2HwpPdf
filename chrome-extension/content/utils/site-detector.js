(() => {
  "use strict";
  const AICE = globalThis.AIChatExporter ||= {};
  AICE.siteDetector = {
    identify(url = location.href) {
      let page;
      try { page = new URL(url); } catch (_) { return null; }
      if (!/^https?:$/.test(page.protocol)) return null;
      const host = page.hostname;
      if (['chatgpt.com', 'www.chatgpt.com', 'chat.openai.com'].includes(host)) return { id: 'chatgpt', label: 'ChatGPT' };
      if (host === 'gemini.google.com') return { id: 'gemini', label: 'Gemini' };
      if (['claude.ai', 'www.claude.ai', 'claude.site'].includes(host)) return { id: 'claude', label: 'Claude' };
      if (host === 'notebooklm.google.com' || host === 'notebook.google.com') return { id: 'notebooklm', label: 'NotebookLM' };
      const grok = ['grok.com', 'www.grok.com'].includes(host) ||
        (['x.com', 'twitter.com'].includes(host) && /^\/i\/grok(?:\/|$)/.test(page.pathname));
      const label = grok ? 'Grok' : ({
        'chat.deepseek.com': 'DeepSeek', 'perplexity.ai': 'Perplexity', 'www.perplexity.ai': 'Perplexity',
        'copilot.microsoft.com': 'Copilot', 'meta.ai': 'Meta AI', 'www.meta.ai': 'Meta AI',
        'chat.qwen.ai': 'Qwen', 'kimi.com': 'Kimi', 'www.kimi.com': 'Kimi'
      })[host];
      return { id: 'generic', label: label || '기타 LLM' };
    },
    detect() {
      return this.identify()?.id || null;
    }
  };
})();
