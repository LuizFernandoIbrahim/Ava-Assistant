import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import mammoth from "mammoth";
import JSZip from "jszip";
import { describeImage } from "./ai";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

async function extractFromPdf(buffer) {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  let fullText = `[Este PDF tem ${pdf.numPages} página${pdf.numPages === 1 ? "" : "s"} no total.]\n`;
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    fullText += `[Página ${i}] ${content.items.map((item) => item.str).join(" ")}\n`;
  }
  return fullText;
}

async function extractFromDocx(buffer) {
  const { value } = await mammoth.extractRawText({ buffer });
  return value;
}

async function extractFromPptx(buffer) {
  const zip = await JSZip.loadAsync(buffer);

  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml/)[1], 10);
      const numB = parseInt(b.match(/slide(\d+)\.xml/)[1], 10);
      return numA - numB;
    });

  let fullText = `[Esta apresentação tem ${slideFiles.length} slide${slideFiles.length === 1 ? "" : "s"} no total.]\n`;
  for (const fileName of slideFiles) {
    const slideNumber = parseInt(fileName.match(/slide(\d+)\.xml/)[1], 10);
    const xml = await zip.files[fileName].async("string");
    const matches = [...xml.matchAll(/<a:t>(.*?)<\/a:t>/g)];
    const slideText = matches
      .map((m) =>
        m[1]
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
      )
      .join(" ");
    fullText += `[Slide ${slideNumber}] ${slideText}\n`;
  }
  return fullText;
}

async function extractFromImage(buffer) {
  const base64 = buffer.toString("base64");
  return describeImage(base64);
}

const EXTRACTORS = {
  pdf: extractFromPdf,
  docx: extractFromDocx,
  pptx: extractFromPptx,
  jpg: extractFromImage,
  jpeg: extractFromImage,
  png: extractFromImage,
};

export function supportedExtension(fileName) {
  const ext = fileName.split(".").pop()?.toLowerCase();
  return ext in EXTRACTORS ? ext : null;
}

export async function extractText(buffer, fileName) {
  const ext = supportedExtension(fileName);
  if (!ext) {
    throw new Error(
      `Tipo de arquivo não suportado: "${fileName}". Envie PDF, Word (.docx), PowerPoint (.pptx) ou imagem (.jpg/.png).`
    );
  }
  const text = await EXTRACTORS[ext](buffer);
  if (!text || !text.trim()) {
    throw new Error(`Não foi possível extrair conteúdo de "${fileName}".`);
  }
  return text;
}
