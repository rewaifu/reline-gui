import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { IconCheck, IconFolderOpen, IconLoader2 } from "@tabler/icons-react"
import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog"
import { Input } from "~/components/ui/input"
import type { SetDepsDirResult } from "~/hooks/useBackend/types"
import { formatBytes } from "~/lib/utils"
import type { DepsDirInfo } from "~/types/backend"

type InstallDirMode = "default" | "custom"

interface DepsInstallDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  depsDir: DepsDirInfo | null
  existingSize: number
  onApplyDir: (target: string | null, clearExisting?: boolean) => Promise<SetDepsDirResult>
  onCheckDepsAt?: (path: string) => Promise<boolean>
}

const OPTION_CLASS =
  "group/radio flex w-full cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-left outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-primary data-checked:bg-primary/5 data-disabled:cursor-not-allowed data-disabled:opacity-50"

const WINDOWS_PATH_PLACEHOLDER = "C:\\deps"
const UNIX_PATH_PLACEHOLDER = "~/deps"

function customPathPlaceholder(defaultPath?: string): string {
  if (defaultPath) {
    const isWindows = /^[a-zA-Z]:[\\/]/.test(defaultPath) || defaultPath.includes("\\")
    return isWindows ? WINDOWS_PATH_PLACEHOLDER : UNIX_PATH_PLACEHOLDER
  }
  return /Windows/i.test(navigator.userAgent) ? WINDOWS_PATH_PLACEHOLDER : UNIX_PATH_PLACEHOLDER
}

export function DepsInstallDialog({ open, onOpenChange, depsDir, existingSize, onApplyDir, onCheckDepsAt }: DepsInstallDialogProps) {
  const { t } = useTranslation()
  const [mode, setMode] = useState<InstallDirMode>("default")
  const [customPath, setCustomPath] = useState("")
  const [applying, setApplying] = useState(false)
  const [pendingTarget, setPendingTarget] = useState<{ target: string | null } | null>(null)
  const [checkingDeps, setCheckingDeps] = useState(false)
  const [depsAtPath, setDepsAtPath] = useState<boolean | null>(null)
  const wasOpenRef = useRef(false)

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const isCustom = depsDir != null && !depsDir.is_default
      setMode(isCustom ? "custom" : "default")
      setCustomPath(isCustom ? depsDir.path : "")
      setApplying(false)
      setPendingTarget(null)
    }
    wasOpenRef.current = open
  }, [open, depsDir])

  const placeholder = customPathPlaceholder(depsDir?.default_path)
  const trimmedCustom = customPath.trim()
  const checkPath = open ? (mode === "custom" ? trimmedCustom : (depsDir?.default_path ?? "")) : ""

  useEffect(() => {
    setDepsAtPath(null)
    if (!checkPath || !onCheckDepsAt) {
      setCheckingDeps(false)
      return
    }
    setCheckingDeps(true)
    let cancelled = false
    const timer = window.setTimeout(() => {
      void onCheckDepsAt(checkPath).then((installed) => {
        if (cancelled) return
        setDepsAtPath(installed)
        setCheckingDeps(false)
      })
    }, 300)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [checkPath, onCheckDepsAt])

  const target = mode === "default" ? null : trimmedCustom
  const canSubmit = !applying && (mode === "default" || trimmedCustom !== "")

  const applyTarget = async (nextTarget: string | null, clearExisting: boolean) => {
    setApplying(true)
    try {
      const result = await onApplyDir(nextTarget, clearExisting)
      if (result === "confirm" && !clearExisting) {
        setPendingTarget({ target: nextTarget })
        return
      }
      if (result === "ok") {
        setPendingTarget(null)
        onOpenChange(false)
      }
    } finally {
      setApplying(false)
    }
  }

  const handleSubmit = () => {
    if (!canSubmit) return
    void applyTarget(target, false)
  }

  const handleBrowse = async () => {
    try {
      const { open: openFolder } = await import("@tauri-apps/plugin-dialog")
      const folder = await openFolder({ directory: true, multiple: false, title: t("backend.depsDir.selectTitle") })
      if (typeof folder === "string") {
        setMode("custom")
        setCustomPath(folder)
      }
    } catch (err) {
      console.error("Folder dialog failed:", err)
    }
  }

  const confirmChange = () => {
    const nextTarget = pendingTarget?.target ?? null
    setPendingTarget(null)
    void applyTarget(nextTarget, true)
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!applying) onOpenChange(next)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="select-none">
            <DialogTitle>{t("backend.depsInstall.title")}</DialogTitle>
            <DialogDescription>{t("backend.depsInstall.desc")}</DialogDescription>
          </DialogHeader>

          <RadioGroup
            value={mode}
            onValueChange={(value) => setMode(value as InstallDirMode)}
            disabled={applying}
            className="flex flex-col gap-2 select-none"
          >
            <Radio.Root value="default" className={OPTION_CLASS}>
              <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-input group-data-[checked]/radio:border-primary">
                <Radio.Indicator className="block size-2 rounded-full bg-primary" />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium">{t("backend.depsInstall.defaultOption")}</span>
                <span className="font-mono text-xs break-all text-muted-foreground">{depsDir?.default_path ?? "…"}</span>
              </span>
            </Radio.Root>

            <Radio.Root value="custom" className={OPTION_CLASS}>
              <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-input group-data-[checked]/radio:border-primary">
                <Radio.Indicator className="block size-2 rounded-full bg-primary" />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium">{t("backend.depsInstall.customOption")}</span>
              </span>
            </Radio.Root>
          </RadioGroup>

          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <Input
                className="h-8 min-w-0 flex-1 font-mono text-xs"
                value={mode === "custom" ? customPath : ""}
                placeholder={placeholder}
                disabled={applying || mode !== "custom"}
                aria-label={t("backend.depsInstall.customOption")}
                onChange={(e) => setCustomPath(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSubmit()
                }}
              />
              <Button
                variant="outline"
                size="icon"
                className="shrink-0"
                disabled={applying || mode !== "custom"}
                onClick={() => void handleBrowse()}
                aria-label={t("backend.depsDir.browse")}
                title={t("backend.depsDir.browse")}
              >
                <IconFolderOpen className="size-4" />
              </Button>
            </div>
            <div className="flex h-4 items-center gap-1.5 text-xs select-none" aria-live="polite">
              {checkPath !== "" ? (
                checkingDeps ? (
                  <>
                    <IconLoader2 className="size-3 animate-spin text-muted-foreground" />
                    <span className="text-muted-foreground">{t("backend.depsInstall.checking")}</span>
                  </>
                ) : depsAtPath === true ? (
                  <>
                    <IconCheck className="size-3.5 text-green-500" />
                    <span className="text-green-500">{t("backend.depsInstall.installed")}</span>
                  </>
                ) : depsAtPath === false ? (
                  <span className="text-muted-foreground">{t("backend.depsInstall.notInstalled")}</span>
                ) : null
              ) : null}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" disabled={applying} onClick={() => onOpenChange(false)}>
              {t("backend.depsInstall.cancel")}
            </Button>
            <Button disabled={!canSubmit} onClick={handleSubmit}>
              {applying ? <IconLoader2 className="animate-spin" /> : null}
              {t("backend.depsInstall.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingTarget !== null}
        onOpenChange={(next) => {
          if (!next) setPendingTarget(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader className="select-none">
            <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
              <IconFolderOpen />
            </AlertDialogMedia>
            <AlertDialogTitle>{t("backend.depsDir.confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              {t("backend.depsDir.confirmDesc", {
                path: depsDir?.path ?? "",
                size: formatBytes(existingSize),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("backend.depsDir.cancel")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmChange}>
              {t("backend.depsDir.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
