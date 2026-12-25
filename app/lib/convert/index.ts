import { NodeType, PureNodeType } from "~/types/enums.ts"
import type { NodeOptions, PureNode, PureNodeOptions, StackNode } from "~/types/node.ts"
import { convertHalftoneToStack, convertScreentoneToPure } from "~/lib/convert/halftone.ts"
import { convertResizeToPure, convertResizeToStack } from "~/lib/convert/resize.ts"
import { convertUpscaleToPure, convertUpscaleToStack } from "~/lib/convert/upscale.ts"
import { convertDownloadToStack } from "~/lib/convert/download.ts"
import { DEFAULT_COLLAPSED } from "~/constants.ts"
import { convertFolderReaderToPure, convertFolderReaderToStack } from "~/lib/convert/folder_reader.ts"
import { convertUnarchiveToStack } from "~/lib/convert/unarchive.ts"

export type ConvertToPureFunction = (nodes: StackNode[], index: number) => [PureNode[], number]
export type ConvertToStackFunction = (nodes: PureNode[], index: number) => [StackNode[], number]

const convertEqualsToPure: (nodes: StackNode[], index: number) => [PureNode[], number] = (nodes, index) => {
  const node = nodes[index]
  const result = {
    type: node.type as unknown as PureNodeType,
    options: node.options as PureNodeOptions,
  }
  return [[result], index + 1]
}

const convertEqualsToStack: (nodes: PureNode[], index: number) => [StackNode[], number] = (nodes, index) => {
  const node = nodes[index]
  const result = {
    id: index,
    type: node.type as unknown as NodeType,
    options: node.options as NodeOptions,
    collapsed: DEFAULT_COLLAPSED,
  }
  return [[result], index + 1]
}

type ToPureConvertMapper = {
  [key in NodeType]: ConvertToPureFunction
}

type ToStackConvertMapper = {
  [key in PureNodeType]: ConvertToStackFunction
}

const convertToPureMapper: ToPureConvertMapper = {
  [NodeType.UPSCALE]: convertUpscaleToPure,
  [NodeType.RESIZE]: convertResizeToPure,
  [NodeType.SCREENTONE]: convertScreentoneToPure,
  [NodeType.CVT_COLOR]: convertEqualsToPure,
  [NodeType.FOLDER_READER]: convertFolderReaderToPure,
  [NodeType.FOLDER_WRITER]: convertEqualsToPure,
  [NodeType.LEVEL]: convertEqualsToPure,
  [NodeType.SHARP]: convertEqualsToPure,
}
const convertToStackMapper: ToStackConvertMapper = {
  [PureNodeType.UPSCALE]: convertUpscaleToStack,
  [PureNodeType.DOWNLOAD]: convertDownloadToStack,
  [PureNodeType.RESIZE]: convertResizeToStack,
  [PureNodeType.HALFTONE]: convertHalftoneToStack,
  [PureNodeType.CVT_COLOR]: convertEqualsToStack,
  [PureNodeType.FOLDER_READER]: convertFolderReaderToStack,
  [PureNodeType.FOLDER_WRITER]: convertEqualsToStack,
  [PureNodeType.LEVEL]: convertEqualsToStack,
  [PureNodeType.SHARP]: convertEqualsToStack,
  [PureNodeType.UNARCHIVE]: convertUnarchiveToStack,
}

export const convertToPureWithSources = (nodes: StackNode[]): { node: PureNode; sourceId: number }[] => {
  const result: { node: PureNode; sourceId: number }[] = []
  for (let i = 0; i < nodes.length; ) {
    const stackNode = nodes[i]
    if (stackNode.enabled === false) {
      i += 1
      continue
    }
    const [converted, nextIndex] = convertToPureMapper[stackNode.type](nodes, i)
    for (const node of converted) {
      result.push({ node, sourceId: stackNode.id })
    }
    i = nextIndex
  }
  return result
}

export const convertToPure = (nodes: StackNode[]) => {
  return convertToPureWithSources(nodes).map(({ node }) => node)
}

type RawPureNode = PureNode & {
  meta?: {
    name?: string
    disabled?: boolean
  }
}

type ConfigInput = RawPureNode[] | { nodes?: RawPureNode[]; preprocess?: unknown; postprocess?: unknown }

export const convertToStack = (input: ConfigInput) => {
  const nodes = Array.isArray(input) ? input : Array.isArray(input?.nodes) ? input.nodes : []
  const result: StackNode[] = []
  for (let i = 0; i < nodes.length; ) {
    const rawNode = nodes[i]
    const convert = convertToStackMapper[rawNode.type]
    if (!convert) {
      i += 1
      continue
    }
    const [converted, nextIndex] = convert(nodes, i)
    if (rawNode.meta?.disabled === true) {
      for (const node of converted) {
        node.enabled = false
      }
    }
    result.push(...converted)
    i = nextIndex
  }
  return result.map((node, index) => {
    return { ...node, id: index }
  })
}
