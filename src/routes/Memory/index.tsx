import type { MemoryLayer, MemoryRecord, MemoryVersion } from "@/domain/xingchao/memory.ts"

import * as React from "react"
import { useMemoryService } from "@/components/AppContext"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const layers: Array<{ id: MemoryLayer; label: string }> = [
  { id: "identity", label: "身份与偏好" },
  { id: "project", label: "项目上下文" },
  { id: "episodic", label: "经历记录" },
  { id: "semantic", label: "可复用知识" },
  { id: "procedural", label: "方法与流程" },
]

const empty = { layer: "project" as MemoryLayer, title: "", content: "", tags: "", source: "" }

export function MemoryRoute() {
  const service = useMemoryService()
  const [records, setRecords] = React.useState<MemoryRecord[]>([])
  const [selected, setSelected] = React.useState<MemoryRecord | null>(null)
  const [history, setHistory] = React.useState<MemoryVersion[]>([])
  const [draft, setDraft] = React.useState(empty)
  const [showDeleted, setShowDeleted] = React.useState(false)
  const [notice, setNotice] = React.useState<string | null>(null)

  const refresh = React.useCallback(async () => {
    const next = await service.invoke("list")
    setRecords(next)
    if (selected) setSelected(next.find((item: MemoryRecord) => item.id === selected.id) ?? null)
  }, [service, selected])

  React.useEffect(() => {
    void refresh()
    return service.serverEvents.on("memoryChanged", () => void refresh())
  }, [refresh, service])
  React.useEffect(() => {
    if (!selected) {
      setHistory([])
      return
    }
    void service.invoke("history", selected.id).then(setHistory, () => setHistory([]))
  }, [selected, service])

  const visible = records.filter((item) => showDeleted || item.status !== "deleted")
  const begin = (record?: MemoryRecord) => {
    setSelected(record ?? null)
    setDraft(
      record
        ? {
            layer: record.layer,
            title: record.title,
            content: record.content,
            tags: record.tags.join(", "),
            source: record.source ?? "",
          }
        : empty,
    )
    setNotice(null)
  }
  const save = async () => {
    if (!draft.title.trim() || !draft.content.trim()) return
    const result = await service.invoke("upsert", {
      ...(selected ? { id: selected.id, expectedRevision: selected.revision } : {}),
      layer: draft.layer,
      title: draft.title,
      content: draft.content,
      tags: draft.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      source: draft.source,
    })
    setNotice(result.status === "conflict" ? "检测到版本冲突，已保留为独立分支。" : "记忆已保存。")
    setSelected(result.record)
    await refresh()
  }
  const remove = async () => {
    if (!selected || selected.status === "deleted") return
    await service.invoke("remove", selected.id, selected.revision)
    setNotice("记忆已删除，历史版本仍保留。")
    await refresh()
  }

  return (
    <main className="mx-auto flex h-full min-h-0 max-w-6xl flex-col gap-4 overflow-auto p-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <p className="text-xs tracking-[0.18em] text-muted-foreground uppercase">Long-term memory</p>
          <h1 className="text-2xl font-semibold">长期记忆台账</h1>
          <p className="text-sm text-muted-foreground">
            五层记忆可查看、可编辑、可删除。版本冲突会生成分支并保留旧记录。
          </p>
        </div>
        <Button type="button" variant="outline" onClick={() => setShowDeleted((value) => !value)}>
          {showDeleted ? "隐藏已删除" : "显示已删除"}
        </Button>
        <Button type="button" onClick={() => begin()}>
          新增记忆
        </Button>
      </header>
      {notice && (
        <p className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm" role="status">
          {notice}
        </p>
      )}
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(18rem,0.8fr)_minmax(24rem,1.2fr)]">
        <section className="min-h-0 overflow-auto rounded-xl border border-border bg-card/60 p-3">
          <div className="mb-3 flex flex-wrap gap-2">
            {layers.map((layer) => (
              <span key={layer.id} className="rounded-full bg-muted px-2 py-1 text-xs">
                {layer.label}
              </span>
            ))}
          </div>
          <div className="space-y-2">
            {visible.map((record) => (
              <button
                key={record.id}
                type="button"
                onClick={() => begin(record)}
                className={`w-full rounded-lg border p-3 text-left transition hover:bg-muted/60 ${selected?.id === record.id ? "border-primary" : "border-border"}`}
              >
                <div className="flex items-center gap-2">
                  <strong className="truncate">{record.title}</strong>
                  <span className="ml-auto text-xs text-muted-foreground">v{record.revision}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{record.content}</p>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  {layers.find((layer) => layer.id === record.layer)?.label} · {record.status}
                </p>
              </button>
            ))}
            {!visible.length && <p className="px-3 py-10 text-center text-sm text-muted-foreground">暂无记忆记录</p>}
          </div>
        </section>
        <section className="rounded-xl border border-border bg-card/60 p-4">
          <div className="mb-4 flex items-center gap-2">
            <h2 className="text-lg font-medium">{selected ? "编辑记忆" : "新记忆"}</h2>
            {selected && (
              <span className="text-xs text-muted-foreground">
                {selected.status} · revision {selected.revision}
              </span>
            )}
          </div>
          <div className="space-y-3">
            <label className="block text-sm">
              层级
              <select
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2"
                value={draft.layer}
                onChange={(event) => setDraft((current) => ({ ...current, layer: event.target.value as MemoryLayer }))}
              >
                {layers.map((layer) => (
                  <option key={layer.id} value={layer.id}>
                    {layer.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              标题
              <Input
                value={draft.title}
                onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
              />
            </label>
            <label className="block text-sm">
              内容
              <textarea
                className="mt-1 min-h-40 w-full rounded-md border border-input bg-background px-3 py-2"
                value={draft.content}
                onChange={(event) => setDraft((current) => ({ ...current, content: event.target.value }))}
              />
            </label>
            <label className="block text-sm">
              标签
              <Input
                value={draft.tags}
                onChange={(event) => setDraft((current) => ({ ...current, tags: event.target.value }))}
                placeholder="用逗号分隔"
              />
            </label>
            <label className="block text-sm">
              来源
              <Input
                value={draft.source}
                onChange={(event) => setDraft((current) => ({ ...current, source: event.target.value }))}
              />
            </label>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button type="button" onClick={() => void save()} disabled={!draft.title.trim() || !draft.content.trim()}>
              保存版本
            </Button>
            {selected && selected.status !== "deleted" && (
              <Button type="button" variant="destructive" onClick={() => void remove()}>
                删除并保留历史
              </Button>
            )}
            {selected && (
              <Button type="button" variant="outline" onClick={() => begin()}>
                新建分支
              </Button>
            )}
          </div>
          {selected && (
            <details className="mt-5 rounded-md border border-border/70 p-3">
              <summary className="cursor-pointer text-sm font-medium">查看版本历史 · {history.length} 条</summary>
              <ol className="mt-3 space-y-2 text-xs text-muted-foreground">
                {history.map((item) => (
                  <li key={item.id} className="rounded border border-border/60 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        v{item.revision} · {item.action}
                      </span>
                      <span>{new Date(item.at).toLocaleString("zh-CN", { hour12: false })}</span>
                    </div>
                    <p className="mt-1 text-foreground">{item.title}</p>
                  </li>
                ))}
              </ol>
            </details>
          )}
        </section>
      </div>
    </main>
  )
}
