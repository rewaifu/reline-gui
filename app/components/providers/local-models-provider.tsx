import { type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { usePreferences } from "~/components/providers/preferences-provider"
import { LocalModelsContext, type LocalModelsContextValue } from "~/context/contexts"
import { useIsTauri } from "~/hooks/useIsTauri"

const MODEL_EXTENSIONS = /\.(pt|pth|safetensors)$/i

export function modelBasename(path: string): string {
  return path
    .replace(/^.*[\\/]/, "")
    .replace(MODEL_EXTENSIONS, "")
    .toLowerCase()
}

export function matchModel(model: string, localModels: string[]): string | undefined {
  if (!model) return undefined
  const target = modelBasename(model)
  return localModels.find((candidate) => modelBasename(candidate) === target)
}

interface ModelsScanState {
  folder: string
  models: string[]
  loading: boolean
  error: boolean
}

export function LocalModelsProvider({ children }: { children: ReactNode }) {
  const isTauri = useIsTauri()
  const { modelsFolder, setModelsFolder } = usePreferences()
  const [scanState, setScanState] = useState<ModelsScanState>({ folder: "", models: [], loading: false, error: false })
  const [nonce, setNonce] = useState(0)

  const rescan = useCallback(() => setNonce((value) => value + 1), [])

  useEffect(() => {
    void nonce

    if (!isTauri || !modelsFolder) return

    let cancelled = false
    setScanState((prev) => ({
      folder: modelsFolder,
      models: prev.folder === modelsFolder ? prev.models : [],
      loading: true,
      error: false,
    }))

    const scan = async () => {
      try {
        const { readDir } = await import("@tauri-apps/plugin-fs")
        const entries = await readDir(modelsFolder)
        const folder = modelsFolder.replace(/\\/g, "/")
        const files = entries.filter((entry) => entry.name && MODEL_EXTENSIONS.test(entry.name)).map((entry) => `${folder}/${entry.name}`)
        if (!cancelled) setScanState({ folder: modelsFolder, models: files, loading: false, error: false })
      } catch (err) {
        console.error("Failed to read models folder:", err)
        if (!cancelled) setScanState({ folder: modelsFolder, models: [], loading: false, error: true })
      }
    }

    void scan()

    return () => {
      cancelled = true
    }
  }, [isTauri, modelsFolder, nonce])

  const active = isTauri && !!modelsFolder
  const scanned = active && scanState.folder === modelsFolder
  const localModels = scanned ? scanState.models : []
  const loading = active && (!scanned || scanState.loading)
  const scanError = scanned && scanState.error

  const value = useMemo<LocalModelsContextValue>(
    () => ({ modelsFolder, setModelsFolder, localModels, loading, scanError, rescan }),
    [modelsFolder, setModelsFolder, localModels, loading, scanError, rescan],
  )

  return <LocalModelsContext.Provider value={value}>{children}</LocalModelsContext.Provider>
}

export function useLocalModels(): LocalModelsContextValue {
  const ctx = useContext(LocalModelsContext)
  if (!ctx) {
    throw new Error("useLocalModels must be used within a LocalModelsProvider")
  }
  return ctx
}
