const AI_BASE_URL = process.env.AI_BASE_URL;
const AI_API_KEY = process.env.AI_API_KEY || "";
const AI_CHAT_MODEL = process.env.AI_CHAT_MODEL;
const AI_EMBED_MODEL = process.env.AI_EMBED_MODEL;
const AI_VISION_MODEL = process.env.AI_VISION_MODEL;
const AI_NUM_CTX = Number(process.env.AI_NUM_CTX) || 8192;

const AI_THINK = String(process.env.AI_THINK || "false").toLowerCase() === "true";

const AI_KEEP_ALIVE = process.env.AI_KEEP_ALIVE || "30m";

function authHeaders() {
  const headers = { "Content-Type": "application/json" };
  if (AI_API_KEY) headers["Authorization"] = `Bearer ${AI_API_KEY}`;
  return headers;
}

export function checkAIConfig() {
  if (!AI_BASE_URL || !AI_CHAT_MODEL || !AI_EMBED_MODEL) {
    throw new Error(
      "Configuração ausente: defina AI_BASE_URL, AI_CHAT_MODEL e AI_EMBED_MODEL nas variáveis de ambiente."
    );
  }
}

export async function embed(text) {
  const res = await fetch(`${AI_BASE_URL}/api/embed`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ model: AI_EMBED_MODEL, input: text, keep_alive: AI_KEEP_ALIVE }),
  });

  if (!res.ok) {
    throw new Error(`Falha ao gerar embedding (${res.status}): ${await res.text()}`);
  }

  const data = await res.json();
  return data.embeddings[0];
}

export async function chat(messages, options = {}, attempt = 1) {
  const { think, format, ...ollamaOptions } = options;
  try {
    const res = await fetch(`${AI_BASE_URL}/api/chat`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        model: AI_CHAT_MODEL,
        messages,
        stream: false,
        think: think ?? AI_THINK,
        keep_alive: AI_KEEP_ALIVE,
        ...(format ? { format } : {}),
        options: { temperature: 0, num_ctx: AI_NUM_CTX, ...ollamaOptions },
      }),
    });

    if (!res.ok) throw new Error(`${res.status} - ${await res.text()}`);

    const data = await res.json();
    return data.message.content;
  } catch (error) {
    const isRetryable =
      error.message?.includes("503") ||
      error.message?.includes("ECONNREFUSED") ||
      error.message?.includes("fetch failed");

    if (isRetryable && attempt < 4) {
      const wait = attempt * 2000;
      await new Promise((r) => setTimeout(r, wait));
      return chat(messages, options, attempt + 1);
    }

    throw error;
  }
}

export function createThinkFilter() {
  let buf = "";
  let mode = "detect";
  return {
    push(text) {
      if (mode === "pass") return text;
      buf += text;
      if (mode === "detect") {
        const t = buf.trimStart();
        if (t.length < 7 && "<think>".startsWith(t)) return "";
        if (t.startsWith("<think>")) {
          mode = "think";
          buf = t.slice(7);
        } else {
          mode = "pass";
          buf = "";
          return t;
        }
      }
      const end = buf.indexOf("</think>");
      if (end < 0) return "";
      mode = "pass";
      const out = buf.slice(end + 8).replace(/^\s+/, "");
      buf = "";
      return out;
    },
    flush() {
      if (mode === "detect") {
        const out = buf.trimStart();
        buf = "";
        return out;
      }
      return "";
    },
  };
}

export async function chatStream(messages, options = {}, onEvent = () => {}, attempt = 1) {
  const { think, ...ollamaOptions } = options;
  let started = false;
  try {
    const res = await fetch(`${AI_BASE_URL}/api/chat`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        model: AI_CHAT_MODEL,
        messages,
        stream: true,
        think: think ?? AI_THINK,
        keep_alive: AI_KEEP_ALIVE,
        options: { temperature: 0, num_ctx: AI_NUM_CTX, ...ollamaOptions },
      }),
    });

    if (!res.ok) throw new Error(`${res.status} - ${await res.text()}`);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const filter = createThinkFilter();
    let pending = "";
    let full = "";

    const handleLine = (line) => {
      if (!line.trim()) return;
      const evt = JSON.parse(line);
      if (evt.error) throw new Error(String(evt.error));
      const msg = evt.message || {};
      if (msg.thinking) onEvent({ type: "thinking" });
      if (msg.content) {
        const out = filter.push(msg.content);
        if (out) {
          started = true;
          full += out;
          onEvent({ type: "delta", text: out });
        }
      }
    };

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = pending.indexOf("\n")) >= 0) {
        handleLine(pending.slice(0, nl));
        pending = pending.slice(nl + 1);
      }
    }
    pending += decoder.decode();
    handleLine(pending);

    const rest = filter.flush();
    if (rest) {
      started = true;
      full += rest;
      onEvent({ type: "delta", text: rest });
    }
    return full.trim();
  } catch (error) {
    const isRetryable =
      error.message?.includes("503") ||
      error.message?.includes("ECONNREFUSED") ||
      error.message?.includes("fetch failed");

    if (!started && isRetryable && attempt < 4) {
      await new Promise((r) => setTimeout(r, attempt * 2000));
      return chatStream(messages, options, onEvent, attempt + 1);
    }

    throw error;
  }
}

export async function describeImage(base64Image) {
  if (!AI_VISION_MODEL) {
    throw new Error(
      "Nenhum modelo de visão configurado (AI_VISION_MODEL vazio). Instale um modelo com suporte a imagem no servidor (ex: `ollama pull llava`) e defina AI_VISION_MODEL."
    );
  }

  const res = await fetch(`${AI_BASE_URL}/api/chat`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      model: AI_VISION_MODEL,
      messages: [
        {
          role: "user",
          content:
            "Descreva o conteúdo desta imagem em detalhes. Se houver texto visível, transcreva-o literalmente e por completo. Se for um slide, gráfico, tabela ou diagrama, explique o que ele mostra.",
          images: [base64Image],
        },
      ],
      stream: false,
      options: { temperature: 0 },
    }),
  });

  if (!res.ok) {
    throw new Error(`Falha ao interpretar imagem (${res.status}): ${await res.text()}`);
  }

  const data = await res.json();
  return data.message.content;
}
