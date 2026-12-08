"""Tests for the dashboard's remembered figures and settings (app/components)."""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import plotly.graph_objects as go
import pytest

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "app"))

from components import data as page_data  # noqa: E402
from components.cached_charts import cached  # noqa: E402


def test_a_figure_is_built_once_for_the_same_table() -> None:
    built: list[int] = []

    def chart(table: pd.DataFrame) -> go.Figure:
        built.append(1)
        return go.Figure(go.Bar(x=table["a"]))

    remembered = cached(chart)
    first = remembered(pd.DataFrame({"a": [1, 2]}))

    assert remembered(pd.DataFrame({"a": [1, 2]})) is first
    assert len(built) == 1
    assert remembered(pd.DataFrame({"a": [1, 3]})) is not first
    assert len(built) == 2


def test_settings_are_remembered_until_the_environment_changes(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TRIVIUM_DATA_ROOT", str(tmp_path / "one"))
    first = page_data.config()

    assert page_data.config() is first
    monkeypatch.setenv("TRIVIUM_DATA_ROOT", str(tmp_path / "two"))
    assert page_data.config().data_root == (tmp_path / "two").resolve()
