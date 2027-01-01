import { useMemo } from "react"
import { useLocalModels } from "~/components/providers/local-models-provider"
import { useIsTauri } from "~/hooks/useIsTauri"
import { usePathsExist } from "~/hooks/usePathsExist"
import { resolveUpscaleModelError } from "~/hooks/useUpscaleModelStatus"
import { findMangascaleSource } from "~/lib/mangascale-warning"
import { NodeType } from "~/types/enums"
import type { StackNode } from "~/types/node"
import type { FolderReaderNodeOptions, UpscaleNodeOptions } from "~/types/options"

export interface PipelineAlert {
  nodeId: number
  nodeIds?: number[]
  nodeType: NodeType
  nodeTypes?: NodeType[]
  messageKey: string
  params?: Record<string, string>
  disableNodeIds?: number[]
}

export interface PipelineAlerts {
  errors: PipelineAlert[]
  warnings: PipelineAlert[]
}

export function usePipelineAlerts(nodes: StackNode[]): PipelineAlerts {
  const isTauri = useIsTauri()
  const { localModels, loading, scanError, modelsFolder } = useLocalModels()

  const paths = useMemo(() => {
    if (!isTauri) return []
    const result: string[] = []
    for (const node of nodes) {
      if (node.enabled === false) continue
      if (node.type === NodeType.FOLDER_READER) {
        const path = (node.options as FolderReaderNodeOptions).path.trim()
        if (path) result.push(path)
      } else if (node.type === NodeType.UPSCALE) {
        const options = node.options as UpscaleNodeOptions
        const model = options.model.trim()
        if (options.is_own_model && model) result.push(model)
      }
    }
    return result
  }, [nodes, isTauri])

  const pathExists = usePathsExist(paths)

  return useMemo(() => {
    const errors: PipelineAlert[] = []
    const mangascaleGroups = new Map<number, StackNode[]>()
    for (const node of nodes) {
      if (node.enabled === false) continue
      if (node.type === NodeType.SHARP || node.type === NodeType.SCREENTONE) {
        const source = findMangascaleSource(nodes, node.id)
        if (source) {
          const targets = mangascaleGroups.get(source.id) ?? []
          targets.push(node)
          mangascaleGroups.set(source.id, targets)
        }
      }
      if (!isTauri) continue
      if (node.type === NodeType.UPSCALE) {
        const options = node.options as UpscaleNodeOptions
        const model = options.model.trim()
        const modelError = resolveUpscaleModelError(options, {
          localModels,
          loading,
          scanError,
          modelsFolder,
          pathExists: model ? pathExists[model] : undefined,
        })
        if (modelError) errors.push({ nodeId: node.id, nodeType: node.type, messageKey: `nodes.upscale.${modelError}` })
      } else if (node.type === NodeType.FOLDER_READER) {
        const path = (node.options as FolderReaderNodeOptions).path.trim()
        if (!path) {
          errors.push({ nodeId: node.id, nodeType: node.type, messageKey: "nodes.folder-reader.path-empty" })
        } else if (pathExists[path] === false) {
          errors.push({ nodeId: node.id, nodeType: node.type, messageKey: "nodes.folder-reader.path-not-found" })
        }
      }
    }

    const warnings: PipelineAlert[] = []
    for (const targets of mangascaleGroups.values()) {
      const first = targets[0]
      if (!first) continue
      const nodeIds = targets.map((node) => node.id)
      warnings.push({
        nodeId: first.id,
        nodeIds,
        nodeType: first.type,
        nodeTypes: [...new Set(targets.map((node) => node.type))],
        messageKey: nodeIds.length === 1 ? "nodes.mangascale-warning" : "nodes.upscale.mangascale-warning",
        disableNodeIds: nodeIds,
      })
    }

    return { errors, warnings }
  }, [nodes, isTauri, pathExists, localModels, loading, scanError, modelsFolder])
}
