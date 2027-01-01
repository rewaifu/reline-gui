import { queryOptions } from "@tanstack/react-query"
import { invoke } from "@tauri-apps/api/core"
import { MODELS_URL } from "~/constants"
import { isTauriRuntime } from "~/lib/completion-feedback"
import { loadModelFallback, saveCachedModels, type ModelCatalog } from "~/lib/model-cache"
import type { ModelFile } from "~/types/api"

const MODELS_REQUEST_TIMEOUT_MS = 15_000

async function fetchRemoteModels(): Promise<ModelFile[]> {
  if (isTauriRuntime()) {
    return invoke<ModelFile[]>("list_remote_models")
  }
  const res = await fetch(MODELS_URL, { signal: AbortSignal.timeout(MODELS_REQUEST_TIMEOUT_MS) })
  if (!res.ok) {
    throw new Error(`Failed to fetch models: ${res.status}`)
  }
  const data = (await res.json()) as unknown
  if (!Array.isArray(data)) {
    throw new Error("Invalid models list")
  }
  return data as ModelFile[]
}

async function fetchModelCatalog(): Promise<ModelCatalog> {
  const models = await fetchRemoteModels()
  if (models.length === 0) {
    throw new Error("Empty models list")
  }
  return saveCachedModels(models)
}

export const remoteModelsQueryOptions = queryOptions({
  queryKey: ["remote-models"],
  queryFn: fetchModelCatalog,
  initialData: loadModelFallback,
  initialDataUpdatedAt: () => loadModelFallback().updatedAt ?? 0,
  staleTime: 5 * 60_000,
  retry: 1,
})

export const modelsQueryOptions = queryOptions({
  ...remoteModelsQueryOptions,
  select: (catalog: ModelCatalog) => catalog.models.map((model) => model.name),
})
