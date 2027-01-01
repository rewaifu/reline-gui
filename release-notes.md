## What's new in 3.1.0
- Added the ability to choose a custom folder for dependencies in Settings → Dependencies (idea by Vexeone): the folder is also checked for an existing installation
- Added a spinning logo animation while the pipeline is running (idea by Umzi). It can be disabled in Preferences → Interface
- Added PSD/PSB support: composite preview in Levels and Screentone previews, thumbnails in the image picker, and image height detection in auto-screentone
- Added pipeline validation: an errors/warnings panel in the footer flags missing folders or model files and redundant sharp/screentone nodes after MangaScale, highlights problematic nodes, and blocks launch on errors
- Added model catalog caching with offline fallback in the model downloader
- Disabled the native context menu on right-click in the desktop app
- Fixed importing configs from the new Colab

## Downloads

| Platform | Package | Notes |
|---|---|---|
| **Windows** | `.exe` (NSIS) | Unsigned — SmartScreen may warn "Unknown publisher". Requires WebView2 (preinstalled on Windows 10/11). |
| **Linux** | `.AppImage` | Universal, portable build. |
| **Linux** | `.deb` / `.rpm` | Adds system integration and pulls in dependencies automatically. |

### Linux requirements

WebKitGTK (`libwebkit2gtk-4.1-0`) and GTK 3 (`libgtk-3-0`) — present on most desktop distros (e.g. Ubuntu 22.04+). The `.deb`/`.rpm` packages install these automatically; the `.AppImage` expects them to be already present on the system.

---

Our Discord: https://discord.gg/hEgdaVzTs9
