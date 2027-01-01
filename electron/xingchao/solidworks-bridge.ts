import { execFile } from "node:child_process"
import path from "node:path"
import { promisify } from "node:util"
import { z } from "zod"

const execute = promisify(execFile)
const win = path.win32
const label = z
  .string()
  .min(1)
  .max(255)
  .refine((v) => v === v.trim() && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\\/]/u.test(v))
function nativeFile(value: string, extension: string) {
  return (
    /^[A-Za-z]:\\/u.test(value) &&
    !/[<>:"|?*\p{Cc}\p{Cf}\p{Cs}]/u.test(value.slice(2)) &&
    value === win.normalize(value) &&
    win.extname(value).toLowerCase() === extension &&
    !value
      .slice(3)
      .split("\\")
      .some((item) => /[ .]$/u.test(item))
  )
}

const component = z.strictObject({
  instance: label,
  path: z
    .string()
    .max(4096)
    .refine((v) => nativeFile(v, ".sldprt")),
  configuration: label,
})
const overlap = z.strictObject({ first: label, second: label, volumeMm3: z.number().positive().finite() })
const configuration = z.strictObject({
  name: label,
  active: z.boolean(),
  components: z.array(component).min(2).max(500),
  clashes: z.array(overlap).max(2500),
})
const motionSample = z.strictObject({
  positionMm: z.number().finite(),
  clashes: z.array(overlap).max(2500),
  minClearanceMm: z.number().nonnegative().finite(),
})
const assembly = z.strictObject({
  revision: z.string().regex(/^\d+(?:\.\d+){1,4}$/u),
  path: z
    .string()
    .max(4096)
    .refine((v) => nativeFile(v, ".sldasm")),
  configuration: label,
  components: z.array(component).min(2).max(500),
  clashes: z.array(overlap).max(2500),
  configurations: z.array(configuration).min(1).max(200).optional(),
  motion: z
    .strictObject({
      axis: z.enum(["x", "y", "z"]),
      startMm: z.number().finite(),
      endMm: z.number().finite(),
      samples: z.number().int().min(2).max(201),
      movingInstances: z.array(label).min(1).max(500),
      minClearanceMm: z.number().nonnegative().finite(),
      samplesResult: z.array(motionSample).min(2).max(201),
    })
    .optional(),
})
export type NativeAssembly = z.infer<typeof assembly>
export type NativeInspectionOptions = {
  configurations?: string[]
  motion?: {
    axis: "x" | "y" | "z"
    startMm: number
    endMm: number
    samples: number
    movingInstances: string[]
  }
}

export function parseSolidWorksInspection(stdout: string, file: string): NativeAssembly {
  try {
    const result = assembly.parse(JSON.parse(stdout))
    if (result.path.toUpperCase() !== file.toUpperCase()) throw new Error("cad")
    const instances = new Set(result.components.map((c) => c.instance.normalize("NFKC").toUpperCase()))
    if (instances.size !== result.components.length) throw new Error("cad")
    const names = new Set(result.components.map((c) => c.instance))
    for (const pair of result.clashes) {
      if (pair.first === pair.second || !names.has(pair.first) || !names.has(pair.second)) throw new Error("cad")
    }
    return result
  } catch {
    throw new Error("cad")
  }
}

/** resourceDir must be the host's trusted resources/engineering directory. No target path in argv or logs. */
export async function inspectSolidWorks(
  resourceDir: string,
  file: string,
  options?: NativeInspectionOptions,
): Promise<NativeAssembly> {
  if (process.platform !== "win32" || process.arch !== "x64") throw new Error("unsupported")
  if (!nativeFile(file, ".sldasm") || file.length > 4096 || !win.isAbsolute(resourceDir)) throw new Error("invalid")
  const systemRoot = process.env["SystemRoot"] ?? "C:\\Windows"
  const executable = win.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
  try {
    const { stdout } = await execute(
      executable,
      [
        "-NoProfile",
        "-NoLogo",
        "-NonInteractive",
        "-STA",
        "-ExecutionPolicy",
        "RemoteSigned",
        "-File",
        win.join(resourceDir, "inspect-solidworks.ps1"),
      ],
      {
        cwd: resourceDir,
        env: {
          SystemRoot: systemRoot,
          windir: systemRoot,
          TEMP: process.env["TEMP"],
          TMP: process.env["TMP"],
          PATH: win.join(systemRoot, "System32") + ";" + systemRoot,
          ProgramFiles: process.env["ProgramFiles"],
          ProgramData: process.env["ProgramData"],
          XINGCHAO_SW_TARGET: file,
          XINGCHAO_SW_OPTIONS: options ? JSON.stringify(options) : "",
        },
        windowsHide: true,
        shell: false,
        encoding: "utf8",
        timeout: 90_000,
        maxBuffer: 2 * 1024 * 1024,
      },
    )
    return parseSolidWorksInspection(stdout, file)
  } catch {
    // Child-process exceptions include the full path and command. Never publish them.
    throw new Error("cad")
  }
}
