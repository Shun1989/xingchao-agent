import { expect, it } from "vitest"
import { inspectSolidWorks, parseSolidWorksInspection } from "./solidworks-bridge.ts"

const file = String.raw`C:\demo\演练 1.SLDASM`
const first = { instance: "支架-1", configuration: "左", path: String.raw`C:\demo\支架.SLDPRT` }
const second = { ...first, instance: "支架-2" }
const contact = { first: first.instance, second: second.instance, volumeMm3: 0.0000001 }
const report = {
  path: file,
  revision: "34.3.2",
  configuration: "默认",
  components: [first, second],
  clashes: [contact],
}
function read(patch: Record<string, unknown> = {}) {
  return parseSolidWorksInspection(JSON.stringify({ ...report, ...patch }), file)
}

it("keeps repeated component instances and the full precision of positive overlap volumes from the selected path", () => {
  expect(read()).toEqual(report)
  expect(read({ clashes: [], path: file.toLowerCase() }).clashes).toEqual([])
})
it("rejects incomplete, out-of-scope or ambiguous selections without leaking the file name", () => {
  for (const patch of [
    { path: file.replace("demo", "other") },
    { path: file.replace("demo", "demo\\..\\demo") },
    { components: [first] },
    { components: [first, first] },
    { components: [first, { ...second, instance: "支架-１" }] },
    { components: [first, { ...second, path: file }] },
    { components: [first, { ...second, path: "part.sldprt" }] },
    { components: [first, { ...second, path: String.raw`\\server\share\part.sldprt` }] },
    { components: [first, { ...second, path: String.raw`C:\demo\part:stream.sldprt` }] },
    { configuration: "" },
    { configuration: "演练\n不可信" },
    { revision: "" },
    { dirty: true },
    { clashes: undefined },
    { clashes: null },
  ])
    expect(() => read(patch)).toThrow(/^cad$/)
  for (const text of ["", "not json", file, JSON.stringify(report).slice(0, -1)])
    expect(() => parseSolidWorksInspection(text, file)).toThrow(/^cad$/)
})
it("does not treat a malformed, unmatched, or zero-volume clash as a clean inspection", () => {
  for (const edit of [
    { second: "missing" },
    { second: first.instance },
    { volumeMm3: -2 },
    { volumeMm3: 0 },
    { volumeMm3: Number.POSITIVE_INFINITY },
    { volumeMm3: "0.01" },
    { possible: true },
  ])
    expect(() => read({ clashes: [{ ...contact, ...edit }] })).toThrow(/^cad$/)
})
it("does not start a native probe for unsupported platforms or non-local, relative and non-assembly targets", async () => {
  const error = process.platform === "win32" && process.arch === "x64" ? "invalid" : "unsupported"
  for (const target of [
    "",
    first.path,
    "../foo.sldasm",
    "\\\\server\\fixture.sldasm",
    "C:\\demo\\..\\fixture.sldasm",
  ]) {
    await expect(inspectSolidWorks("C:\\demo", target)).rejects.toThrow(new RegExp("^" + error + "$"))
  }
})
