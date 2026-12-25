import { useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import anser from "anser"
import { toast } from "sonner"
import { IconAlertTriangle, IconCheck, IconFolderOpen, IconLoader2, IconRefresh, IconTerminal2, IconTrash, IconX } from "@tabler/icons-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Progress } from "~/components/ui/progress"
import { Separator } from "~/components/ui/separator"
import type { SetDepsDirResult } from "~/hooks/useBackend/types"
import { formatBytes } from "~/lib/utils"
import type { CleanupInfo, DepsDirInfo, DepsStatus, DepsVersions, LogEntry, UvProgress } from "~/types/backend"

interface DepsTabProps {
  depsStatus: DepsStatus | null
  versions: DepsVersions | null
  installingDeps: boolean
  statusMessage: string
  logs: LogEntry[]
  uvProgress: UvProgress | null
  onInstall?: (full: boolean) => Promise<void>
  cleanupSize?: CleanupInfo | null
  onCleanup?: () => Promise<boolean>
  depsDir?: DepsDirInfo | null
  onSetDepsDir?: (path: string | null, clearExisting?: boolean) => Promise<SetDepsDirResult>
}

interface DepsDirFieldProps {
  depsDir: DepsDirInfo | null
  disabled: boolean
  onApply: (target: string | null, clearExisting?: boolean) => Promise<SetDepsDirResult>
}

function DepsDirField({ depsDir, disabled, onApply }: DepsDirFieldProps) {
  const { t } = useTranslation()
  const [local, setLocal] = useState(depsDir?.path ?? "")

  useEffect(() => {
    setLocal(depsDir?.path ?? "")
  }, [depsDir?.path])

  const apply = async (target: string | null, clearExisting = false) => {
    const result = await onApply(target, clearExisting)
    if (result !== "ok") setLocal(depsDir?.path ?? "")
  }

  const commit = () => {
    if (!depsDir) return
    const trimmed = local.trim()
    const target = trimmed === "" ? null : trimmed
    if ((target ?? depsDir.default_path) === depsDir.path) {
      setLocal(depsDir.path)
      return
    }
    void apply(target)
  }

  const handleBrowse = async () => {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog")
      const folder = await open({ directory: true, multiple: false, title: t("backend.depsDir.selectTitle") })
      if (typeof folder === "string") void apply(folder)
    } catch (err) {
      console.error("Folder dialog failed:", err)
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="deps-dir" className="text-xs font-medium text-muted-foreground">
        {t("backend.depsDir.label")}
      </label>
      <div className="flex items-center gap-1.5">
        <Input
          id="deps-dir"
          className="h-8 min-w-0 flex-1 font-mono text-xs"
          value={local}
          placeholder={depsDir?.default_path ?? ""}
          disabled={disabled || !depsDir}
          onChange={(e) => setLocal(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit()
          }}
        />
        <Button
          variant="outline"
          size="icon-sm"
          className="shrink-0"
          disabled={disabled || !depsDir}
          onClick={() => void handleBrowse()}
          aria-label={t("backend.depsDir.browse")}
          title={t("backend.depsDir.browse")}
        >
          <IconFolderOpen className="size-4" />
        </Button>
        {depsDir && !depsDir.is_default && (
          <Button
            variant="outline"
            size="icon-sm"
            className="shrink-0"
            disabled={disabled}
            onClick={() => void apply(null)}
            aria-label={t("backend.depsDir.reset")}
            title={t("backend.depsDir.reset")}
          >
            <IconRefresh className="size-4" />
          </Button>
        )}
      </div>
      <p className="text-[11px] leading-tight text-muted-foreground">{t("backend.depsDir.desc")}</p>
    </div>
  )
}

function AnsiLine({ text }: { text: string }) {
  const cleanText = useMemo(() => text.replace(/\r/g, ""), [text])
  const html = useMemo(() => anser.ansiToHtml(cleanText), [cleanText])

  return <span dangerouslySetInnerHTML={{ __html: html }} />
}

export function DepsTab({
  depsStatus,
  versions,
  installingDeps,
  statusMessage,
  logs,
  uvProgress,
  onInstall,
  cleanupSize,
  onCleanup,
  depsDir,
  onSetDepsDir,
}: DepsTabProps) {
  const { t } = useTranslation()
  const logsContainerRef = useRef<HTMLDivElement>(null)
  const [cleanupOpen, setCleanupOpen] = useState(false)
  const [cleaning, setCleaning] = useState(false)
  const [changingDir, setChangingDir] = useState(false)
  const [pendingDir, setPendingDir] = useState<{ target: string | null } | null>(null)

  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight
    }
  }, [logs])

  const depsInstalled = depsStatus?.deps_installed === true && depsStatus.repo_cloned && depsStatus.venv_created && depsStatus.uv_installed
  const hasAnyDeps = depsStatus != null
  const uvPercentage = uvProgress && uvProgress.total > 0 ? Math.round((uvProgress.current / uvProgress.total) * 100) : 0

  const statusItems = [
    { key: "uv", label: t("backend.depsStatus.uv"), ok: depsStatus?.uv_installed ?? false },
    { key: "repo", label: t("backend.depsStatus.repo"), ok: depsStatus?.repo_cloned ?? false },
    { key: "venv", label: t("backend.depsStatus.venv"), ok: depsStatus?.venv_created ?? false },
    { key: "deps", label: t("backend.depsStatus.deps"), ok: depsStatus?.deps_installed ?? false },
  ] as const

  const handleInstall = () => {
    void onInstall?.(!depsInstalled)
  }

  const handleCleanup = async () => {
    setCleanupOpen(false)
    setCleaning(true)
    try {
      const ok = await onCleanup?.()
      if (ok !== false) toast.success(t("backend.cleanup.success"))
    } finally {
      setCleaning(false)
    }
  }

  const applyDepsDir = async (target: string | null, clearExisting = false): Promise<SetDepsDirResult> => {
    if (!onSetDepsDir) return "error"
    setChangingDir(true)
    try {
      const result = await onSetDepsDir(target, clearExisting)
      if (result === "confirm") {
        setPendingDir({ target })
      } else if (result === "ok") {
        toast.success(t("backend.depsDir.changed"))
      }
      return result
    } finally {
      setChangingDir(false)
    }
  }

  const confirmDepsDir = () => {
    const target = pendingDir?.target ?? null
    setPendingDir(null)
    void applyDepsDir(target, true)
  }

  const showCleanup = onCleanup != null && (cleanupSize?.total_bytes ?? 0) > 0

  return (
    <>
      <div className="grid grid-cols-2 grid-rows-1 gap-5 flex-1 min-h-0">
        {/* Left column: deps, versions, install */}
        <div className="flex flex-col gap-3 min-h-0 overflow-hidden">
          <DepsDirField depsDir={depsDir ?? null} disabled={installingDeps || cleaning || changingDir} onApply={applyDepsDir} />

          <Separator />

          {/* Status Items */}
          <div className="space-y-1.5">
            {statusItems.map((item) => (
              <div key={item.key} className="flex items-center gap-2 text-sm">
                {item.ok ? <IconCheck className="size-4 text-green-500 shrink-0" /> : <IconX className="size-4 text-red-500 shrink-0" />}
                <span className={item.ok ? "text-foreground" : "text-muted-foreground"}>{item.label}</span>
              </div>
            ))}
          </div>

          {/* Warning */}
          {hasAnyDeps && !depsStatus.has_nvidia_gpu && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-600 dark:text-amber-400">
              <IconAlertTriangle className="size-3.5 shrink-0 mt-0.5" />
              <span>{t("backend.noNvidiaGpu")}</span>
            </div>
          )}

          <div className="mt-auto flex flex-col gap-3">
            {/* Versions */}
            {versions && (versions.torch_version || versions.resselt_version || versions.reline_version) && (
              <div className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">{t("backend.versions")}</span>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
                  {versions.torch_version && (
                    <>
                      <span className="text-muted-foreground">Torch:</span>
                      <span className="font-mono">
                        {versions.torch_version}
                        {versions.torch_cuda ? (
                          <span className="ml-1 text-green-500">{t("backend.torchCuda")}</span>
                        ) : (
                          <span className="ml-1 text-red-500">{t("backend.torchCudaFail")}</span>
                        )}
                      </span>
                    </>
                  )}
                  {versions.resselt_version && (
                    <>
                      <span className="text-muted-foreground">resselt:</span>
                      <span className="font-mono">{versions.resselt_version}</span>
                    </>
                  )}
                  {versions.reline_version && (
                    <>
                      <span className="text-muted-foreground">reline:</span>
                      <span className="font-mono">{versions.reline_version}</span>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Button */}
            <div className="space-y-1.5">
              <Button variant={depsInstalled ? "outline" : "default"} className="w-full" disabled={installingDeps} onClick={handleInstall}>
                {installingDeps ? <IconLoader2 className="animate-spin" /> : depsInstalled ? t("backend.updateLibs") : t("backend.installDeps")}
              </Button>
              <p className="text-[11px] text-muted-foreground leading-tight">
                {depsInstalled ? t("backend.updateLibsDesc") : t("backend.installDepsDesc")}
              </p>
            </div>

            {/* Progress message */}
            {installingDeps ? (
              <div className="min-h-16 space-y-1.5 rounded-lg border p-2.5">
                {uvProgress && uvProgress.total > 0 ? (
                  <>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="capitalize">{t(`backend.progress.${uvProgress.stage}`, { defaultValue: uvProgress.stage })}</span>
                      <span className="tabular-nums">
                        {uvProgress.current} / {uvProgress.total} ({uvPercentage}%)
                      </span>
                    </div>
                    <Progress value={uvPercentage} className="w-full" />
                    <p className="text-[10px] font-mono text-muted-foreground truncate">{uvProgress.raw_message}</p>
                  </>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <IconLoader2 className="size-3.5 animate-spin shrink-0" />
                    <span className="truncate">{statusMessage || t("backend.installing")}</span>
                  </div>
                )}
              </div>
            ) : null}

            {/* Danger zone: remove dependency folders */}
            {showCleanup && (
              <div className="space-y-1.5 rounded-lg border border-destructive/30 bg-destructive/5 p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-destructive">
                  <IconAlertTriangle className="size-3.5 shrink-0" />
                  {t("backend.cleanup.title")}
                </div>
                <Button variant="destructive" className="w-full" disabled={installingDeps || cleaning} onClick={() => setCleanupOpen(true)}>
                  {cleaning ? <IconLoader2 className="animate-spin" /> : <IconTrash className="size-4" />}
                  {cleaning ? t("backend.cleanup.removing") : t("backend.cleanup.button", { size: formatBytes(cleanupSize?.total_bytes ?? 0) })}
                </Button>
                <p className="text-[11px] text-muted-foreground leading-tight">{t("backend.cleanup.desc")}</p>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Logs */}
        <div className="flex flex-col min-h-0">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
              <IconTerminal2 className="size-3.5" />
              {t("backend.viewLogs")}
            </span>
          </div>
          <div ref={logsContainerRef} className="flex-1 min-h-0 overflow-y-auto rounded-md border bg-zinc-900 text-zinc-200 p-2">
            {logs.length === 0 ? (
              <p className="text-xs text-zinc-500">{t("backend.noLogs")}</p>
            ) : (
              <pre className="text-xs font-mono whitespace-pre-wrap break-all leading-relaxed">
                {logs.map((entry, i) => (
                  <div key={i}>
                    <span className="text-zinc-500 select-none">[{entry.timestamp}]</span> <AnsiLine text={entry.message} />
                  </div>
                ))}
              </pre>
            )}
          </div>
        </div>
      </div>

      <AlertDialog open={pendingDir !== null} onOpenChange={(open) => !open && setPendingDir(null)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
              <IconFolderOpen />
            </AlertDialogMedia>
            <AlertDialogTitle>{t("backend.depsDir.confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              {t("backend.depsDir.confirmDesc", {
                path: depsDir?.path ?? "",
                size: formatBytes(cleanupSize?.total_bytes ?? 0),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("backend.depsDir.cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDepsDir}>
              {t("backend.depsDir.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={cleanupOpen} onOpenChange={setCleanupOpen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
              <IconTrash />
            </AlertDialogMedia>
            <AlertDialogTitle>{t("backend.cleanup.confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              {t("backend.cleanup.confirmDesc", { size: formatBytes(cleanupSize?.total_bytes ?? 0) })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("backend.cleanup.cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void handleCleanup()}>
              {t("backend.cleanup.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
