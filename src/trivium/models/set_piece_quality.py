"""Do set-piece and transition measures repeat from match to match? The same split-half test as for every other
measure; only those that reach the bar (median 0.5) are published, as descriptors beside the three scores: they are
added to senior_team_match and enter no score.

Output tables: senior_set_piece_team_match, set_piece_quality, checks_set_piece_quality.
"""

from __future__ import annotations

import pandas as pd

from trivium.config import Config
from trivium.features import set_pieces
from trivium.models import measure_quality as mq
from trivium.storage import read_table, write_table


def add_measures(cfg: Config, set_piece: pd.DataFrame, kept: list[str]) -> None:
    """Rewrite senior_team_match with the measures that passed."""
    cols = [c for m in kept for c in (m, f"{m}__den") if c in set_piece]
    team_match = read_table(cfg, "senior_team_match").drop(columns=cols, errors="ignore")
    keys = ["tournament", "match_id", "team_id"]
    write_table(cfg, "senior_team_match", team_match.merge(set_piece[[*keys, *cols]], on=keys, how="left",
                                                           validate="one_to_one"))


def run(cfg: Config) -> None:
    team_match = set_pieces.team_match(read_table(cfg, "senior_events"), read_table(cfg, "senior_matches"))
    quality = mq.measure_quality(team_match, "senior", set_pieces.MEASURES)
    quality["passes"] = quality["r_sb_median"] >= mq.BAR
    write_table(cfg, "senior_set_piece_team_match", team_match)
    write_table(cfg, "set_piece_quality", quality)
    kept = list(quality.loc[quality["passes"], "measure"])
    write_table(cfg, "checks_set_piece_quality", pd.DataFrame([
        {"check": f"set-piece and transition measures that repeat (r >= {mq.BAR})", "target": "listed",
         "value": ", ".join(kept) or "none", "passed": None}]).astype({"passed": "boolean"}))
    add_measures(cfg, team_match, kept)
    with pd.option_context("display.width", 200):
        print(quality[["measure", "tournaments", "r_sb_median", "share_at_bar", "icc_median", "passes"]]
              .sort_values("r_sb_median", ascending=False).round(3).to_string(index=False))
