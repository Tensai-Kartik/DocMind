import os
import time
import logging
from typing import Dict, Any
from pathlib import Path
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

from services.intelligence.config import SUPPORTED_EXTENSIONS
from services.intelligence.db.database import db
from services.intelligence.indexer import indexer

logger = logging.getLogger("docmind.watcher")

class DocMindFileHandler(FileSystemEventHandler):
    def __init__(self, location_path: str):
        self.location_path = location_path

    def on_created(self, event):
        if event.is_directory:
            return
        ext = Path(event.src_path).suffix.lower()
        if ext in SUPPORTED_EXTENSIONS:
            logger.info(f"Watcher detected new file: {event.src_path}")
            # Incremental index of this file
            indexer.scan_location(self.location_path)

    def on_modified(self, event):
        if event.is_directory:
            return
        ext = Path(event.src_path).suffix.lower()
        if ext in SUPPORTED_EXTENSIONS:
            logger.info(f"Watcher detected modified file: {event.src_path}")
            indexer.scan_location(self.location_path)

    def on_deleted(self, event):
        if event.is_directory:
            return
        logger.info(f"Watcher detected deleted file: {event.src_path}")
        db.remove_document_by_path(event.src_path)

    def on_moved(self, event):
        if event.is_directory:
            return
        logger.info(f"Watcher detected moved file: {event.src_path} -> {event.dest_path}")
        new_name = Path(event.dest_path).name
        db.update_document_path(event.src_path, event.dest_path, new_name)

class LocationWatcher:
    def __init__(self):
        self.observer = Observer()
        self.active_watches: Dict[str, Any] = {}
        self.is_running = False

    def start(self):
        if not self.is_running:
            self.observer.start()
            self.is_running = True
            logger.info("Filesystem location watcher started.")

    def sync_locations(self):
        """
        Synchronizes watches with connected active locations in DB.
        """
        locations = db.get_locations()
        active_paths = {loc["path"] for loc in locations if loc["is_active"]}

        # Stop watches no longer active
        for path in list(self.active_watches.keys()):
            if path not in active_paths:
                self.observer.unschedule(self.active_watches[path])
                del self.active_watches[path]
                logger.info(f"Unwatched location: {path}")

        # Add new active watches
        for path in active_paths:
            if path not in self.active_watches and Path(path).exists():
                handler = DocMindFileHandler(path)
                watch = self.observer.schedule(handler, path, recursive=True)
                self.active_watches[path] = watch
                logger.info(f"Watching location: {path}")

    def stop(self):
        if self.is_running:
            self.observer.stop()
            self.observer.join()
            self.is_running = False

location_watcher = LocationWatcher()
