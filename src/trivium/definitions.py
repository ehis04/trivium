"""The research question and the project's three points (dominance, resourcefulness, efficiency) in plain
words, and which point and part every registry measure belongs to. Pages, chart captions, the coach view and
the query box read their wording from here; results always come from the build tables, never from this file.
"""

from __future__ import annotations

RESEARCH_QUESTION = (
    "Can we describe how a team plays with three measured profiles (dominant, efficient, resourceful) and a "
    "style character, and turn each into clear tactical instructions for a coach?"
)
STRENGTH = (
    "Strength is the team's senior World Football Elo the day before the tournament. It is context, not the goal: "
    "profiles describe how a team plays and are judged on the performance itself (control, creation, cost), "
    "so a team that played better than its opponent and lost still counts as a good performance. Scores are "
    "also shown adjusted for strength: dominant, efficient or resourceful for a team of that strength."
)
POINTS = ("Dominance", "Resourcefulness", "Efficiency")
POINT_DEFINITIONS = {
    "Dominance": (
        "How much of the match the team controlled while the score was level (so a leading team sitting back does not hide it): its share of the contests won (duels, 50/50s, second balls), "
        "of the territory (passes and carries in the opponent's final third, called field tilt) and of the "
        "chances (non-penalty expected goals, xG)."
    ),
    "Resourcefulness": (
        "What the team spent to get that control, and how well it used it: running (men: distance and high-speed "
        "running), pressing and defensive actions, time on the ball, and the squad's minutes and rotation; and "
        "the cost of each point of dominance (defensive work, and for the men high-speed running without the "
        "ball, per point of dominance); and what the defending achieves for that cost (how rarely the opponent "
        "reaches the final third)."
    ),
    "Efficiency": (
        "How well the team turns the ball into progress and chances, not whether it finished them: how securely it "
        "builds from the back (own-third passes kept, forward passes from its own third that arrive), how well its "
        "forward passes arrive, and how much of its passing is in the final third. Finishing (conversion) is mostly "
        "luck and is not scored."
    ),
}
PROFILE_SCORES = {
    "dominant": ("Dominance", "Dominant", "Less dominant"),
    "resourceful": ("Resourcefulness", "Resourceful", "Costly"),
    "efficient": ("Efficiency", "Efficient", "Less efficient"),
}
# measure -> (point, part); parts keep spending apart from the cost of each point of dominance.
MEASURE_POINTS = {
    "dominance": ("Dominance", "Overall control"),
    "contests_share": ("Dominance", "Contests"),
    "duels_share": ("Dominance", "Contests"),
    "aerials_share": ("Dominance", "Contests"),
    "fifty_fifties_share": ("Dominance", "Contests"),
    "second_balls_share": ("Dominance", "Contests"),
    "territory_share": ("Dominance", "Territory"),
    "final_third_actions": ("Dominance", "Territory"),
    "line_height_m": ("Dominance", "Territory"),
    "chances_share": ("Dominance", "Chances"),
    "pressures": ("Resourcefulness", "Spent"),
    "pressures_per_opp_possession_min": ("Resourcefulness", "Spent"),
    "defensive_actions": ("Resourcefulness", "Spent"),
    "possession_share": ("Resourcefulness", "Spent"),
    "possession_minutes": ("Resourcefulness", "Spent"),
    "distance_km": ("Resourcefulness", "Spent"),
    "hsr_km": ("Resourcefulness", "Spent"),
    "sprint_km": ("Resourcefulness", "Spent"),
    "hsr_without_ball_km": ("Resourcefulness", "Spent"),
    "players_used": ("Resourcefulness", "Squad and minutes"),
    "minutes_outside_top11_share": ("Resourcefulness", "Squad and minutes"),
    "starters_changed": ("Resourcefulness", "Squad and minutes"),
    "top3_hsr_share": ("Resourcefulness", "Squad and minutes"),
    "defensive_work_per_dominance": ("Resourcefulness", "Cost per point of dominance"),
    "hsr_without_ball_per_dominance": ("Resourcefulness", "Cost per point of dominance"),
    "dominance_ls": ("Dominance", "Overall control while level"),
    "contests_share_ls": ("Dominance", "Contests while level"),
    "territory_share_ls": ("Dominance", "Territory while level"),
    "chances_share_ls": ("Dominance", "Chances while level"),
    "own_third_retention": ("Efficiency", "Securing the build-up"),
    "own_third_forward_completion": ("Efficiency", "Securing the build-up"),
    "opp_final_third_reach_rate": ("Resourcefulness", "What the defending achieves"),
    "progressive_pass_rate": ("Efficiency", "Progressing with the ball"),
    "final_third_pass_share": ("Efficiency", "Creating in the final third"),
    "entries_per_100_poss": ("Efficiency", "Reaching the final third"),
    "conversion": ("Efficiency", "Turning control into chances"),
    "security": ("Efficiency", "Protecting the goal"),
    "top2_xg_xa_share": ("Efficiency", "Spread of threat"),
    "chance_zone_spread": ("Efficiency", "Spread of threat"),
}


def point_of(measure: str) -> str | None:
    """The point (Dominance, Resourcefulness, Efficiency) a measure belongs to, or None."""
    return MEASURE_POINTS.get(measure, (None, None))[0]


def part_of(measure: str) -> str | None:
    """The part of its point a measure belongs to (e.g. "Spent", "Cost per point of dominance"), or None."""
    return MEASURE_POINTS.get(measure, (None, None))[1]
