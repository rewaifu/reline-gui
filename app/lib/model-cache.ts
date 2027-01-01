import modelsSeed from "~/data/models-seed.json"
import type { ModelFile } from "~/types/api"

const MODELS_CACHE_KEY = "models-cache"
const MODELS_CACHE_VERSION = 1

export type ModelCatalogSource = "remote" | "cache" | "seed"

export interface ModelCatalog {
  models: ModelFile[]
  source: ModelCatalogSource
  updatedAt: number | null
}

interface StoredModelCache {
  version: number
  updatedAt: number
  models: ModelFile[]
}

function isModelFile(value: unknown): value is ModelFile {
  if (!value || typeof value !== "object") return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.filename === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.ext === "string" &&
    typeof candidate.url === "string" &&
    (candidate.size === undefined || typeof candidate.size === "number") &&
    (candidate.uploaded === undefined || typeof candidate.uploaded === "string")
  )
}

function parseModels(value: unknown): ModelFile[] {
  if (!Array.isArray(value)) return []
  return value.filter(isModelFile)
}

export const SEED_MODELS: ModelFile[] = parseModels(modelsSeed)

export function loadCachedModels(): ModelCatalog | null {
  try {
    if (typeof localStorage === "undefined") return null
    const raw = localStorage.getItem(MODELS_CACHE_KEY)
    if (!raw) return null
    const stored = JSON.parse(raw) as Partial<StoredModelCache> | null
    if (!stored || stored.version !== MODELS_CACHE_VERSION || typeof stored.updatedAt !== "number") return null
    const models = parseModels(stored.models)
    if (models.length === 0) return null
    return { models, source: "cache", updatedAt: stored.updatedAt }
  } catch {
    return null
  }
}

export function saveCachedModels(models: ModelFile[]): ModelCatalog {
  const updatedAt = Date.now()
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(MODELS_CACHE_KEY, JSON.stringify({ version: MODELS_CACHE_VERSION, updatedAt, models } satisfies StoredModelCache))
    }
  } catch {
    // ignore storage quota / private mode errors
  }
  return { models, source: "remote", updatedAt }
}

export function loadModelFallback(): ModelCatalog {
  return loadCachedModels() ?? { models: SEED_MODELS, source: "seed", updatedAt: null }
}
