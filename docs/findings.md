# Findings: tactical profiles that beat their strength

Tournament pathways. U-17 numbers come from the real build of
24 November 2026 (`check_report.md`, `finding_gate`, `tactical_profile_*` tables); senior numbers from
`pooled_effects`, `senior_tactical_profile_*`, `proxy_validation`. Team level only.

## The answer

A tactical profile scores each team on three definitions, standardised within its tournament:

| Score | Built from | Higher means |
|---|---|---|
| Dominant | dominance counted while the score is level (`dominance_ls`): mean of contests won, field tilt, share of non-penalty xG | more of the match won |
| Efficient | conversion (xG per unit of field tilt), security (xG conceded per opponent entry) | dominance turned into chances, few conceded |
| Resourceful | defensive actions per point of dominance; men also high-speed running without the ball per point | dominance at a lower cost |

Performance is points above the expectation from senior Elo (a leave-team-out ordered logit on the Elo gap), so a
strong team does not look good only for being strong.

**Men (48 teams).** The dominant and resourceful scores pass every test of the slide gate:

| Score | Rank correlation with points above expectation per match | Repeatable (split-half, 0.5 bar) | First matches predict the rest |
|---|---|---|---|
| Dominant | +0.50 (95% +0.27 to +0.68) | 0.63, yes | +0.28 (+0.01 to +0.52), yes |
| Resourceful | +0.41 (+0.19 to +0.61) | 0.83, yes | +0.31 (+0.02 to +0.55), yes |
| Efficient | +0.50 (+0.29 to +0.69) | 0.44, no | +0.31 (+0.02 to +0.55) |

**Women (24 teams).** Efficient +0.49 (+0.14 to +0.80) but not repeatable (0.33); dominant +0.19 and resourceful
+0.24, same direction as the men, not clear.

**By profile (men).** Dominant, efficient and resourceful: 16 teams, +0.32 points per match above expectation
(+0.01 to +0.60), 13 of 16 above it. Less dominant and less efficient: 11 teams, none above expectation (costly:
9 teams, -0.75, -1.01 to -0.50; resourceful: 2 teams, -1.28). Women, dominant, efficient and resourceful: 9 teams,
+0.35 (-0.09 to +0.78), 7 of 9 above.

**Ireland.** Dominant, efficient and resourceful (dominant +0.4, efficient +0.8, resourceful +0.3 standard
deviations): 8 points against 4.24 expected (+3.76), round of 16 (1.35 stages beyond the expected stage).
Panama 1-4 Ireland: Ireland 37% field tilt and 48% dominance, but 63% of the chances (1.98 xG against 1.14).

## How sure

- Other definitions (men): every variant keeps the sign. Dominant from raw dominance (whole match) +0.43; from
  chances share alone +0.51 (level score +0.53), field tilt alone +0.27 (level score +0.48), contests alone +0.06
  (level score +0.08). Efficient from conversion alone +0.40, security alone
  +0.46. Resourceful from defensive work alone +0.33, running without the ball alone +0.42.
- Group-stage matches only: dominant +0.53, efficient +0.50, resourceful +0.44 (all clear).
- Without the strongest quarter of teams by Elo: +0.56, +0.47, +0.46 (all clear).
- Profile labels: 99% unchanged when any one team is left out (women 96%); 71% unchanged with the median instead
  of the mean as the threshold (women 83%).
- Strength baseline: all 72 teams matched to Elo; the higher-rated team won 41 of 58 decisive men's group matches
  and 26 of 33 women's. On senior World Cups the expectation model beats base rates in 9 of 10 editions.

## Level-score dominance (method change, applied to U-17 and senior)

A team that leads gives up field tilt and chances, so a share of the whole match mixes how well a team played
with the score it had. Dominance is now counted only while the score is level (periods 1-2; empty with under 10
level minutes, 13% of U-17 and 10% of senior team-matches). Regressing the score out was not used: better teams
score first and then lead, so the lead partly measures quality. Same code, same definition, both levels.

| Pooled team-match model, points above expectation per match per standard deviation (95% interval) | U-17 men | U-17 women | Senior men | Senior women |
|---|---|---|---|---|
| Dominance, whole match | +0.36 (+0.23 to +0.49) | +0.24 (+0.02 to +0.45) | +0.06 (-0.03 to +0.16) | +0.18 (+0.10 to +0.26) |
| Dominance, level score | +0.54 (+0.42 to +0.66) | +0.27 (+0.05 to +0.48) | +0.34 (+0.24 to +0.44) | +0.31 (+0.22 to +0.40) |
| Field tilt, whole match | +0.17 (+0.03 to +0.32) | +0.05 (-0.18 to +0.28) | -0.12 (-0.23 to -0.02) | +0.07 (-0.02 to +0.17) |
| Field tilt, level score | +0.45 (+0.31 to +0.60) | +0.17 (-0.09 to +0.42) | +0.20 (+0.09 to +0.31) | +0.22 (+0.13 to +0.31) |
| Chances share, level score | +0.52 (+0.38 to +0.65) | +0.35 (+0.15 to +0.56) | +0.38 (+0.29 to +0.47) | +0.36 (+0.26 to +0.46) |
| Conversion | +0.44 (+0.32 to +0.57) | +0.22 (-0.11 to +0.56) | +0.30 (+0.21 to +0.39) | +0.23 (+0.15 to +0.31) |
| Security (xG conceded per entry; lower is better) | -0.37 (-0.51 to -0.23) | -0.30 (-0.47 to -0.13) | -0.26 (-0.34 to -0.17) | -0.23 (-0.34 to -0.12) |
| Defensive work per point of dominance (lower is better) | -0.21 (-0.33 to -0.08) | -0.19 (-0.39 to 0.00) | +0.03 (-0.06 to +0.13) | -0.14 (-0.21 to -0.07) |

Measure standardised within its tournament, tournament effects, standard errors clustered by team within
tournament. U-17: 208 men's and 104 women's team-matches (48 and 24 teams, one tournament each). Senior: 628 men's
team-matches (152 team-tournaments, 6 tournaments) and 356 women's (88, 4 tournaments); level-score rows are
fewer where a match had under 10 level minutes. Level-score dominance has a positive pooled effect in each of the
10 senior tournaments.

U-17 gate after the change (men): dominant +0.43 to +0.50, repeatability 0.79 to 0.63, first matches predict the
rest +0.32 to +0.28; efficient and resourceful unchanged. Women: dominant +0.12 to +0.19, not clear. Women's
sensitivity: dominant keeps its sign in 7 of 9 variants (level-score contests -0.04, whole-match field tilt -0.05).

## Senior tournaments (second lens, every figure labelled by tournament)

Data: StatsBomb open data, 10 tournaments, 492 matches with events (men: World Cups 2018 and 2022, Euro 2020 and
2024, AFCON 2023, Copa America 2024; women: World Cups 2019 and 2023, Euros 2022 and 2025), 240 team-tournaments.
Goals reconcile with every score. Open data has no OBV, no phases and no tracking.

**Profiles.** Dominant, efficient and resourceful scores for every senior team-tournament, standardised within the
tournament; resourceful is defensive work per point of dominance only (no running in open data).

| Senior men (152 team-tournaments) | Teams | Points above expectation per match (95%) | Share above expectation |
|---|---|---|---|
| Dominant, efficient, resourceful | 39 | +0.13 (-0.03 to +0.29) | 51% |
| Less dominant, less efficient, costly | 31 | -0.32 (-0.54 to -0.10) | 35% |
| Less dominant, less efficient, resourceful | 15 | -0.25 (-0.46 to -0.06) | 27% |
| Less dominant, efficient, resourceful | 8 | -0.32 (-0.52 to -0.08) | 25% |

| Senior women (88 team-tournaments) | Teams | Points above expectation per match (95%) | Share above expectation |
|---|---|---|---|
| Dominant, efficient, resourceful | 26 | 0.00 (-0.26 to +0.23) | 54% |
| Less dominant, less efficient, costly | 22 | -0.18 (-0.41 to +0.06) | 36% |

Rank correlation of each score with points above expectation per team-tournament, by tournament (16 to 32
teams): the interval excludes zero for efficient at AFCON 2023 (+0.56) and World Cup 2018 (+0.35), for dominant at
Euro 2024 (+0.38); no other score-tournament pair is clear. Match-level repeatability (0.5 bar): dominant passes in
7 of 10 tournaments, efficient in 2, resourceful in 6.

**Proxy for running and phases (events to FIFA report and PFF tracking figures).** Trained on U-17 men's matches,
tested on the World Cup 2022 men's and 2023 women's FIFA post-match reports (no extra time; 118 and 120
team-matches) and the PFF tracking of 21 World Cup 2022 matches (38 team-matches). Standardised within the
tournament; passes when correlation is at least 0.5 and out-of-sample R-squared above zero on every test set.

| Measure | World Cup 2022 report | Women's World Cup 2023 report | Passes |
|---|---|---|---|
| Pressures applied | r 0.89 | r 0.92 | yes |
| Completed line breaks | r 0.86 | r 0.87 | yes |
| Phases: final third / low block / mid block | r 0.85 / 0.88 / 0.67 | r 0.88 / 0.89 / 0.73 | yes |
| Phases: build-up opposed / high press | r 0.57 / 0.54 | r 0.70 / 0.52 | yes |
| Phase: counter-attack | r 0.62 | r 0.48 | no |
| Forced turnovers | r 0.28 | r 0.33 | no |
| Total distance | r 0.15 (PFF 0.22) | r 0.48 | no |
| High-speed running; high-speed running without the ball (PFF) | r 0.16; 0.15 | not in report | no |

U-17 cross-validated R-squared for distance 0.24, high-speed running 0.00, without the ball 0.23. Running measures
are not estimated for senior teams.

**Reports and tracking.** FIFA post-match reports read for 64 of 64 matches at the men's World Cup 2022 and 64 of
64 at the women's World Cup 2023 (goals match every score). Their fast-running figure is not the U-17 zone 4
(20-25 km/h): report "high speed" averages 15.2 km per team-match against 5.3 km for U-17 zone 4 and 3.2 km for PFF
20-25 km/h. The 2023 women's reports give "Zone 4, 19-23 km/h". PFF broadcast tracking (21 of 64 matches in the
download) reads 16% below FIFA total distance (r 0.70 over 42 team-matches), so it ranks and tests but sets no level.

## The three points (A, B and C test the answer)

Teams above against below their Elo expectation, in standard deviations, after accounting for strength
(`profile_comparison`; grouped by `models.answer.point_verdicts`). "Clear" means the 95% interval excludes zero.

**Dominance: control pays off through the chances, not the duels (clear in both tournaments).**
Chances share men +1.04 (+0.59 to +1.48), women +0.91 (+0.13 to +1.62); field tilt men +0.73; overall dominance
men +0.89. Contests won: no clear difference in either tournament (men +0.34, women +0.53).

**Resourcefulness: it is not how much a team spends but what each point of control costs (clear in both).**
- Cost per point of dominance: defensive work -0.68 in both tournaments (men -1.19 to -0.24, women -1.43 to
  -0.04); high-speed running without the ball men -0.62 (-1.16 to -0.21).
- Spent: running (total distance, high-speed running, sprinting), pressing (pressures, per minute of opponent
  possession), defensive actions and squad rotation (minutes outside the most-used 11, starters changed, spread of
  running): no clear difference in either tournament. The exception: men's teams that beat their strength had more
  of the ball (possession share +0.55, +0.02 to +1.06), only just clear; women not clear.

**Efficiency: what the control produced (clear in both).**
Security (xG conceded per opponent entry) men -0.94 (-1.39 to -0.49), women -1.20 (clear after accounting for
strength); top-2 players' share of xG + xA men -0.75 (chances spread across more players); spread of chances
across zones men +0.55 (after accounting for strength). Conversion (xG per unit of field tilt): no clear difference.

Playing-style clusters (possession, pressing, FIFA phases) were tried first: only one small men's group (6 teams)
stood out, below expectation.

## Formations (from tracking, Emmanuel Gyamfi's method)

Average outfield positions per 5-minute window, with and without the ball (101 men's matches), grouped into lines
by Jenks natural breaks on depth, the number of lines by the goodness of variance fit. Without the ball the most
common shapes are 4-2-3-1, 4-4-2, 4-3-3 and 5-4-1. The detected back line agrees with the StatsBomb listed
formation in 70% of team-matches; a listed back three is often detected as a back five (wing-backs drop). Shapes
change from window to window (the main shape covers about a third of a match's windows), so formations describe
shape, not a fixed label.

## Data and what was left out

- StatsBomb: men 104 matches, 307,480 events, 48 teams; women 52 matches, 159,256 events, 24 teams; goals reconcile
  with every score.
- Men: FIFA physical files and broadcast tracking each cover 103 of 104 matches (M27 has no physical file, M73 no
  tracking). Two matches (M81 Ireland v Canada, 70%; M95, 39%) had more than 30% of player positions filled in by
  the provider and are left out of the tracking measures. Tracking distance is within 2% of FIFA for every team;
  188 of 206 halves sync events to tracking within 5 yards (median 3.5).
- Penalty shootouts are left out of performance; shootout results count for progression.

## Limits

- Senior Elo stands in for under-17 strength.
- Few teams per profile: intervals are wide; this is association, not cause.
- Efficiency is not repeatable from match to match; the women's tournament (24 teams, no tracking) is not clear.
- Later matches only include teams still in the tournament (survivor effect); the out-of-sample test uses each
  team's own first and later matches.

## Questions a reader may ask

- **Is this just strong teams being good?** No: every outcome is points above the team's own Elo expectation, and
  the result holds with the strongest quarter of teams left out.
- **Is it luck?** The scores repeat from match to match, and measured in a team's first matches they predict its
  later results.
- **Does the definition matter?** Every variant keeps the sign; the chances part of dominance carries the most.
- **Why not just territory?** Field tilt over the whole match goes with beating expectation more weakly (+0.27) than
  the share of the chances (+0.51); Ireland beat Panama 4-1 with 37% field tilt and 63% of the chances.
- **What would a coach do?** After each group match, check the three scores: dominant at a low cost is the profile
  that goes further than strength predicts; if dominance costs too much running and defensive work, change how
  and where the team wins the ball before the knockouts.
