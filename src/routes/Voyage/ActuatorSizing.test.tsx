// @vitest-environment happy-dom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"
import { ActuatorSizing } from "./ActuatorSizing.tsx"

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: ReturnType<typeof createRoot>
afterEach(() => {
  act(() => root.unmount())
  document.body.replaceChildren()
})
function mount(hasDraft = false) {
  const onDraft = vi.fn()
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() => root.render(<ActuatorSizing onDraft={onDraft} hasDraft={hasDraft} />))
  const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text)!
  const update = (index: number, value: string) => {
    const input = host.querySelectorAll("input")[index]
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
      input.dispatchEvent(new Event("input", { bubbles: true }))
      input.dispatchEvent(new Event("focusout", { bubbles: true }))
    })
    return input
  }
  return { host, onDraft, button, update }
}

it("opens as an empty disclosure and never writes or overwrites a prior mission without explicit action", () => {
  const { host, onDraft, button } = mount(true)
  expect(host.querySelector("details")!.open).toBe(false)
  expect(host.querySelector("summary")!.textContent).toBe("丝杠执行器选型初算")
  expect(host.querySelectorAll('[aria-invalid="true"]')).toHaveLength(0)
  act(() => button("填入演练示例").click())
  expect(host.textContent).toContain("无交集")
  expect(button("起草传动复核任务").disabled).toBe(true)
  expect(onDraft).not.toHaveBeenCalled()
})

it("removes invalid results, wires error feedback and keeps example provenance after edits", () => {
  const { host, onDraft, button, update } = mount()
  act(() => button("填入演练示例").click())
  expect(host.textContent).toContain("351.8584")
  const screw = update(5, "110")
  expect(screw.getAttribute("aria-invalid")).toBe("true")
  expect(document.getElementById(screw.getAttribute("aria-describedby")!)?.textContent).toContain("100%")
  expect(host.textContent).not.toContain("351.8584")
  expect(button("起草传动复核任务").disabled).toBe(true)
  update(5, "38")
  expect(screw.getAttribute("aria-invalid")).toBe("false")
  act(() => button("起草传动复核任务").click())
  expect(onDraft).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("演练"))
  expect(onDraft.mock.calls[0][0]).toContain("38%")
  act(() => button("清空初算").click())
  expect(host.querySelectorAll("input")[5].value).toBe("")
  expect(button("起草传动复核任务").disabled).toBe(true)
})
