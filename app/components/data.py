"""Cached access to finished Parquet tables and user-facing missing-table notices."""

from __future__ import annotations

import os
from pathlib import Path

import pandas as pd
import streamlit as st

from trivium.config import CONFIG_ENV, DATA_ROOT_ENV, DEFAULT_CONFIG, Config, load_config
from trivium.storage import read_table, table_path


@st.cache_resource(show_spinner=False)
def _config(source: str, data_root: str, modified_ns: int) -> Config:
    return load_config(source or None)


def config() -> Config:
    """The settings, read once until the settings file or the environment changes (a page asks for them many times
    on every rerun, and reading the file each time cost about 15 ms)."""
    source = os.environ.get(CONFIG_ENV) or str(DEFAULT_CONFIG)
    path = Path(source).expanduser()
    modified = path.stat().st_mtime_ns if path.is_file() else 0
    return _config(source, os.environ.get(DATA_ROOT_ENV, ""), modified)


@st.cache_data(show_spinner=False)
def _read_cached(build_dir: str, name: str, modified_ns: int) -> pd.DataFrame:
    cfg = config()
    if str(cfg.build_dir) != build_dir:
        raise RuntimeError("The configured build folder changed while loading a table.")
    return read_table(cfg, name)


def load(name: str) -> pd.DataFrame | None:
    """Load one built table; return None if it does not exist in this build."""
    cfg = config()
    path = table_path(cfg, name)
    if not path.is_file():
        return None
    modified_ns = path.stat().st_mtime_ns
    return _read_cached(str(cfg.build_dir), name, modified_ns)


def require(name: str, built_by: str) -> pd.DataFrame | None:
    """Load a required table or show which pipeline stage must create it."""
    table = load(name)
    if table is None:
        st.info(f"Not built yet: needs table `{name}` from the `{built_by}` stage.")
    return table
