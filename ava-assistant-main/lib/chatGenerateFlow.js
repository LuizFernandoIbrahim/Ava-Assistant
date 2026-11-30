import {
  detectGenerateRequest,
  resolveSelection,
  askWhichText,
  noMaterialsText,
  blockedText,
  startedText,
  reusedText,
  wordCount,
} from "./chatGenerate.js";
import { createGeneration, listGeneratableDocuments, listReadyDocumentsOrdered } from "./generate.js";

export async function tryGenerateFromChat({ courseId, userSub, userName, role, messages }) {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "user") return null;
  const previous = messages.length >= 2 && messages[messages.length - 2].role === "assistant" ? messages[messages.length - 2].content : "";

  const request = detectGenerateRequest(last.content, previous);
  if (!request) return null;
  const { kind, followUp } = request;

  const [all, permitted] = await Promise.all([listReadyDocumentsOrdered(courseId), listGeneratableDocuments(courseId, role)]);
  if (permitted.length === 0) return { reply: noMaterialsText(kind, role === "INSTRUCTOR") };

  const sel = resolveSelection({ question: last.content, all, permitted, followUp });

  if (sel.ids.length === 0) {
    if (sel.blocked.length > 0) return { reply: blockedText(kind, sel.blocked, permitted) };
    if (followUp && wordCount(last.content) > 5) return null;
    const note = followUp
      ? "Não entendi quais materiais você quis dizer."
      : sel.ambiguous.length > 0
      ? `Mais de um material combina com "${sel.ambiguous[0]}", então preciso confirmar.`
      : "";
    return { reply: askWhichText(kind, permitted, note) };
  }

  const chosen = permitted.filter((d) => sel.ids.includes(d.id));
  const result = await createGeneration({ courseId, userSub, userName, role, kind, documentIds: chosen.map((d) => d.id) });
  if (!result.ok) return { reply: result.error };

  const item = result.item;
  const reply = item.reused ? reusedText(kind) : startedText(kind, chosen, { hasSummary: chosen.some((d) => d.hasSummary) });
  const blockedNote = sel.blocked.length > 0 ? `\n\nObs.: ${sel.blocked.map((n) => `"${n}"`).join(", ")} não está(ão) liberado(s) para eu usar, então ficou(aram) de fora.` : "";
  return { reply: reply + blockedNote, artifact: { id: item.id, kind: item.kind, title: item.title } };
}
