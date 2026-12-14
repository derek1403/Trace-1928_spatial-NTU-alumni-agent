// The 輸入 API 金鑰 entrance: the player's own Claude API key talks to the 學長 at the bell.
//
// The key stays in this browser. Requests go straight from here to api.anthropic.com through
// the official SDK (vendor/anthropic-sdk.mjs, bundled from @anthropic-ai/sdk); no server of ours
// ever sees it. The SDK refuses to run in a browser unless told it may (dangerouslyAllowBrowser):
// that guard exists for apps that would ship *their* key to every visitor, which is exactly what
// bring-your-own-key does not do.

export const MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5（預設，最會演）', fallback: true },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5（較快、較便宜）', fallback: true },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5（最快、最便宜）', fallback: false },
];
export const MAX_TURNS = 40;   // a ceiling on one conversation, since every turn is billed to the player

let Anthropic = null;
async function sdk() {
  if (!Anthropic) Anthropic = (await import('./vendor/anthropic-sdk.mjs')).default;
  return Anthropic;
}

// ---------- the key ----------
// Session storage by default (gone when the tab closes); local storage only if the player ticks "記住".
const KEY = 'trace1928.apiKey', MODEL = 'trace1928.model';
const store = (fn, fallback) => { try { return fn(); } catch { return fallback; } };
export const savedKey = () => store(() => sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || '', '');
export const savedModel = () => store(() => localStorage.getItem(MODEL) || MODELS[0].id, MODELS[0].id);
export const rememberedKey = () => store(() => !!localStorage.getItem(KEY), false);
export function saveKey(key, model, remember) {
  store(() => {
    sessionStorage.setItem(KEY, key);
    localStorage.setItem(MODEL, model);
    if (remember) localStorage.setItem(KEY, key); else localStorage.removeItem(KEY);
  });
}
export function clearKey() { store(() => { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); }); }

// Errors in words a player can act on. Most specific first: an auth error is also an API error.
function explain(e, A, model) {
  if (e instanceof A.APIUserAbortError) return null;
  if (e instanceof A.AuthenticationError) return '金鑰無效（401）。請到 Claude Console 重新產生一把，再貼上。';
  if (e instanceof A.PermissionDeniedError) return `這把金鑰沒有使用 ${model} 的權限（403）。換個模型，或檢查 Console 的工作區設定。`;
  if (e instanceof A.NotFoundError) return `找不到模型 ${model}（404）。換個模型試試。`;
  if (e instanceof A.RateLimitError) return '請求太頻繁，或帳戶額度用完了（429）。稍等一下，或到 Console 看看用量。';
  if (e instanceof A.BadRequestError) return `請求被拒絕（400）：${e.message}`;
  if (e instanceof A.InternalServerError) return 'Anthropic 的伺服器暫時有問題，稍後再試。';
  if (e instanceof A.APIConnectionError) return '連不到 api.anthropic.com。檢查網路，或學校、公司的網路是否擋了它。';
  if (e instanceof A.APIError) return `API 錯誤 ${e.status ?? ''}：${e.message}`;
  return `發生錯誤：${e?.message || e}`;
}

// Is the key good for this model? Looking a model up costs nothing; if that one endpoint is
// unreachable from a browser, counting tokens (also free) is the second opinion.
export async function checkKey(apiKey, model) {
  const A = await sdk();
  const client = new A({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 0, timeout: 20000 });
  try {
    await client.models.retrieve(model);
    return { ok: true };
  } catch (e) {
    if (!(e instanceof A.APIConnectionError)) return { ok: false, message: explain(e, A, model) };
    try {
      await client.messages.countTokens({ model, messages: [{ role: 'user', content: '你好' }] });
      return { ok: true };
    } catch (e2) {
      return { ok: false, message: explain(e2, A, model), network: e2 instanceof A.APIConnectionError };
    }
  }
}

// ---------- one conversation ----------
export class Chat {
  constructor({ apiKey, model, system }) {
    this.apiKey = apiKey;
    this.model = model;
    this.system = system;
    // Earlier turns go back exactly as they came, thinking blocks included: the API checks that
    // a conversation's history was not edited.
    this.history = [];
    this.turns = 0;
    this.useFallback = MODELS.find(m => m.id === model)?.fallback ?? false;
    this.busy = false;
    this.later = [];
  }

  get full() { return this.turns >= MAX_TURNS; }

  // Something the game itself scripted (the 學長's errand), told to Claude after the fact so the
  // character can follow it. Only ever appended: earlier turns stay exactly as they came.
  // A note made while a reply is still coming waits for that reply to settle.
  note(user, assistant) {
    if (this.busy) { this.later.push([user, assistant]); return; }
    if (this.history.length && this.history[this.history.length - 1].role !== 'assistant') return;
    this.history.push({ role: 'user', content: user }, { role: 'assistant', content: assistant });
  }

  // Sends one line from the player; onText gets the reply as it streams. Resolves to
  // { text, stop } or throws an Error whose message is ready to show.
  async send(text, opts = {}) {
    this.busy = true;
    try {
      return await this.exchange(text, opts);
    } finally {
      this.busy = false;
      for (const [u, a] of this.later.splice(0)) this.note(u, a);
    }
  }

  async exchange(text, { onText = () => {}, signal } = {}) {
    const A = await sdk();
    this.client ??= new A({ apiKey: this.apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
    this.history.push({ role: 'user', content: text });
    const params = {
      model: this.model,
      max_tokens: 16000,
      // the persona never changes, so the API can cache it across turns
      system: [{ type: 'text', text: this.system, cache_control: { type: 'ephemeral' } }],
      messages: this.history,
      // small talk: low effort keeps replies quick; thinking stays adaptive (the default)
      output_config: { effort: 'low' },
    };
    let msg;
    try {
      msg = await this.run(A, params, onText, signal);
    } catch (e) {
      this.history.pop();   // that line was never answered, so it leaves no trace
      const why = explain(e, A, this.model);
      if (why === null) return { text: '', stop: 'aborted' };
      throw new Error(why);
    }
    // read stop_reason before content: a refusal may carry no text at all
    const said = msg.content.filter(b => b.type === 'text').map(b => b.text).join('');
    if (msg.stop_reason === 'refusal' || !msg.content.length) {
      this.history.pop();
      return { text: said, stop: 'refusal' };
    }
    this.history.push({ role: 'assistant', content: msg.content });
    this.turns++;
    return { text: said, stop: msg.stop_reason };
  }

  // Opus and Sonnet ask for a server-side fallback: if a safety classifier declines, another
  // model answers instead of the talk just stopping. Accounts without that beta get a plain call.
  async run(A, params, onText, signal) {
    if (this.useFallback) {
      try {
        const s = this.client.beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal });
        s.on('text', onText);
        return await s.finalMessage();
      } catch (e) {
        if (!(e instanceof A.BadRequestError && /fallback/i.test(String(e.message)))) throw e;
        this.useFallback = false;
      }
    }
    const s = this.client.messages.stream(params, { signal });
    s.on('text', onText);
    return await s.finalMessage();
  }
}
