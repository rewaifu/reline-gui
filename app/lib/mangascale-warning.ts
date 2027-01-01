import { isMangascaleModel } from "~/lib/model-groups"
import { NodeType } from "~/types/enums"
import type { StackNode } from "~/types/node"
import type { UpscaleNodeOptions } from "~/types/options"

export function shouldWarnMangascale(nodes: StackNode[], nodeId: number): boolean {
  const index = nodes.findIndex((node) => node.id === nodeId)
  if (index === -1) return false
  const node = nodes[index]
  if (node.type !== NodeType.UPSCALE || node.enabled === false) return false
  const options = node.options as UpscaleNodeOptions
  if (!isMangascaleModel(options.model)) return false

  for (const next of nodes.slice(index + 1)) {
    if (next.enabled === false) continue
    if (next.type === NodeType.UPSCALE) return false
    if (next.type === NodeType.SHARP || next.type === NodeType.SCREENTONE) return true
  }
  return false
}

export interface MangascaleSource {
  id: number
  model: string
}

export function findMangascaleSource(nodes: StackNode[], nodeId: number): MangascaleSource | null {
  const index = nodes.findIndex((node) => node.id === nodeId)
  if (index === -1) return null
  const node = nodes[index]
  if (node.enabled === false || (node.type !== NodeType.SHARP && node.type !== NodeType.SCREENTONE)) return null

  for (let i = index - 1; i >= 0; i -= 1) {
    const previous = nodes[i]
    if (previous.enabled === false) continue
    if (previous.type === NodeType.UPSCALE) {
      const model = (previous.options as UpscaleNodeOptions).model
      return isMangascaleModel(model) ? { id: previous.id, model } : null
    }
  }
  return null
}

export function isMangascaleWarningNode(nodes: StackNode[], nodeId: number): boolean {
  return findMangascaleSource(nodes, nodeId) !== null
}
