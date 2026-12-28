import { createWorker } from "tesseract.js";
import { parseLicenceFields } from "./licence-parser.js";
export { parseLicenceFields };
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

async function imageCanvas(file) {
  const bitmap = await createImageBitmap(file);
  const maxDimension = 2000;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser could not prepare the licence image for scanning.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return [canvas];
}

async function pdfCanvases(file) {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const canvases = [];
  const pageCount = Math.min(pdf.numPages, 3);
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(2, 1800 / base.width);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("This browser could not render the licence PDF.");
    await page.render({ canvasContext: context, viewport }).promise;
    canvases.push(canvas);
  }
  return canvases;
}

export async function scanLicenceDocument(file, onProgress = () => {}) {
  if (!file) throw new Error("Choose a licence document first.");
  if (file.size > 5 * 1024 * 1024) throw new Error("The licence document must be 5 MB or smaller.");
  const canvases = file.type === "application/pdf" ? await pdfCanvases(file) : await imageCanvas(file);
  if (!canvases.length) throw new Error("No readable page was found in this document.");
  let worker;
  try {
    worker = await createWorker("eng", 1, {
      logger: (event) => {
        if (event.status === "recognizing text") {
          onProgress({ status: "reading", progress: Math.round((event.progress || 0) * 100) });
        } else if (event.status) {
          onProgress({ status: event.status, progress: 0 });
        }
      }
    });
    const textParts = [];
    const confidences = [];
    for (let index = 0; index < canvases.length; index += 1) {
      onProgress({ status: "reading", progress: Math.round((index / canvases.length) * 100) });
      const result = await worker.recognize(canvases[index]);
      textParts.push(result.data?.text || "");
      if (Number.isFinite(result.data?.confidence)) confidences.push(result.data.confidence);
      onProgress({ status: "reading", progress: Math.round(((index + 1) / canvases.length) * 100) });
    }
    const text = textParts.join("\n\n");
    return { text, confidence: confidences.length ? Math.round(confidences.reduce((sum, value) => sum + value, 0) / confidences.length) : null, fields: parseLicenceFields(text) };
  } finally {
    if (worker) await worker.terminate();
  }
}
