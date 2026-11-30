import { buildResumoPdf } from "./resumoPdf.js";
import { buildMapaPdf } from "./mapaPdf.js";

export function buildArtifactPdf(result, opts) {
  return result?.kind === "MAPA" ? buildMapaPdf(result, opts) : buildResumoPdf(result, opts);
}
