import {
  IconAlertTriangle,
  IconArrowRight,
  IconArrowUpCircle,
  IconBrandDiscordFilled,
  IconBrandGithub,
  IconDownload,
  IconExternalLink,
  IconFolder,
  IconLoader2,
  IconPlayerPlay,
  IconPlayerStop,
  IconSettings,
  IconTool,
} from "@tabler/icons-react"
import { Suspense, useContext, useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { useBackendContext } from "~/components/providers/backend-provider"
import { ServerPopover } from "~/components/layout/server-popover"
import { useModelDownloads } from "~/components/providers/model-downloads-provider"
import { usePreferences } from "~/components/providers/preferences-provider"
import { useSettings } from "~/components/providers/settings-provider"
import { useSoundPlaying } from "~/hooks/useSoundPlaying"
import { stopSound } from "~/lib/audio"
import { DocumentationDialog } from "~/components/docs/documentation-dialog.tsx"
import { ModelDownloaderDialog } from "~/components/providers/lazy-dialogs"
import { ReadySignal } from "~/components/providers/ready-signal"
import { useUpdater } from "~/components/providers/updater-provider"
import { type PipelineAlert, usePipelineAlerts } from "~/hooks/usePipelineAlerts"
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover"
import { cn, scrollIntoViewWithOffset } from "~/lib/utils"
import { useActiveNode } from "~/hooks/useActiveNode"
import { UpdateDialog } from "~/components/updates/update-dialog"
import { Button } from "~/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "~/components/ui/dialog"
import { Progress } from "~/components/ui/progress"
import { ScrollArea, ScrollBar } from "~/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { NodesContext, NodesDispatchContext } from "~/context/contexts"
import { NodesActionType } from "~/types/actions"
import { useMediaQuery } from "~/hooks/useMediaQuery"
import { CollabLogo } from "~/svg/collab"
import { NodeType } from "~/types/enums"
import type { FolderWriterNodeOptions } from "~/types/options"

const GRAY = "#6b7280"

function formatDuration(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "—"
  const s = Math.round(seconds)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}m ${rem.toString().padStart(2, "0")}s`
}

export function FooterBar() {
  const { t } = useTranslation()
  const { openSettings, pending: settingsPending, preloadSettings } = useSettings()
  const isDesktop = useMediaQuery("(min-width: 768px)")

  const colab = isDesktop ? t("home-page.collab") : t("home-page.collab").split(" (")[0]

  return (
    <footer className="flex h-10 bg-card rounded-xl ring-1 ring-foreground/10 shadow-panel p-2 md:px-5 mb-3 md:mb-5 mx-3 md:mx-5 justify-around md:justify-between mt-1 md:mt-0">
      <div className="flex flex-row gap-2 items-center">
        <h1 className="hidden md:flex text-sm font-semibold tracking-tight select-none">{t("home-page.use-in")}</h1>
        <a href="https://colab.research.google.com/drive/1-ijaR4Ld_CUkEMb-l2Cbf918TCQOp8D9" target="_blank" rel="noreferrer">
          <Button variant="outline" size="sm">
            <CollabLogo />
            <div />
            {colab}
          </Button>
        </a>
        <a href="https://github.com/rewaifu/reline-gui/releases/latest" target="_blank" className="hidden md:flex" rel="noreferrer">
          <Button variant="outline" size="sm">
            <IconBrandGithub />
            Reline GUI
          </Button>
        </a>
      </div>
      <div className="flex flex-row gap-2 items-center">
        <h1 className="hidden md:flex scroll-m-20 text-sm font-semibold tracking-tight select-none">{t("home-page.need-help")}</h1>
        <DocumentationDialog />
        <a href="https://discord.gg/hEgdaVzTs9" target="_blank" rel="noreferrer">
          <Button variant="outline" size="sm">
            <IconBrandDiscordFilled />
            RawkumaSR
          </Button>
        </a>
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => openSettings("prefs")}
          onPointerEnter={preloadSettings}
          onFocus={preloadSettings}
          disabled={settingsPending}
          aria-busy={settingsPending}
        >
          {settingsPending ? <IconLoader2 className="animate-spin" /> : <IconSettings />}
        </Button>
      </div>
    </footer>
  )
}

export function TauriFooter() {
  const { t } = useTranslation()
  const {
    stage,
    installingDeps,
    canQueue,
    pipelineActive,
    pipelineCompleted,
    progress,
    depsStatus,
    depsReady,
    errorInfo,
    metrics,
    handleStart,
    handleStop,
    handleHardStop,
    handleOpenFolder,
  } = useBackendContext()
  const { openSettings, pending: settingsPending, preloadSettings } = useSettings()
  const { forceStopBackend } = usePreferences()
  const { activeCount, dialogOpen, dialogFilter, dialogPending, openDialog, closeDialog, preloadDialog, markModelDownloaderReady } =
    useModelDownloads()
  const soundPlaying = useSoundPlaying()
  const nodes = useContext(NodesContext)
  const dispatch = useContext(NodesDispatchContext)
  const alerts = usePipelineAlerts(nodes)
  const hasBlockingErrors = alerts.errors.length > 0
  const { setActiveNodeId } = useActiveNode()
  const { status: updateStatus } = useUpdater()
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [errorOpen, setErrorOpen] = useState(false)
  const [updateOpen, setUpdateOpen] = useState(false)
  const [showPercent, setShowPercent] = useState(false)
  const [pendingStart, setPendingStart] = useState(false)
  const [modelsMounted, setModelsMounted] = useState(false)
  const lastStageRef = useRef(stage)

  useEffect(() => {
    if (dialogOpen) setModelsMounted(true)
  }, [dialogOpen])

  useEffect(() => {
    if (pendingStart) {
      if (pipelineActive || stage === "error" || (stage === "idle" && lastStageRef.current !== "idle")) {
        setPendingStart(false)
      }
    }
    lastStageRef.current = stage
  }, [pendingStart, pipelineActive, stage])

  const focusNode = (nodeId: number) => {
    const node = nodes.find((item) => item.id === nodeId)
    if (node?.collapsed) {
      dispatch({
        type: NodesActionType.CHANGE,
        payload: { ...node, collapsed: false },
      })
    }
    setActiveNodeId(nodeId)
    setAlertsOpen(false)
    requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(`[data-node-card-id="${nodeId}"]`)
      if (card) scrollIntoViewWithOffset(card)
    })
  }

  const disableNodes = (nodeIds: number[]) => {
    const ids = new Set(nodeIds)
    for (const node of nodes) {
      if (ids.has(node.id) && node.enabled !== false) {
        dispatch({
          type: NodesActionType.CHANGE,
          payload: { ...node, enabled: false },
        })
      }
    }
  }

  const renderAlertCard = (alert: PipelineAlert, kind: "error" | "warning") => {
    const nodeTypes = alert.nodeTypes ?? [alert.nodeType]
    const targetNodeId = alert.nodeIds?.[0] ?? alert.nodeId
    const disableIds = alert.disableNodeIds
    return (
      <div
        className={cn(
          "group rounded-lg border text-xs transition-colors",
          kind === "error"
            ? "border-destructive/30 bg-destructive/5 hover:bg-destructive/10"
            : "border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/15",
        )}
      >
        <button
          type="button"
          onClick={() => focusNode(targetNodeId)}
          className="flex w-full cursor-pointer items-start gap-2 rounded-lg p-2 text-left"
        >
          <IconAlertTriangle className={cn("mt-0.5 size-3.5 shrink-0", kind === "error" ? "text-destructive" : "text-amber-500")} />
          <span className="min-w-0 flex-1">
            <span className={cn("block font-medium", kind === "error" ? "text-destructive" : "text-amber-600 dark:text-amber-400")}>
              {nodeTypes.map((type) => t(`nodes.node-type-options.${type}`)).join(", ")}
            </span>
            <span className="block">{t(alert.messageKey, alert.params)}</span>
          </span>
          <IconArrowRight
            aria-hidden="true"
            className={cn(
              "mt-0.5 size-3.5 shrink-0 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100",
              kind === "error" ? "text-destructive/70" : "text-amber-500/70",
            )}
          />
        </button>
        {disableIds && disableIds.length > 0 ? (
          <div className="px-2 pb-2">
            <Button
              variant="ghost"
              size="xs"
              className={cn(
                "w-full bg-transparent hover:text-inherit dark:hover:text-inherit",
                kind === "error"
                  ? "border border-destructive/40 hover:border-destructive/70 hover:bg-destructive/20 dark:hover:bg-destructive/20"
                  : "border border-amber-500/40 hover:border-amber-500/70 hover:bg-amber-500/20 dark:hover:bg-amber-500/20",
              )}
              onClick={() => disableNodes(disableIds)}
            >
              <IconTool />
              {t(disableIds.length === 1 ? "backend.alerts.disableNode" : "backend.alerts.disableNodes")}
            </Button>
          </div>
        ) : null}
      </div>
    )
  }

  const depsUnavailable = !depsReady || installingDeps
  const startDisabled = depsUnavailable || !canQueue || hasBlockingErrors
  const playBusy = pendingStart || pipelineActive || stage === "starting"
  const playGreen = { borderColor: "#22c55e", color: "#22c55e", backgroundColor: "rgba(34,197,94,0.1)" }
  const playAmber = { borderColor: "#f59e0b", color: "#f59e0b", backgroundColor: "rgba(245,158,11,0.1)" }
  const grayStyle = { borderColor: GRAY, color: GRAY, backgroundColor: "rgba(107,114,128,0.1)" }
  const stopRed = { borderColor: "#ef4444", color: "#ef4444", backgroundColor: "rgba(239,68,68,0.1)" }
  const stopDisabled = depsUnavailable || (forceStopBackend ? stage === "idle" : !pipelineActive)
  const stopStyle = forceStopBackend ? (stopDisabled ? grayStyle : stopRed) : pipelineActive ? stopRed : grayStyle

  const isError = stage === "error"
  const hasUpdate = updateStatus === "available" || updateStatus === "downloading" || updateStatus === "ready"

  const writer = [...nodes].reverse().find((node) => node.type === NodeType.FOLDER_WRITER)
  const outputPath = (writer?.options as FolderWriterNodeOptions | undefined)?.path

  const metricItems = [
    { label: t("backend.processed"), value: metrics ? `${metrics.processed}/${metrics.total}` : "—" },
    { label: t("backend.lastFileTime"), value: formatDuration(metrics?.lastFileSeconds ?? null) },
    { label: t("backend.eta"), value: formatDuration(metrics?.etaSeconds ?? null) },
  ]

  return (
    <footer className="flex h-14 bg-card rounded-xl ring-1 ring-foreground/10 shadow-panel p-2 px-3 mb-3 md:mb-5 mx-3 md:mx-5 items-center gap-2">
      {playBusy ? (
        <Button size="icon-lg" variant="outline" disabled style={playAmber} className="disabled:opacity-100">
          <IconLoader2 className="animate-spin" />
        </Button>
      ) : (
        <Button
          size="icon-lg"
          variant="outline"
          style={depsUnavailable || hasBlockingErrors ? grayStyle : playGreen}
          onClick={
            startDisabled
              ? undefined
              : () => {
                  setPendingStart(true)
                  void handleStart()
                }
          }
          disabled={startDisabled}
        >
          <IconPlayerPlay />
        </Button>
      )}

      <Button
        size="icon-lg"
        variant="outline"
        style={stopStyle}
        onClick={stopDisabled ? undefined : forceStopBackend ? handleHardStop : handleStop}
        disabled={stopDisabled}
        title={forceStopBackend ? t("backend.forceStop") : t("backend.stop")}
        aria-label={forceStopBackend ? t("backend.forceStop") : t("backend.stop")}
      >
        <IconPlayerStop />
      </Button>

      <div className="flex min-w-0 flex-1 items-center gap-3 pl-1">
        <Progress value={progress} className="w-[200px] shrink-0" indicatorClassName={isError ? "bg-red-500" : "bg-green-500"} />
        <Popover open={alertsOpen} onOpenChange={setAlertsOpen}>
          <PopoverTrigger
            render={
              <Button variant="ghost" size="lg" className="shrink-0 gap-2 px-2" aria-label={t("backend.alerts.title")}>
                <span className="flex items-center gap-1">
                  <IconAlertTriangle className={cn("size-4", alerts.errors.length > 0 ? "text-destructive" : "text-muted-foreground/40")} />
                  <span className={cn("min-w-3 text-xs tabular-nums", alerts.errors.length > 0 ? "text-destructive" : "text-muted-foreground/60")}>
                    {alerts.errors.length}
                  </span>
                </span>
                <span className="flex items-center gap-1">
                  <IconAlertTriangle className={cn("size-4", alerts.warnings.length > 0 ? "text-amber-500" : "text-muted-foreground/40")} />
                  <span className={cn("min-w-3 text-xs tabular-nums", alerts.warnings.length > 0 ? "text-amber-500" : "text-muted-foreground/60")}>
                    {alerts.warnings.length}
                  </span>
                </span>
              </Button>
            }
          />
          <PopoverContent align="start" side="top" sideOffset={10} className="w-96 select-none">
            <ScrollArea className="max-h-72 w-full overflow-hidden [&_[data-slot=scroll-area-viewport]]:max-h-72">
              <div className="flex flex-col gap-3 pr-3">
                {alerts.errors.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <h3 className="text-xs font-medium uppercase tracking-wide text-destructive">{t("backend.alerts.errors")}</h3>
                    <ul className="flex flex-col gap-1.5">
                      {alerts.errors.map((alert) => (
                        <li key={`${alert.nodeId}-${alert.messageKey}`}>{renderAlertCard(alert, "error")}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {alerts.warnings.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <h3 className="text-xs font-medium uppercase tracking-wide text-amber-500">{t("backend.alerts.warnings")}</h3>
                    <ul className="flex flex-col gap-1.5">
                      {alerts.warnings.map((alert) => (
                        <li key={`${alert.nodeId}-${alert.messageKey}`}>{renderAlertCard(alert, "warning")}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {alerts.errors.length === 0 && alerts.warnings.length === 0 && (
                  <p className="text-xs text-muted-foreground">{t("backend.alerts.empty")}</p>
                )}
              </div>
              <ScrollBar className="mr-1 my-2" />
            </ScrollArea>
          </PopoverContent>
        </Popover>
        {depsStatus != null && !depsReady && !installingDeps ? (
          <Button
            variant="link"
            size="xs"
            className="shrink-0 whitespace-nowrap text-white hover:text-white/80"
            onClick={() => openSettings("deps")}
            onPointerEnter={preloadSettings}
            onFocus={preloadSettings}
            disabled={settingsPending}
          >
            {t("backend.installDepsHint")}
            {settingsPending ? <IconLoader2 className="size-3.5 animate-spin" /> : <IconExternalLink className="size-3.5" />}
          </Button>
        ) : null}
        {pipelineActive && metrics != null ? (
          showPercent ? (
            <button
              type="button"
              onClick={() => setShowPercent(false)}
              className="shrink-0 text-xs text-muted-foreground tabular-nums transition-colors hover:text-foreground"
            >
              {Math.round(progress)}%
            </button>
          ) : (
            <button type="button" onClick={() => setShowPercent(true)} className="flex shrink-0 items-center gap-3 text-xs">
              {metricItems.map((item) => (
                <span key={item.label} className="flex flex-col items-center leading-tight">
                  <span className="text-muted-foreground">{item.label}</span>
                  <span className="tabular-nums">{item.value}</span>
                </span>
              ))}
            </button>
          )
        ) : null}
        {errorInfo ? (
          <Button variant="link" size="xs" className="shrink-0 text-red-500" onClick={() => setErrorOpen(true)}>
            {t("backend.error")}
          </Button>
        ) : null}
        {pipelineCompleted && outputPath ? (
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => handleOpenFolder(outputPath)}>
            <IconFolder />
            {t("backend.openInExplorer")}
          </Button>
        ) : null}
        {soundPlaying ? (
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => stopSound()}>
            <IconPlayerStop />
            {t("backend.stopSound")}
          </Button>
        ) : null}
      </div>

      <DocumentationDialog tauriVer />

      <ServerPopover />

      {hasUpdate ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                size="icon-lg"
                variant="outline"
                className="relative shrink-0"
                onClick={() => setUpdateOpen(true)}
                aria-label={t("backend.updates.title")}
              >
                {updateStatus === "downloading" ? <IconLoader2 className="animate-spin" /> : <IconArrowUpCircle />}
                <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-primary" />
              </Button>
            }
          />
          <TooltipContent>{t("backend.updates.title")}</TooltipContent>
        </Tooltip>
      ) : null}

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              size="icon-lg"
              variant="outline"
              className="relative shrink-0"
              onClick={() => openDialog()}
              onPointerEnter={preloadDialog}
              onFocus={preloadDialog}
              aria-label={t("backend.models.title")}
              aria-busy={dialogPending}
            >
              {activeCount > 0 || dialogPending ? <IconLoader2 className="animate-spin" /> : <IconDownload />}
              {activeCount > 0 ? (
                <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground">
                  {activeCount}
                </span>
              ) : null}
            </Button>
          }
        />
        <TooltipContent>{t("backend.models.title")}</TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              size="icon-lg"
              variant="outline"
              className="shrink-0"
              onClick={() => openSettings("deps")}
              onPointerEnter={preloadSettings}
              onFocus={preloadSettings}
              disabled={settingsPending}
              aria-label={t("backend.settings")}
              aria-busy={settingsPending}
            >
              {settingsPending ? <IconLoader2 className="animate-spin" /> : <IconSettings />}
            </Button>
          }
        />
        <TooltipContent>{t("backend.settings")}</TooltipContent>
      </Tooltip>

      {modelsMounted && (
        <Suspense fallback={null}>
          <ModelDownloaderDialog
            open={dialogOpen}
            onOpenChange={(next) => {
              if (!next) closeDialog()
            }}
            initialFilter={dialogFilter}
          />
          <ReadySignal onReady={markModelDownloaderReady} />
        </Suspense>
      )}

      <UpdateDialog open={updateOpen} onOpenChange={setUpdateOpen} />

      <Dialog open={errorOpen} onOpenChange={setErrorOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("backend.errorDetails")}</DialogTitle>
          </DialogHeader>
          <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{errorInfo?.detail}</p>
        </DialogContent>
      </Dialog>
    </footer>
  )
}
