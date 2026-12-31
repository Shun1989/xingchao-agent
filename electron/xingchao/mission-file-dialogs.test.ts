import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { afterEach, expect, it, vi } from "vitest"
import { confirmTeamRun, createMissionFileDialogs } from "./mission-file-dialogs.ts"
import { emptyMissionRunState } from "./mission-store.ts"
const dialogs = vi.hoisted(() => ({ showSaveDialog: vi.fn(), showOpenDialog: vi.fn(), showMessageBox: vi.fn() }))
vi.mock("electron", () => ({ dialog: dialogs }))
const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
  vi.resetAllMocks()
})
async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "mission-dialogs-"))
  roots.push(root)
  const profile = path.join(root, "profile")
  await mkdir(profile)
  return { root, profile, files: createMissionFileDialogs(profile, () => "zh-CN") }
}
it("exports only to a native-selected file outside application storage", async () => {
  const { root, profile, files } = await fixture()
  const snapshot = JSON.stringify(emptyMissionRunState())
  dialogs.showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath: path.join(profile, "mission-runs.json") })
  await expect(files.save(snapshot)).rejects.toThrow(/outside/)
  dialogs.showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath: path.join(root, "backup.json") })
  expect(await files.save(snapshot)).toBe("done")
  expect(await readFile(path.join(root, "backup.json"), "utf8")).toBe(snapshot)
})

it("presents the selected model, full goal and remaining request budget with cancellation as the default", async () => {
  const input = {
    model: "fixture",
    origin: "https://example.invalid",
    remaining: 22,
    resume: true,
    goal: "演练输入二版",
  }
  dialogs.showMessageBox.mockResolvedValueOnce({ response: 0 }).mockResolvedValueOnce({ response: 1 })
  expect(await confirmTeamRun(input, "zh-CN")).toBe(false)
  expect(await confirmTeamRun(input, "en")).toBe(true)
  for (const [options] of dialogs.showMessageBox.mock.calls) {
    expect(options).toMatchObject({ cancelId: 0, defaultId: 0 })
    for (const text of [input.model, input.origin, input.goal, "22"]) expect(options.detail).toContain(text)
  }
})

it("exports a fresh engineering ZIP only outside application storage and preserves prior bytes", async () => {
  const { files, root, profile } = await fixture()
  const choose = (filePath: string) => dialogs.showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath })
  const data = Buffer.from("archive fixture")
  choose(path.join(profile, "private.zip"))
  await expect(files.saveEngineering!(data)).rejects.toThrow("outside")
  choose(path.join(root, "other.SLDASM"))
  await expect(files.saveEngineering!(data)).rejects.toThrow("invalid")
  const file = path.join(root, "demo.zip")
  choose(file)
  expect(await files.saveEngineering!(data)).toBe("done")
  choose(file)
  await expect(files.saveEngineering!(Buffer.from("other"))).rejects.toThrow()
  expect(await readFile(file)).toEqual(data)
})

it("requires a native selection and a separate default-cancel confirmation before inspecting SOLIDWORKS", async () => {
  const { files, root } = await fixture()
  if (process.platform !== "win32") {
    await expect(files.chooseAssembly!()).rejects.toThrow("unsupported")
    return
  }
  const target = path.join(root, "示例.SLDASM")
  dialogs.showOpenDialog
    .mockResolvedValueOnce({ canceled: true, filePaths: [] })
    .mockResolvedValue({ canceled: false, filePaths: [target] })
  dialogs.showMessageBox.mockResolvedValueOnce({ response: 0 }).mockResolvedValueOnce({ response: 1 })
  expect(await files.chooseAssembly!()).toBeNull()
  expect(dialogs.showMessageBox).not.toHaveBeenCalled()
  expect(await files.chooseAssembly!()).toBeNull()
  expect(dialogs.showMessageBox.mock.calls[0]?.[0]).toMatchObject({
    cancelId: 0,
    defaultId: 0,
    detail: expect.stringContaining(target),
  })
  expect(await files.chooseAssembly!()).toBe(target)
})
it("cancelled save and cancelled restore have no file effects", async () => {
  const { files } = await fixture()
  dialogs.showSaveDialog.mockResolvedValueOnce({ canceled: true })
  dialogs.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] })
  expect(await files.save("unused")).toBe("cancelled")
  expect(await files.chooseBackup()).toBeNull()
  expect(dialogs.showMessageBox).not.toHaveBeenCalled()
})
it("invalid backups are rejected before confirmation and valid backups require explicit confirmation", async () => {
  const { root, files } = await fixture()
  const file = path.join(root, "backup.json")
  dialogs.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [file] })
  await writeFile(file, "{broken")
  await expect(files.chooseBackup()).rejects.toThrow()
  expect(dialogs.showMessageBox).not.toHaveBeenCalled()
  const snapshot = JSON.stringify(emptyMissionRunState())
  await writeFile(file, snapshot)
  dialogs.showMessageBox.mockResolvedValueOnce({ response: 0 }).mockResolvedValueOnce({ response: 1 })
  expect(await files.chooseBackup()).toBeNull()
  expect(await files.chooseBackup()).toBe(snapshot)
  expect(dialogs.showMessageBox.mock.calls[0]?.[0]).toMatchObject({ defaultId: 0, cancelId: 0 })
})

it("previews the test mode and readings and requires confirmation before returning report bytes", async () => {
  const { files } = await fixture()
  const file = path.resolve("docs/examples/seat-evidence/01-initial.json")
  dialogs.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [file] })
  dialogs.showMessageBox.mockResolvedValueOnce({ response: 0 }).mockResolvedValueOnce({ response: 1 })
  expect(await files.chooseTestEvidence!()).toBeNull()
  expect(dialogs.showMessageBox.mock.calls[0]?.[0]).toMatchObject({
    message: expect.stringContaining("演练初测"),
    detail: expect.stringContaining("S2-003 · 20.60 mm"),
    defaultId: 0,
    cancelId: 0,
  })
  expect(await files.chooseTestEvidence!()).toEqual({ text: await readFile(file, "utf8") })
})

it("never overwrites a test report, writes into the application profile or substitutes an export extension", async () => {
  const { files, root, profile } = await fixture()
  const file = path.join(root, "plan.json")
  const choose = (filePath: string) => dialogs.showSaveDialog.mockResolvedValueOnce({ canceled: false, filePath })
  choose(file)
  expect(await files.saveTestFile!("template", true)).toBe("done")
  choose(file)
  await expect(files.saveTestFile!("replacement", true)).rejects.toThrow()
  expect(await readFile(file, "utf8")).toBe("template")
  choose(path.join(profile, "example.md"))
  await expect(files.saveTestFile!("trace", false)).rejects.toThrow("outside")
  choose(path.join(root, "trace.json"))
  await expect(files.saveTestFile!("trace", false)).rejects.toThrow("invalid")
  choose(path.join(root, "trace.md"))
  expect(await files.saveTestFile!("trace", false)).toBe("done")
})
