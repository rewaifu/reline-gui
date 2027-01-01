import { invoke } from "@tauri-apps/api/core"
import { useCallback } from "react"
import { toast } from "sonner"
import type { CleanupInfo, DepsDirInfo, DepsStatus, LogEntry } from "~/types/backend"
import type { BackendState } from "./state"
import { PipelineCancelledError, type SetDepsDirResult } from "./types"

export function useBackendActions(state: BackendState) {
  const {
    setStage,
    setPort,
    setPipelineActive,
    setPipelineCompleted,
    setRunState,
    setErrorInfo,
    setMetrics,
    setLogs,
    setUvProgress,
    setDepsStatus,
    setVersions,
    setCleanupSize,
    setDepsDir,
    pendingRunRef,
    activeRunRef,
    stoppingRef,
    socketReadyRef,
    invokeInitialize,
    handleCheckDepsSilent,
  } = state

  const handleStartServer = useCallback(async () => {
    setLogs([])
    setPipelineCompleted(false)
    pendingRunRef.current = null
    setRunState("idle")
    try {
      await invokeInitialize()
    } catch (err) {
      toast.error(String(err))
    }
  }, [setLogs, setPipelineCompleted, pendingRunRef, setRunState, invokeInitialize])

  const resetBackend = useCallback(() => {
    setStage("idle")
    setPort(null)
    setPipelineActive(false)
    setMetrics(null)
    setErrorInfo(null)
    const run = activeRunRef.current
    const pending = pendingRunRef.current
    activeRunRef.current = null
    pendingRunRef.current = null
    stoppingRef.current = false
    socketReadyRef.current = false
    setRunState("idle")
    run?.reject?.(new PipelineCancelledError())
    pending?.reject?.(new PipelineCancelledError())
  }, [setStage, setPort, setPipelineActive, setMetrics, setErrorInfo, pendingRunRef, activeRunRef, stoppingRef, socketReadyRef, setRunState])

  const handleStopServer = useCallback(() => {
    invoke("stop_backend").catch(() => {})
    resetBackend()
  }, [resetBackend])

  // Force-stops the backend: kills the whole process tree immediately, aborting any
  // running pipeline without waiting for cooperative cancellation.
  const handleHardStop = useCallback(() => {
    invoke("hard_stop_backend").catch(() => {})
    resetBackend()
  }, [resetBackend])

  const handleCheckPortFree = useCallback(async (port: number) => {
    return invoke<boolean>("check_port_free", { port })
  }, [])

  const handleOpenFolder = useCallback(async (path: string) => {
    try {
      await invoke("open_folder", { path })
    } catch (err) {
      toast.error(String(err))
    }
  }, [])

  const handleInstallDeps = useCallback(
    async (full: boolean) => {
      try {
        setLogs([])
        setUvProgress(null)
        await invoke("install_deps", { full })
        await handleCheckDepsSilent()
      } catch (err) {
        toast.error(String(err))
      }
    },
    [setLogs, setUvProgress, handleCheckDepsSilent],
  )

  const handleCleanupDeps = useCallback(async (): Promise<boolean> => {
    try {
      await invoke("cleanup_deps")
      try {
        const deps = await invoke<DepsStatus>("check_deps")
        setDepsStatus(deps)
      } catch {
        // ignore
      }
      try {
        const size = await invoke<CleanupInfo>("get_cleanup_size")
        setCleanupSize(size)
      } catch {
        setCleanupSize(null)
      }
      setVersions(null)
      return true
    } catch (err) {
      toast.error(String(err))
      return false
    }
  }, [setDepsStatus, setVersions, setCleanupSize])

  const handleSetDepsDir = useCallback(
    async (path: string | null, clearExisting = false): Promise<SetDepsDirResult> => {
      try {
        const info = await invoke<DepsDirInfo>("set_deps_dir", { baseDir: path, clearExisting })
        setDepsDir(info)
        await handleCheckDepsSilent()
        return "ok"
      } catch (err) {
        if (String(err) === "deps_exist") return "confirm"
        toast.error(String(err))
        return "error"
      }
    },
    [setDepsDir, handleCheckDepsSilent],
  )

  const handleCheckDepsAt = useCallback(async (path: string): Promise<boolean> => {
    try {
      return await invoke<boolean>("check_deps_at", { baseDir: path })
    } catch {
      return false
    }
  }, [])

  const handleGetLogs = useCallback(async () => {
    try {
      const entries = await invoke<LogEntry[]>("get_logs")
      setLogs(entries)
    } catch {
      // ignore
    }
  }, [setLogs])

  const handleClearLogs = useCallback(async () => {
    try {
      await invoke("clear_logs")
      setLogs([])
    } catch {
      setLogs([])
    }
  }, [setLogs])

  return {
    handleStartServer,
    handleStopServer,
    handleHardStop,
    handleCheckPortFree,
    handleOpenFolder,
    handleInstallDeps,
    handleCleanupDeps,
    handleSetDepsDir,
    handleCheckDepsAt,
    handleGetLogs,
    handleClearLogs,
  }
}

export type BackendActions = ReturnType<typeof useBackendActions>
