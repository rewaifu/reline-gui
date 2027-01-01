const MODEL_FILE_EXT = /\.(tar\.xz|tar\.gz|tgz|zip|pt|pth|safetensors)$/i

export function modelDisplayName(value: string): string {
  return value.replace(/^.*[\\/]/, "").replace(MODEL_FILE_EXT, "")
}

export function normalizeModelName(value: string): string {
  return modelDisplayName(value).toLowerCase()
}
