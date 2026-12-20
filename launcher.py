import os
import sys
import time
import shutil
import urllib.request
import subprocess
from pathlib import Path

# By default run cleanly with NO popup terminal consoles.
# To see terminal output for development, set DOCMIND_DEBUG=1 or pass --debug
DEBUG_MODE = os.environ.get("DOCMIND_DEBUG", "0") == "1" or "--debug" in sys.argv


def find_app_browser():
    """Finds Edge or Chrome to run in isolated native standalone app-window mode (fallback)."""
    edge_paths = [
        shutil.which("msedge"),
        os.path.expandvars(r"%PROGRAMFILES(X86)%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%PROGRAMFILES%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"),
    ]
    for p in edge_paths:
        if p and os.path.isfile(p):
            return p

    chrome_paths = [
        shutil.which("chrome"),
        os.path.expandvars(r"%PROGRAMFILES%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%PROGRAMFILES(X86)%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"),
    ]
    for p in chrome_paths:
        if p and os.path.isfile(p):
            return p

    return None


def find_python_executable():
    """Finds Python runtime for launching the FastAPI desktop intelligence service."""
    if not getattr(sys, "frozen", False):
        return sys.executable

    preferred = "python" if DEBUG_MODE else "pythonw"
    fallback = "pythonw" if DEBUG_MODE else "python"
    candidates = [
        shutil.which(preferred),
        shutil.which(fallback),
        os.path.expandvars(rf"%LOCALAPPDATA%\Programs\Python\Python312\{preferred}.exe"),
        os.path.expandvars(rf"%LOCALAPPDATA%\Programs\Python\Python311\{preferred}.exe"),
        os.path.expandvars(rf"%LOCALAPPDATA%\Programs\Python\Python313\{preferred}.exe"),
        os.path.expandvars(rf"%LOCALAPPDATA%\Programs\Python\Python310\{preferred}.exe"),
        rf"C:\Python312\{preferred}.exe",
        rf"C:\Python311\{preferred}.exe",
        rf"C:\Python313\{preferred}.exe",
        rf"C:\Python310\{preferred}.exe",
    ]
    for p in candidates:
        if p and os.path.isfile(p):
            return p
    return "python"


def is_backend_online() -> bool:
    try:
        with urllib.request.urlopen("http://127.0.0.1:8000/api/status", timeout=1) as r:
            return r.status == 200
    except Exception:
        return False


def start_backend(base_dir: Path):
    """Starts the FastAPI desktop backend silently in the background with zero visible terminals."""
    if is_backend_online():
        return None

    python_exe = find_python_executable()
    env = os.environ.copy()
    env["PYTHONPATH"] = str(base_dir)

    # Route logs to %LOCALAPPDATA%\DocMind\backend.log
    log_dir = Path(os.environ.get("LOCALAPPDATA", str(base_dir))) / "DocMind"
    log_dir.mkdir(parents=True, exist_ok=True)
    log_file = log_dir / "backend.log"

    creationflags = 0
    if sys.platform == "win32":
        if DEBUG_MODE:
            creationflags = subprocess.CREATE_NEW_CONSOLE if hasattr(subprocess, "CREATE_NEW_CONSOLE") else 0
        else:
            creationflags = subprocess.CREATE_NO_WINDOW if hasattr(subprocess, "CREATE_NO_WINDOW") else 0x08000000

    cmd = [
        python_exe, "-m", "uvicorn",
        "services.intelligence.main:app",
        "--host", "127.0.0.1",
        "--port", "8000",
    ]

    try:
        out_dest = None if DEBUG_MODE else open(log_file, "a", encoding="utf-8")
        proc = subprocess.Popen(
            cmd,
            cwd=str(base_dir),
            env=env,
            creationflags=creationflags,
            stdout=out_dest or subprocess.DEVNULL,
            stderr=out_dest or subprocess.DEVNULL,
        )
        return proc
    except Exception as e:
        if DEBUG_MODE:
            print(f"[DocMind] Failed to spawn backend process: {e}")
        return None


def main():
    base_dir = Path(__file__).resolve().parent
    if getattr(sys, "frozen", False):
        base_dir = Path(sys.executable).resolve().parent

    backend_proc = start_backend(base_dir)

    # Wait up to 15 seconds for FastAPI backend to respond
    url = "http://127.0.0.1:8000/?mode=desktop"
    for _ in range(75):
        if is_backend_online():
            break
        time.sleep(0.2)

    # 1. Primary: True Native Dedicated Desktop Window via WebView2 / pywebview
    native_opened = False
    try:
        import webview
        webview.create_window(
            title="DocMind",
            url=url,
            width=1280,
            height=840,
            min_size=(960, 640),
            text_select=True,
            confirm_close=False,
        )
        native_opened = True
        webview.start(private_mode=False)
    except Exception as err:
        native_opened = False
        if DEBUG_MODE:
            print(f"[DocMind] WebView2 fallback triggered: {err}")

    # 2. Fallback: Standalone App-Window Mode (Edge / Chrome --app)
    if not native_opened:
        browser_exe = find_app_browser()
        if browser_exe:
            profile_dir = Path(os.environ.get("LOCALAPPDATA", str(base_dir))) / "DocMind" / "AppProfile"
            profile_dir.mkdir(parents=True, exist_ok=True)
            app_args = [
                browser_exe,
                f"--app={url}",
                f"--user-data-dir={str(profile_dir)}",
                "--window-size=1280,840",
                "--window-position=100,60",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-extensions",
                "--disable-features=Translate",
            ]
            subprocess.run(app_args)
        else:
            import webbrowser
            webbrowser.open(url)

    # Clean up background uvicorn backend when desktop window closes
    if backend_proc:
        try:
            backend_proc.terminate()
            backend_proc.wait(timeout=2)
        except Exception:
            try:
                backend_proc.kill()
            except Exception:
                pass

    sys.exit(0)


if __name__ == "__main__":
    main()
