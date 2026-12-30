// 1076: la bitácora en PDF, con totales y los comprobantes anexos, para el dueño o el socio.
import { PDFDocument } from "pdf-lib";
import { buildContractPdf } from "./contractPdf";

const PAGE = [612, 792]; // carta
const MARGIN = 36;

// `content` es la hoja de totales (mismo formato que los contratos); `receipts` = [{ label, url, type }].
export async function buildPropertyLogPdf(content, receipts = [], load = async (url) => new Uint8Array(await (await fetch(url)).arrayBuffer())) {
  const doc = await PDFDocument.load(await buildContractPdf(content));
  const missing = [];
  for (const receipt of receipts) {
    try {
      const bytes = await load(receipt.url);
      if (bytes[0] === 0x25 && bytes[1] === 0x50) {
        const source = await PDFDocument.load(bytes);
        for (const page of await doc.copyPages(source, source.getPageIndices())) doc.addPage(page);
        continue;
      }
      const image = bytes[0] === 0x89 ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      const page = doc.addPage(PAGE);
      const scale = Math.min(1, (PAGE[0] - MARGIN * 2) / image.width, (PAGE[1] - MARGIN * 3) / image.height);
      page.drawImage(image, { x: MARGIN, y: PAGE[1] - MARGIN * 2 - image.height * scale, width: image.width * scale, height: image.height * scale });
      // Las letras fuera de lo que sabe pintar la fuente básica se cambian por «?».
      page.drawText(String(receipt.label).replace(/[^\x20-\x7e\xa0-\xff]/g, "?").slice(0, 90), { x: MARGIN, y: PAGE[1] - MARGIN, size: 10 });
    } catch {
      missing.push(receipt.label); // un comprobante que no se puede leer no detiene el reporte
    }
  }
  return { bytes: await doc.save(), missing };
}
