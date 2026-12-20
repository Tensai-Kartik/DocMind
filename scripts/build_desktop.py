import os
import sys
import shutil
import subprocess
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RELEASE_MODE = "--release" in sys.argv  # Use --release to hide console window on final deployment


def run(cmd, env=None):
    print(f"\n>>> Running: {' '.join(cmd)}")
    subprocess.run(cmd, cwd=str(ROOT), env=env, check=True)


def ensure_ico() -> Path:
    ico_path = ROOT / "public" / "favicon.ico"
    logo_png = ROOT / "public" / "logo.png"
    if logo_png.exists():
        img = Image.open(logo_png).convert("RGBA")
        img.save(ico_path, format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
        print(f"[Icon] Generated crisp icon at {ico_path}")
    return ico_path


def export_static_client():
    api_dir = ROOT / "app" / "api"
    api_backup = ROOT / "_api_backup_tmp"
    out_dir = ROOT / "out"
    client_out_dir = ROOT / "client" / "out"

    if api_backup.exists():
        shutil.rmtree(api_backup)
    if out_dir.exists():
        shutil.rmtree(out_dir)

    try:
        if api_dir.exists():
            shutil.move(str(api_dir), str(api_backup))

        env = os.environ.copy()
        env["BUILD_DESKTOP"] = "1"
        npm_cmd = "npx.cmd" if sys.platform == "win32" else "npx"
        run([npm_cmd, "next", "build"], env=env)

        if client_out_dir.exists():
            shutil.rmtree(client_out_dir)
        client_out_dir.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(out_dir, client_out_dir)

        # CRITICAL: Never bundle public/downloads/ (old .exe/.apk installers) inside the new Desktop installer!
        nested_downloads = client_out_dir / "downloads"
        if nested_downloads.exists():
            shutil.rmtree(nested_downloads, ignore_errors=True)
            print("[Client] Excluded nested downloads/ folder from desktop UI bundle (prevents recursive .exe bloat)")

        print(f"[Client] Exported fresh desktop UI bundle to {client_out_dir}")
    finally:
        if api_backup.exists():
            if api_dir.exists():
                shutil.rmtree(api_dir)
            shutil.move(str(api_backup), str(api_dir))
        if out_dir.exists():
            shutil.rmtree(out_dir, ignore_errors=True)


def build_executables(ico_path: Path):
    dist_dir = ROOT / "dist"
    build_dir = ROOT / "build"
    if dist_dir.exists():
        shutil.rmtree(dist_dir, ignore_errors=True)
    if build_dir.exists():
        shutil.rmtree(build_dir, ignore_errors=True)

    console_flag = "--console" if "--debug" in sys.argv else "--noconsole"
    print(f"[Build] Building DocMind.exe ({'DEV / Console' if console_flag == '--console' else 'NATIVE APP / No Terminals'})...")

    run([
        sys.executable, "-m", "PyInstaller",
        "--onefile",
        console_flag,
        f"--icon={ico_path}",
        "--hidden-import=webview",
        "--hidden-import=webview.platforms.winforms",
        "--hidden-import=clr",
        "--hidden-import=pythonnet",
        "--name=DocMind",
        "launcher.py"
    ])

    docmind_exe = dist_dir / "DocMind.exe"
    assert docmind_exe.exists(), "DocMind.exe build failed!"

    # Build DocMind-Setup.exe bundling DocMind.exe + services + client/out + launcher.py + icon + .env.local
    sep = ";" if sys.platform == "win32" else ":"
    add_data = [
        f"{docmind_exe}{sep}.",
        f"{ROOT / 'launcher.py'}{sep}.",
        f"{ico_path}{sep}public",
        f"{ROOT / 'services'}{sep}services",
        f"{ROOT / 'client' / 'out'}{sep}client/out",
    ]
    # Security: NEVER bundle .env.local or private API keys into the public desktop installer!

    setup_cmd = [
        sys.executable, "-m", "PyInstaller",
        "--onefile",
        "--noconsole",
        f"--icon={ico_path}",
        "--name=DocMind-Setup",
    ]
    for item in add_data:
        setup_cmd.extend(["--add-data", item])
    setup_cmd.append("installer.py")

    print("[Build] Building DocMind-Setup.exe installer...")
    run(setup_cmd)

    setup_exe = dist_dir / "DocMind-Setup.exe"
    assert setup_exe.exists(), "DocMind-Setup.exe build failed!"

    # Copy fresh binaries to public/downloads/
    dl_dir = ROOT / "public" / "downloads"
    dl_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(setup_exe, dl_dir / "DocMind-Setup.exe")
    shutil.copy2(docmind_exe, dl_dir / "docmind.exe")
    print(f"[Deploy] Updated {dl_dir / 'DocMind-Setup.exe'} and {dl_dir / 'docmind.exe'}")

    # Update currently installed desktop app silently
    print("[Install] Syncing installed Desktop App in %LOCALAPPDATA%\\Programs\\DocMind ...")
    run([sys.executable, str(ROOT / "installer.py"), "--silent"])

    # Clean up temporary build artifacts
    for p in [dist_dir, build_dir, ROOT / "DocMind.spec", ROOT / "DocMind-Setup.spec"]:
        if p.exists():
            if p.is_dir():
                shutil.rmtree(p, ignore_errors=True)
            else:
                p.unlink(missing_ok=True)


if __name__ == "__main__":
    ico = ensure_ico()
    export_static_client()
    build_executables(ico)
    print("\n=== DocMind Desktop Build & Installation Sync Complete! ===")
