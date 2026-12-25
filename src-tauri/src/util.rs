use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri_plugin_shell::process::CommandChild;

// ─── Small helpers ────────────────────────────────────────────────────────────

pub(crate) fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

pub(crate) fn path_str(path: &Path) -> Result<&str, String> {
    path.to_str()
        .ok_or_else(|| format!("invalid path (not valid UTF-8): {}", path.display()))
}

// Kills the child process when dropped, so an in-flight `uv` install does not
// outlive the app (or a cancelled command future).
pub(crate) struct ChildGuard(pub(crate) Option<CommandChild>);

impl Drop for ChildGuard {
    fn drop(&mut self) {
        if let Some(child) = self.0.take() {
            let _ = child.kill();
        }
    }
}

// ─── Paths ────────────────────────────────────────────────────────────────────

const DEPS_DIR_SETTING_FILE: &str = "deps_dir.txt";

fn exe_dir() -> Result<PathBuf, String> {
  let exe = std::env::current_exe().map_err(|e| format!("failed to get current exe: {e}"))?;
  exe.parent()
    .map(|p| p.to_path_buf())
    .ok_or_else(|| "failed to get exe parent dir".to_string())
}

pub(crate) fn app_data_dir() -> Result<PathBuf, String> {
  if let Some(base) = dirs::data_local_dir() {
    let dir = base.join("reline-configurator");
    if std::fs::create_dir_all(&dir).is_ok() {
      return Ok(dir);
    }
  }

  let exe_d = exe_dir()?;
  if is_dir_writable(&exe_d) {
    return Ok(exe_d);
  }

  Err("could not determine a writable data directory".to_string())
}

pub(crate) fn is_dir_writable(dir: &Path) -> bool {
  let test = dir.join(".write_test_easy_reline");
  match std::fs::File::create(&test) {
    Ok(_) => {
      let _ = std::fs::remove_file(&test);
      true
    }
    Err(_) => false,
  }
}

pub(crate) fn default_deps_base_dir() -> Result<PathBuf, String> {
  app_data_dir()
}

fn deps_dir_setting_path() -> Result<PathBuf, String> {
  Ok(app_data_dir()?.join(DEPS_DIR_SETTING_FILE))
}

/// Base directory holding the dependency folders (`reline_ws` and `uv_bin`).
/// A user-configured absolute path takes precedence over the app data directory.
pub(crate) fn deps_base_dir() -> Result<PathBuf, String> {
  if let Ok(raw) = std::fs::read_to_string(deps_dir_setting_path()?) {
    let trimmed = raw.trim();
    if !trimmed.is_empty() {
      let path = PathBuf::from(trimmed);
      if path.is_absolute() {
        return Ok(path);
      }
    }
  }
  default_deps_base_dir()
}

/// Persists a custom dependencies directory, or resets to the default when `None`.
pub(crate) fn write_deps_base_dir(custom: Option<&Path>) -> Result<(), String> {
  let setting = deps_dir_setting_path()?;
  match custom {
    Some(dir) => std::fs::write(&setting, dir.to_string_lossy().as_bytes())
      .map_err(|e| format!("failed to save dependencies folder: {e}")),
    None => {
      if setting.exists() {
        std::fs::remove_file(&setting)
          .map_err(|e| format!("failed to reset dependencies folder: {e}"))?;
      }
      Ok(())
    }
  }
}

pub(crate) fn get_workspace_path() -> Result<PathBuf, String> {
  Ok(deps_base_dir()?.join("reline_ws"))
}

pub(crate) fn venv_python(workspace: &PathBuf) -> PathBuf {
    if cfg!(windows) {
        workspace.join(".venv").join("Scripts").join("python.exe")
    } else {
        workspace.join(".venv").join("bin").join("python")
    }
}

pub(crate) fn uvicorn_path(workspace: &PathBuf) -> PathBuf {
    if cfg!(windows) {
        workspace.join(".venv").join("Scripts").join("uvicorn.exe")
    } else {
        workspace.join(".venv").join("bin").join("uvicorn")
    }
}

pub(crate) fn find_free_port(start: u16, end: u16) -> Option<u16> {
    (start..=end).find(|&port| TcpListener::bind(("127.0.0.1", port)).is_ok())
}
