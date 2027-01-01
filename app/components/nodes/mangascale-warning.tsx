import { IconAlertTriangle } from "@tabler/icons-react"
import { useContext } from "react"
import { useTranslation } from "react-i18next"
import { NodesContext } from "~/context/contexts"
import { findMangascaleSource } from "~/lib/mangascale-warning"

export function MangascaleWarning({ nodeId }: { nodeId: number }) {
  const { t } = useTranslation()
  const nodes = useContext(NodesContext)
  if (!findMangascaleSource(nodes, nodeId)) return null

  return (
    <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-600 select-none dark:text-amber-400">
      <IconAlertTriangle className="mt-0.5 size-4 shrink-0" />
      <span>{t("nodes.mangascale-warning")}</span>
    </div>
  )
}
