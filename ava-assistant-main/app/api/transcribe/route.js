const MAX_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 120_000;

const DEFAULT_PROMPT =
  "Pergunta em português do Brasil de um aluno ou professor à assistente LIA, da Univassouras, sobre disciplinas, materiais de aula, Moodle, banco de dados, SQL, tabelas, consultas e provas.";

const SPURIOUS = [
  /^legendas? pela comunidade amara\.org\.?$/i,
  /^legendado por .*$/i,
  /^obrigad[oa] por assistir\.?$/i,
  /^inscreva-se no canal\.?$/i,
];

function cleanTranscript(raw, hint) {
  const text = String(raw || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (SPURIOUS.some((re) => re.test(text))) return "";
  const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const probe = norm(hint || "").slice(0, 40);
  if (probe.length >= 20 && norm(text).includes(probe)) return "";
  return text;
}

function extensionFor(type) {
  if (type.includes("webm")) return "webm";
  if (type.includes("ogg")) return "ogg";
  if (type.includes("mp4") || type.includes("m4a") || type.includes("aac")) return "mp4";
  if (type.includes("wav")) return "wav";
  if (type.includes("mpeg") || type.includes("mp3")) return "mp3";
  return "webm";
}

function fail(message, status) {
  return Response.json({ error: message }, { status });
}

export async function POST(request) {
  const baseUrl = (process.env.STT_BASE_URL || "").replace(/\/+$/, "");
  if (!baseUrl) return fail("A entrada por voz não está habilitada neste ambiente.", 503);

  let audio;
  try {
    const form = await request.formData();
    audio = form.get("audio");
  } catch {
    return fail("Não foi possível ler o áudio enviado.", 400);
  }

  if (!audio || typeof audio === "string" || typeof audio.arrayBuffer !== "function") {
    return fail("Nenhum áudio foi enviado.", 400);
  }
  if (audio.size === 0) return fail("O áudio está vazio.", 400);
  if (audio.size > MAX_BYTES) return fail("O áudio é grande demais. Grave um trecho mais curto.", 413);

  const type = audio.type || "";
  if (!type.startsWith("audio/") && !type.startsWith("video/webm")) {
    return fail("Formato de áudio não suportado.", 415);
  }

  const upstream = new FormData();
  upstream.append("file", audio, `gravacao.${extensionFor(type)}`);
  upstream.append("model", process.env.STT_MODEL || "Systran/faster-whisper-small");
  upstream.append("language", "pt");
  upstream.append("response_format", "json");
  const hint = process.env.STT_PROMPT === undefined ? DEFAULT_PROMPT : process.env.STT_PROMPT.trim();
  if (hint) upstream.append("prompt", hint);
  upstream.append("temperature", "0");

  const headers = {};
  if (process.env.STT_API_KEY) headers.Authorization = `Bearer ${process.env.STT_API_KEY}`;

  try {
    const res = await fetch(`${baseUrl}/v1/audio/transcriptions`, {
      method: "POST",
      headers,
      body: upstream,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      console.error("Serviço de transcrição respondeu", res.status);
      return fail("O serviço de transcrição não conseguiu processar o áudio.", 502);
    }

    const data = await res.json();
    return Response.json({ text: cleanTranscript(data.text, hint) });
  } catch (error) {
    console.error("Erro na transcrição:", error.message);
    if (error.name === "TimeoutError") return fail("A transcrição demorou demais. Tente um áudio mais curto.", 504);
    return fail("Não foi possível conectar ao serviço de transcrição.", 502);
  }
}
