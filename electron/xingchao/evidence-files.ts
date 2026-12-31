import type { PickedEvidence } from "./mission-service.ts"

import { lstat, open } from "node:fs/promises"
import path from "node:path"
import { evidenceDigest, maxEvidenceBytes } from "./evidence-history.ts"
import { parseEvidenceDocument } from "./seat-evidence.ts"

/** Read exactly the bytes selected in the native dialog. No attachment paths from the report. */
async function readSelection(file: string, extension: ".json" | ".pdf", limit: number) {
  const issue = extension === ".pdf" ? "attachment" : "invalid"
  if (path.extname(file).toLowerCase() !== extension) throw new Error(issue)
  const entry = await lstat(file)
  if (!entry.isFile() || entry.size < 1 || entry.size > limit) throw new Error(issue)
  const handle = await open(file, "r")
  try {
    const before = await handle.stat()
    if (!before.isFile() || entry.dev !== before.dev || entry.ino !== before.ino || before.size !== entry.size)
      throw new Error(issue)
    const bytes = Buffer.alloc(before.size)
    let offset = 0
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset)
      if (!bytesRead) throw new Error(issue)
      offset += bytesRead
    }
    const after = await handle.stat()
    if (before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs)
      throw new Error(issue)
    return bytes
  } finally {
    await handle.close()
  }
}

export async function readEvidenceSelection(
  file: string,
  choosePdf: () => Promise<string | null>,
): Promise<PickedEvidence | null> {
  const bytes = await readSelection(file, ".json", maxEvidenceBytes)
  let text: string
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    throw new Error("invalid")
  }
  const document = parseEvidenceDocument(text)
  if (!document.pdfSha256) return { text }
  const pdf = await choosePdf()
  if (!pdf) return null
  const attachment = await readSelection(pdf, ".pdf", 32 * 1024 * 1024)
  const verifiedPdf = evidenceDigest(attachment)
  if (!attachment.subarray(0, 5).equals(Buffer.from("%PDF-")) || verifiedPdf !== document.pdfSha256)
    throw new Error("attachment")
  return { text, verifiedPdf }
}
