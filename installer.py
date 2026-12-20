import os
import sys
import shutil
import time
import threading
from pathlib import Path

# Registry access for Windows Add/Remove Programs
if sys.platform == "win32":
    import winreg
    try:
        import win32com.client
    except ImportError:
        win32com = None
else:
    win32com = None

APP_NAME = "DocMind"
APP_TAGLINE = "Find anything. Even if you forgot its name."
APP_VERSION = "1.0.0"
DEFAULT_INSTALL_DIR = Path(os.environ.get("LOCALAPPDATA", r"C:\Program Files")) / "Programs" / APP_NAME

def get_source_dir() -> Path:
    """Returns the source directory containing DocMind files."""
    if hasattr(sys, '_MEIPASS'):
        return Path(sys._MEIPASS)
    if getattr(sys, 'frozen', False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent

def create_windows_shortcut(target_path: Path, shortcut_path: Path, icon_path: Path, description: str):
    """Creates a Windows .lnk shortcut using WScript.Shell or PowerShell."""
    shortcut_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        if win32com:
            wscript = win32com.client.Dispatch("WScript.Shell")
            sc = wscript.CreateShortcut(str(shortcut_path))
            sc.TargetPath = str(target_path)
            sc.WorkingDirectory = str(target_path.parent)
            if icon_path.exists():
                sc.IconLocation = str(icon_path)
            sc.Description = description
            sc.Save()
            return True
    except Exception as e:
        pass

    # PowerShell fallback
    try:
        import subprocess
        ps_cmd = f"""
        $WshShell = New-Object -ComObject WScript.Shell
        $Shortcut = $WshShell.CreateShortcut('{str(shortcut_path)}')
        $Shortcut.TargetPath = '{str(target_path)}'
        $Shortcut.WorkingDirectory = '{str(target_path.parent)}'
        $Shortcut.IconLocation = '{str(icon_path)}'
        $Shortcut.Description = '{description}'
        $Shortcut.Save()
        """
        subprocess.run(["powershell", "-NoProfile", "-Command", ps_cmd], check=True, creationflags=0x08000000 if sys.platform == 'win32' else 0)
        return True
    except Exception:
        return False

def register_in_windows_uninstall(install_dir: Path, icon_path: Path, uninstall_cmd_path: Path):
    """Registers DocMind in Windows Add/Remove Programs (Settings > Apps)."""
    if sys.platform != "win32":
        return
    try:
        reg_path = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\DocMind"
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, reg_path) as key:
            winreg.SetValueEx(key, "DisplayName", 0, winreg.REG_SZ, "DocMind")
            winreg.SetValueEx(key, "DisplayVersion", 0, winreg.REG_SZ, APP_VERSION)
            winreg.SetValueEx(key, "Publisher", 0, winreg.REG_SZ, "DocMind")
            winreg.SetValueEx(key, "DisplayIcon", 0, winreg.REG_SZ, str(icon_path))
            winreg.SetValueEx(key, "InstallLocation", 0, winreg.REG_SZ, str(install_dir))
            winreg.SetValueEx(key, "UninstallString", 0, winreg.REG_SZ, f'"{str(uninstall_cmd_path)}"')
            winreg.SetValueEx(key, "NoModify", 0, winreg.REG_DWORD, 1)
            winreg.SetValueEx(key, "NoRepair", 0, winreg.REG_DWORD, 1)
    except Exception as e:
        print(f"Could not write uninstall registry key: {e}")

def create_uninstaller_script(install_dir: Path) -> Path:
    """Generates an uninstaller batch/python script inside the install directory."""
    uninstaller_path = install_dir / "uninstall.cmd"
    desktop_lnk = Path(os.environ.get("USERPROFILE", "")) / "Desktop" / "DocMind.lnk"
    start_lnk = Path(os.environ.get("APPDATA", "")) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "DocMind.lnk"

    script_content = f"""@echo off
title Uninstall DocMind
echo ========================================================
echo  Uninstalling DocMind from your system...
echo ========================================================
echo.

:: Remove shortcuts
if exist "{desktop_lnk}" del /f /q "{desktop_lnk}"
if exist "{start_lnk}" del /f /q "{start_lnk}"

:: Remove registry key
reg delete "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\DocMind" /f >nul 2>&1

echo Shortcuts and registry entries removed.
echo Removing program files...

:: Delete install directory using ping delay to allow script exit
cd ..
start /b "" cmd /c "timeout /t 2 /nobreak >nul & rmdir /s /q \\"{install_dir}\\""

echo.
echo DocMind has been successfully uninstalled from your PC.
timeout /t 3 >nul
exit
"""
    with open(uninstaller_path, "w", encoding="utf-8") as f:
        f.write(script_content)
    return uninstaller_path

def perform_installation(target_dir: Path, progress_callback=None):
    """Copies all required application files, sets up Start Menu, and registers the app."""
    source_dir = get_source_dir()

    def update_p(text, val):
        if progress_callback:
            progress_callback(text, val)
        else:
            print(f"[{val}%] {text}")

    update_p("Preparing installation directory...", 10)
    target_dir.mkdir(parents=True, exist_ok=True)

    # 1. Copy main executable / launcher
    update_p("Copying DocMind application engine...", 25)
    exe_candidates = [
        source_dir / "DocMind.exe",
        source_dir / "dist" / "DocMind.exe",
        source_dir / "public" / "downloads" / "docmind.exe",
    ]
    exe_src = next((p for p in exe_candidates if p.exists()), None)
    exe_target = target_dir / "DocMind.exe"
    if exe_src:
        shutil.copy2(exe_src, exe_target)
    
    # Copy launcher script
    if (source_dir / "launcher.py").exists():
        shutil.copy2(source_dir / "launcher.py", target_dir / "launcher.py")

    # Copy environment config if bundled
    if (source_dir / ".env.local").exists():
        shutil.copy2(source_dir / ".env.local", target_dir / ".env.local")

    # Copy icon (use public/favicon.ico if docmind.ico not at root)
    ico_candidates = [
        source_dir / "docmind.ico",
        source_dir / "public" / "favicon.ico",
    ]
    ico_src = next((p for p in ico_candidates if p.exists()), None)
    ico_target = target_dir / "docmind.ico"
    if ico_src:
        shutil.copy2(ico_src, ico_target)

    # 2. Copy Services (Intelligence Backend)
    update_p("Installing intelligence services and extractors...", 45)
    srv_src = source_dir / "services"
    srv_dst = target_dir / "services"
    if srv_src.exists():
        if srv_dst.exists():
            shutil.rmtree(srv_dst, ignore_errors=True)
        shutil.copytree(srv_src, srv_dst, dirs_exist_ok=True, ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))

    # 3. Copy Built Desktop Client UI (client/out)
    update_p("Installing desktop UI bundle...", 65)
    client_out_src = source_dir / "client" / "out"
    if not client_out_src.exists():
        client_out_src = source_dir / "out"
    client_out_dst = target_dir / "client" / "out"
    if client_out_src.exists():
        if client_out_dst.exists():
            shutil.rmtree(client_out_dst, ignore_errors=True)
        shutil.copytree(client_out_src, client_out_dst, dirs_exist_ok=True)

    # 4. Initialize Data directory (preserve user's existing local DB if upgrading!)
    update_p("Initializing local database storage...", 75)
    data_dst = target_dir / "data"
    data_dst.mkdir(parents=True, exist_ok=True)

    # 5. Create uninstaller
    update_p("Configuring Windows uninstaller...", 85)
    uninstall_script = create_uninstaller_script(target_dir)

    # 6. Windows Shortcuts
    update_p("Creating Start Menu and Desktop shortcuts...", 92)
    start_menu_dir = Path(os.environ.get("APPDATA", "")) / "Microsoft" / "Windows" / "Start Menu" / "Programs"
    start_lnk = start_menu_dir / "DocMind.lnk"
    create_windows_shortcut(
        target_path=exe_target,
        shortcut_path=start_lnk,
        icon_path=ico_target,
        description="DocMind — Find anything. Even if you forgot its name."
    )

    desktop_dir = Path(os.environ.get("USERPROFILE", "")) / "Desktop"
    desktop_lnk = desktop_dir / "DocMind.lnk"
    create_windows_shortcut(
        target_path=exe_target,
        shortcut_path=desktop_lnk,
        icon_path=ico_target,
        description="DocMind — Intelligent Document Management System"
    )

    # 7. Register in Windows Settings / Add-Remove Programs
    register_in_windows_uninstall(target_dir, ico_target, uninstall_script)

    update_p("Installation Complete!", 100)
    time.sleep(0.5)

def run_gui_installer():
    """Runs a polished, native Windows installer GUI using Tkinter."""
    import tkinter as tk
    from tkinter import ttk, messagebox

    root = tk.Tk()
    root.title(f"{APP_NAME} Setup")
    root.geometry("540x380")
    root.resizable(False, False)
    root.configure(bg="#FAF7F2")

    # Set window icon if available
    source_dir = get_source_dir()
    ico_path = source_dir / "docmind.ico"
    if ico_path.exists():
        try:
            root.iconbitmap(str(ico_path))
        except Exception:
            pass

    # Header Banner
    header_frame = tk.Frame(root, bg="#FFFFFF", height=80, relief="solid", bd=1)
    header_frame.pack(fill="x", side="top")
    header_frame.pack_propagate(False)

    title_label = tk.Label(
        header_frame,
        text="DocMind Desktop Setup",
        font=("Segoe UI", 16, "bold"),
        bg="#FFFFFF",
        fg="#171717"
    )
    title_label.pack(anchor="w", padx=24, pady=(16, 2))

    subtitle_label = tk.Label(
        header_frame,
        text=APP_TAGLINE,
        font=("Segoe UI", 9),
        bg="#FFFFFF",
        fg="#736E65"
    )
    subtitle_label.pack(anchor="w", padx=24)

    # Main Body Container
    body_frame = tk.Frame(root, bg="#FAF7F2")
    body_frame.pack(fill="both", expand=True, padx=24, pady=20)

    # Directory info
    dir_label = tk.Label(
        body_frame,
        text=f"DocMind will be installed to:\n{str(DEFAULT_INSTALL_DIR)}",
        font=("Segoe UI", 9),
        bg="#FAF7F2",
        fg="#524E48",
        justify="left"
    )
    dir_label.pack(anchor="w", pady=(0, 15))

    features_label = tk.Label(
        body_frame,
        text="• Adds DocMind to Windows Start Menu\n• Creates a Desktop shortcut\n• Runs as a standalone app window (Zero Terminal)\n• 100% offline & authorized local PC search",
        font=("Segoe UI", 9),
        bg="#FAF7F2",
        fg="#524E48",
        justify="left"
    )
    features_label.pack(anchor="w", pady=(0, 20))

    # Progress bar and status
    status_label = tk.Label(body_frame, text="Ready to install.", font=("Segoe UI", 9, "bold"), bg="#FAF7F2", fg="#171717")
    status_label.pack(anchor="w", pady=(0, 5))

    progress = ttk.Progressbar(body_frame, orient="horizontal", length=490, mode="determinate")
    progress.pack(fill="x", pady=(0, 15))

    launch_var = tk.BooleanVar(value=True)
    launch_check = tk.Checkbutton(
        body_frame,
        text="Launch DocMind when setup finishes",
        variable=launch_var,
        font=("Segoe UI", 9),
        bg="#FAF7F2",
        activebackground="#FAF7F2",
        fg="#171717"
    )

    # Footer Buttons
    footer_frame = tk.Frame(root, bg="#FAF7F2")
    footer_frame.pack(fill="x", side="bottom", padx=24, pady=16)

    def on_install_progress(text, val):
        root.after(0, lambda: _update_ui(text, val))

    def _update_ui(text, val):
        status_label.config(text=text)
        progress["value"] = val

    def start_install_thread():
        install_btn.config(state="disabled")
        cancel_btn.config(state="disabled")

        def task():
            try:
                perform_installation(DEFAULT_INSTALL_DIR, on_install_progress)
                root.after(0, on_install_complete)
            except Exception as e:
                root.after(0, lambda: messagebox.showerror("Setup Error", f"Installation failed: {e}"))
                root.after(0, lambda: install_btn.config(state="normal"))

        threading.Thread(target=task, daemon=True).start()

    def on_install_complete():
        status_label.config(text="Installation completed successfully!", fg="#2E7D32")
        launch_check.pack(anchor="w", pady=(5, 0))
        install_btn.config(text="Finish", state="normal", command=on_finish)
        cancel_btn.pack_forget()

    def on_finish():
        if launch_var.get():
            import subprocess
            exe_target = DEFAULT_INSTALL_DIR / "DocMind.exe"
            launcher_target = DEFAULT_INSTALL_DIR / "launcher.py"
            try:
                if exe_target.exists():
                    os.startfile(str(exe_target))
                elif launcher_target.exists():
                    py_exe = shutil.which("pythonw") or shutil.which("python") or sys.executable
                    subprocess.Popen([py_exe, str(launcher_target)], cwd=str(DEFAULT_INSTALL_DIR))
            except Exception as launch_err:
                try:
                    if exe_target.exists():
                        subprocess.Popen([str(exe_target)], cwd=str(DEFAULT_INSTALL_DIR))
                except Exception:
                    messagebox.showwarning("Launch Notice", f"DocMind was installed, but could not auto-launch: {launch_err}")
        root.destroy()

    install_btn = tk.Button(
        footer_frame,
        text="Install Now",
        command=start_install_thread,
        font=("Segoe UI", 9, "bold"),
        bg="#E87516",
        fg="#FFFFFF",
        activebackground="#D36710",
        activeforeground="#FFFFFF",
        relief="flat",
        padx=18,
        pady=6,
        cursor="hand2"
    )
    install_btn.pack(side="right")

    cancel_btn = tk.Button(
        footer_frame,
        text="Cancel",
        command=root.destroy,
        font=("Segoe UI", 9),
        bg="#EAE4D9",
        fg="#524E48",
        relief="flat",
        padx=14,
        pady=6,
        cursor="hand2"
    )
    cancel_btn.pack(side="right", padx=(0, 10))

    root.mainloop()

def main():
    if "--silent" in sys.argv:
        print(f"Installing {APP_NAME} to {DEFAULT_INSTALL_DIR}...")
        perform_installation(DEFAULT_INSTALL_DIR)
        print("Done!")
    else:
        run_gui_installer()

if __name__ == "__main__":
    main()
