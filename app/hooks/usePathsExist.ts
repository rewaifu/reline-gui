import { useEffect, useState } from "react"
import { useIsTauri } from "~/hooks/useIsTauri"

export function usePathsExist(paths: string[]): Record<string, boolean> {
  const isTauri = useIsTauri()
  const targetsKey = paths
    .map((path) => path.trim())
    .filter(Boolean)
    .sort()
    .join("\n")
  const [existsByPath, setExistsByPath] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!isTauri || !targetsKey) return

    const targets = targetsKey.split("\n")
    let cancelled = false
    const check = async () => {
      try {
        // Dynamic import: @tauri-apps/plugin-fs is Tauri-only.
        const { exists } = await import("@tauri-apps/plugin-fs")
        const resolveTilde = async (path: string): Promise<string> => {
          if (!/^~[/\\]/.test(path)) return path
          const { homeDir, join } = await import("@tauri-apps/api/path")
          const home = await homeDir()
          const parts = path
            .slice(2)
            .split(/[/\\]+/)
            .filter(Boolean)
          return join(home, ...parts)
        }
        const entries = await Promise.all(targets.map(async (path) => [path, await exists(await resolveTilde(path))] as const))
        if (!cancelled) setExistsByPath(Object.fromEntries(entries))
      } catch (err) {
        console.error("Failed to check paths:", err)
        if (!cancelled) setExistsByPath(Object.fromEntries(targets.map((path) => [path, false])))
      }
    }
    void check()

    return () => {
      cancelled = true
    }
  }, [isTauri, targetsKey])

  return existsByPath
}
