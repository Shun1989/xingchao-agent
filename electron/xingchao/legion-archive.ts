import JSZip from "jszip"
import { validateContentPack } from "../../src/domain/xingchao/content-pack.ts"

// The app and source release use exactly the same immutable, data-only archive.
export async function buildActuatorLegionArchive(input: unknown): Promise<Buffer> {
  const manifest = validateContentPack(input)
  if (Object.keys(manifest.checksums).length !== 0) throw new Error("This builder supports manifest-only packs")
  const archive = new JSZip()
  archive.file("manifest.json", JSON.stringify(manifest, null, 2) + "\n", { date: new Date("2000-01-01T00:00:00Z") })
  return archive.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } })
}
