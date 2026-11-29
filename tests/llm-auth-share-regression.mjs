import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const sources = ['utils/dom-utils', 'utils/site-detector', 'adapters/base', 'adapters/chatgpt',
  'adapters/gemini', 'adapters/claude', 'adapters/notebooklm', 'adapters/generic'];
const sites = [
  ['ChatGPT', 'https://chatgpt.com/', '<div class="user-turn">질문</div><div class="agent-turn">답변<details><summary>Thought for 5 seconds</summary>추론</details></div>'],
  ['ChatGPT', 'https://www.chatgpt.com/share/example', '<article data-testid="conversation-turn-1"><div class="user-turn">질문</div></article><article data-testid="conversation-turn-2"><div class="agent-turn">답변</div></article>'],
  ['Gemini', 'https://gemini.google.com/share/example', '<user-query>질문</user-query><model-response>답변<model-thoughts><message-content>추론</message-content></model-thoughts></model-response>'],
  ['Claude', 'https://claude.ai/share/example', '<div class="font-user-message">질문</div><div class="font-claude-response">답변</div>'],
  ['Grok', 'https://x.com/i/grok', '<article role="article" aria-label="You">질문</article><div class="message-bubble"><div class="response-content-markdown">답변</div></div>'],
  ['Grok', 'https://grok.com/share/example', '<article role="article" aria-label="당신">질문</article><article role="article" aria-label="Grok">답변</article>'],
  ['Grok', 'https://www.grok.com/', '<article role="article" aria-label="You">질문</article><article role="article" aria-label="Grok">답변</article>'],
  ['Perplexity', 'https://www.perplexity.ai/search/example', '<h1 data-testid="thread-title">질문</h1><div class="prose">답변</div>'],
  ['DeepSeek', 'https://chat.deepseek.com/share/example', '<div class="ds-chat-message">질문</div><div class="ds-chat-message"><div class="ds-markdown">답변</div></div>'],
  ['Copilot', 'https://copilot.microsoft.com/', '<div data-message-role="user">질문</div><div data-message-role="assistant">답변</div>'],
  ['Meta AI', 'https://www.meta.ai/', '<div data-testid="user-message">질문</div><div data-testid="bot-message">답변</div>'],
  ['Qwen', 'https://chat.qwen.ai/', '<div data-role="user">질문</div><div data-role="assistant">답변</div>'],
  ['Kimi', 'https://www.kimi.com/', '<div data-message-author-role="user">질문</div><div data-message-author-role="assistant">답변</div>'],
  ['NotebookLM', 'https://notebooklm.google.com/notebook/example', '<div data-message-role="user">질문</div><div data-message-role="assistant">답변</div>']
];
function inject(window, file) {
  window.eval(fs.readFileSync(new URL(`../chrome-extension/content/${file}.js`, import.meta.url), 'utf8'));
}
for (const [site, url, content] of sites) {
  for (const [variant, body] of [['site-specific', content], ['explicit roles', '<div data-message-author-role="user">질문</div><div data-message-author-role="assistant">답변</div>']]) {
    const dom = new JSDOM(`<title>${site}</title><main><div role="dialog"><h1>로그인 또는 회원 가입</h1><div data-message-author-role="assistant">잡음</div></div>${body}</main>`, { url, runScripts: 'outside-only' });
    try {
      if (variant === 'site-specific') {
        class OldSiteAdapter {}
        dom.window.AIChatExporter = { SiteAdapter: OldSiteAdapter, domUtils: {}, adapters: {
          gemini: new OldSiteAdapter(), chatgpt: { version: 2 }
        }};
      }
      for (const file of sources) inject(dom.window, file);
      const app = dom.window.AIChatExporter;
      const adapter = app.adapters[app.siteDetector.detect()];
      const messages = adapter.getMessages();
      assert.deepEqual(Array.from(messages, message => message.role), ['user', 'assistant'], `${site}: ${variant}`);
      const answer = adapter.getLatestAssistantMessage().cloneNode(true);
      adapter.cleanNode(answer);
      assert.equal(answer.textContent.trim(), '답변', `${site}: answer text`);
      assert.doesNotMatch(adapter.getTitle(), /로그인/);
    } finally { dom.window.close(); }
  }
}
const dom = new JSDOM('<title>ChatGPT – 대화 제목</title><main><div data-message-author-role="assistant">답변<img src="https://example.test/pending.png"></div></main>', { url: 'https://chatgpt.com/', runScripts: 'outside-only' });
try {
  const w = dom.window;
  const listeners = [(message, _, reply) => {
    if (message.type === 'AI_CHAT_EXPORTER_EXPORT_V2') reply({ ok: false, error: 'old listener' });
  }];
  w.chrome = { runtime: { onMessage: { addListener: listener => listeners.push(listener) } } };
  w.AIChatExporter = { mainVersion: 2 };
  w.requestAnimationFrame = callback => setTimeout(callback, 0);
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.HTMLElement.prototype.scrollTo = () => {};
  let imageWaiting;
  const waiting = new Promise(resolve => { imageWaiting = resolve; });
  const image = w.document.querySelector('img');
  const addListener = image.addEventListener.bind(image);
  image.addEventListener = (event, ...args) => {
    if (event === 'load') imageWaiting();
    addListener(event, ...args);
  };
  for (const file of [...sources, 'exporter/image-handler', 'main']) inject(w, file);
  inject(w, 'main');
  assert.equal(listeners.length, 2, 'current listener is registered once');
  const app = w.AIChatExporter;
  assert.equal(app.adapters.chatgpt.getTitle(), '대화 제목');
  const clone = w.document.createElement('div');
  clone.innerHTML = '<h2 data-conversation-role="assistant">답변</h2><h2>실제 소제목</h2>';
  app.adapters.chatgpt.cleanNode(clone);
  assert.equal(clone.textContent, '실제 소제목');
  app.mathPreserver = { findMath: () => [] };
  app.domCloner = { cloneNode: node => ({ clone: node.cloneNode(true), mathCount: 0 }) };
  app.hwpPackage = { create: async () => ({ diagnostics: {} }) };
  const send = message => new Promise(resolve => listeners.forEach(listener => listener(message, {}, resolve)));
  const request = { type: 'AI_CHAT_EXPORTER_EXPORT_V3', target: 'hwpx', mode: 'current' };
  const first = send({ ...request, exportId: 'first', settings: {} });
  await waiting;
  assert.equal((await send({ type: 'AI_CHAT_EXPORTER_CANCEL', exportId: 'first' })).ok, true);
  assert.match((await first).error, /취소/);
  assert.equal((await send({ ...request, exportId: 'second', settings: { includeImages: false } })).ok, true);
} finally { dom.window.close(); }
console.log(`PASS: ${sites.length * 2} role, title, and answer fixtures for 10 chat services and NotebookLM.`);
