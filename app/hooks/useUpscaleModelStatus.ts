import { useMemo } from "react"
import { matchModel, useLocalModels } from "~/components/providers/local-models-provider"
import { useIsTauri } from "~/hooks/useIsTauri"
import { usePathsExist } from "~/hooks/usePathsExist"
import type { UpscaleNodeOptions } from "~/types/options"

export type UpscaleModelError = "model-not-found" | "model-path-not-found" | "models-folder-error" | "models-folder-not-selected" | null

interface ModelValidationInput {
  localModels: string[]
  loading: boolean
  scanError: boolean
  modelsFolder: string
  pathExists: boolean | undefined
}

export function resolveUpscaleModelError(options: UpscaleNodeOptions, input: ModelValidationInput): UpscaleModelError {
  const model = options.model.trim()
  if (!model) return null
  if (options.is_own_model) {
    return input.pathExists === false ? "model-path-not-found" : null
  }
  if (input.loading || matchModel(model, input.localModels)) return null
  if (!input.modelsFolder) return "models-folder-not-selected"
  if (input.scanError) return "models-folder-error"
  return "model-not-found"
}

export function useUpscaleModelStatus(options: UpscaleNodeOptions | null): {
  matchedModel: string | undefined
  modelError: UpscaleModelError
} {
  const isTauri = useIsTauri()
  const { localModels, loading, scanError, modelsFolder } = useLocalModels()
  const enabled = isTauri && options !== null
  const model = options?.model.trim() ?? ""
  const isOwnModel = options?.is_own_model ?? false
  const paths = usePathsExist(enabled && isOwnModel && model ? [model] : [])

  const matchedModel = useMemo(() => (enabled && !isOwnModel ? matchModel(model, localModels) : undefined), [enabled, isOwnModel, model, localModels])
  const modelError =
    enabled && options ? resolveUpscaleModelError(options, { localModels, loading, scanError, modelsFolder, pathExists: paths[model] }) : null

  return { matchedModel, modelError }
}
