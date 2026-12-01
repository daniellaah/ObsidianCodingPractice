"""Repository and host settings shared by all dispatch entry points."""
import json
from pathlib import Path

CONFIG = json.loads(Path(__file__).with_name("project.json").read_text())
REPO = CONFIG["repository"]
PROJECT = REPO.split("/")[1]
STORE = Path.home() / "Library/Application Support" / (PROJECT + "-Orca")
