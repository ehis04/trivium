"""Chart builders that remember their figures between reruns of a page.

Streamlit runs the whole page again on every click, and building a Plotly figure is slow (about a tenth of a second
for a small one; copying one out of a pickled cache costs half as much). The figure for the same table is the same
figure, so each builder is cached on its arguments and returns the one stored object. A page must therefore not
change a figure it gets: anything it needs (titles, fonts) is an argument of the builder. Pages import the builders
from here instead of from trivium.charts.
"""

from __future__ import annotations

from typing import Callable, TypeVar

import streamlit as st

from components import charts as _local
from trivium.charts import answer, expectation, formations, match, profiles, running, simple, tactical, team

F = TypeVar("F", bound=Callable)


def cached(function: F) -> F:
    """The function with its result remembered for the same arguments (the same object each time)."""
    return st.cache_resource(show_spinner=False)(function)  # type: ignore[return-value]


comparison_chart = cached(_local.comparison_chart)
match_trend = cached(_local.match_trend)
style_scatter = cached(_local.style_scatter)
team_pair_scatter = cached(_local.team_pair_scatter)
efficiency_rank = cached(_local.efficiency_rank)
profile_comparison = cached(_local.profile_comparison)
phase_conversion = cached(_local.phase_conversion)

point_evidence_chart = cached(answer.point_evidence_chart)
expected_vs_actual_points = cached(expectation.expected_vs_actual_points)
expected_vs_actual_stage = cached(expectation.expected_vs_actual_stage)
overperformance_chart = cached(expectation.overperformance_chart)
overperformance_dumbbell = cached(expectation.overperformance_dumbbell)
formation_results = cached(formations.formation_results)
formation_timeline = cached(formations.formation_timeline)
average_shape = cached(formations.average_shape)
dominance_bars = cached(match.dominance_bars)
xg_timeline = cached(match.xg_timeline)
profile_comparison_chart = cached(profiles.profile_comparison_chart)
cost_of_dominance = cached(running.cost_of_dominance)
fifa_phase_profile = cached(running.fifa_phase_profile)
running_heatmap = cached(running.running_heatmap)
shape_profile = cached(running.shape_profile)
evidence_bars = cached(simple.evidence_bars)
profile_bars = cached(simple.profile_bars)
ranked_bars = cached(simple.ranked_bars)
scatter_fit = cached(simple.scatter_fit)
profile_map = cached(tactical.profile_map)
profile_outcomes = cached(tactical.profile_outcomes)
score_associations = cached(tactical.score_associations)
sensitivity_chart = cached(tactical.sensitivity_chart)
team_scores = cached(tactical.team_scores)
phase_dot_plot = cached(team.phase_dot_plot)
tournament_lines = cached(team.tournament_lines)
