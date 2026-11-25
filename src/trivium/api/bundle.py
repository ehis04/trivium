"""Read-only access to the public bundle. The bundle is validated when it is opened; a bundle that breaks a rule is
not served. Tables are read once and never modified."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from trivium import export
from trivium.config import Config
from trivium.measures import load_measures  # noqa: F401  (registry is part of the bundle as the measures table)


class BundleError(RuntimeError):
    """The bundle is missing or breaks a rule."""


def json_value(v: Any) -> Any:
    if v is None or v is pd.NA or (isinstance(v, float) and np.isnan(v)):
        return None
    if isinstance(v, (np.integer,)):
        return int(v)
    if isinstance(v, (np.floating,)):
        return None if np.isnan(v) else float(v)
    if isinstance(v, (np.bool_,)):
        return bool(v)
    if isinstance(v, (pd.Timestamp,)):
        return v.isoformat()
    return v


def records(df: pd.DataFrame) -> list[dict[str, Any]]:
    cols = list(df.columns)
    return [{c: json_value(v) for c, v in zip(cols, row)} for row in df.itertuples(index=False, name=None)]


class Bundle:
    def __init__(self, folder: Path) -> None:
        self.folder = Path(folder)
        manifest = self.folder / "manifest.json"
        if not manifest.is_file():
            raise BundleError(f"No manifest.json in {self.folder}")
        problems = export.validate_bundle(self.folder)
        if problems:
            raise BundleError("The bundle breaks its rules: " + "; ".join(problems[:5]))
        self.manifest: dict[str, Any] = json.loads(manifest.read_text(encoding="utf-8"))
        self._entries = {e["name"]: e for e in self.manifest["tables"]}
        self._cache: dict[str, pd.DataFrame] = {}

    def names(self) -> list[str]:
        return sorted(self._entries)

    def has(self, name: str) -> bool:
        return name in self._entries

    def table(self, name: str) -> pd.DataFrame:
        if name not in self._entries:
            raise KeyError(name)
        if name not in self._cache:
            self._cache[name] = pd.read_parquet(self.folder / self._entries[name]["file"])
        return self._cache[name]

    def maybe(self, name: str) -> pd.DataFrame:
        """The table, or an empty frame when this bundle lacks it."""
        return self.table(name) if self.has(name) else pd.DataFrame()

    def provenance(self, name: str) -> dict[str, str]:
        return {c["name"]: c["provenance"] for c in self._entries[name]["columns"]}

    def query_config(self) -> Config:
        """A Config whose build folder is the bundle, so the query layer reads the public tables only."""
        f = self.folder
        return Config(source=f, data_root=f.parent, build_dir=f, statsbomb={}, match_folders_men=f, fifa_reports_women=f,
                      external_dir=f, external_urls={})
