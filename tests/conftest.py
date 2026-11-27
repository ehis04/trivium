"""Tests run on made-up data and the example settings, so they need nothing from the machine they run on."""

from __future__ import annotations

import os
from pathlib import Path

import pytest

from trivium import synthetic

os.environ.setdefault("TRIVIUM_CONFIG", str(Path(__file__).resolve().parents[1] / "config.example.yaml"))


@pytest.fixture(scope="session")
def demo_build(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """The data folder of one made-up build, with the models run."""
    root = tmp_path_factory.mktemp("shared-demo") / "data"
    return synthetic.write_demo(root, scale="small", luck_sims=100, progress_sims=100, run_models=True).data_root


@pytest.fixture
def demo_data(demo_build: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Points the dashboard at the made-up build for one test."""
    monkeypatch.setenv("TRIVIUM_DATA_ROOT", str(demo_build))
    return demo_build
