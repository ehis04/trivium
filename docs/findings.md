# Findings: tactical profiles

Every team gets a tactical profile: how it controls a match, how it turns the ball into progress and chances,
what that costs, and what its style is. The profile is judged by how well it describes play (repeatable from
match to match, tells teams apart, gives a coach something to act on), never by whether it predicts results.
A team that played better than its opponent and lost has succeeded by this standard. Results against Elo
expectation appear last, as context. Team level only; U-17 men 48 teams, U-17 women 24, senior 240
team-tournaments in 10 tournaments. Numbers come from the build of 24 November 2026 (`measure_quality`,
`tactical_profile_*`, `tactical_character`, `tactical_instructions`, `performance_*`, and the `senior_`
versions).

## The profile

| Part | Built from | Reads as |
|---|---|---|
| Dominant | contests won, field tilt and share of non-penalty xG, counted while the score is level | how much of the match the team controlled |
| Efficient | own-third pass retention, progressive pass success, final-third pass share | secure build-up, progress that keeps the ball, creation in the final third; finishing is not scored |
| Resourceful | defensive actions per point of dominance (U-17 men also high-speed running without the ball per point) | the same control at a lower cost |
| Character | build-up: Patient, Mixed or Direct (passes per possession, long forward pass share); press: High press, Balanced or Low block (high regain share, passes allowed per defensive action) | how the team plays |
| Adjusted | each score with the part explained by Elo removed | dominant, efficient or resourceful for a team of that strength |
| Verdict | the team's control and creation minus its opponent's in the same match, with the result | earned, deserved better, fortunate and the rest |

All scores are standardised within the tournament. Character thresholds are +0.5 and -0.5 standard deviations.

## Are the measures sound?

A style is a team trait only if it repeats. Split-half reliability (random halves of each team's matches,
Spearman-Brown corrected; the bar is 0.5) and the share of variance that lies between teams, median over
tournaments:

| Measure | Role | U-17 reliability | Senior reliability | Senior tournaments at the bar | Between-team share, U-17 / senior |
|---|---|---|---|---|---|
| Passes per possession | character | 0.76 | 0.70 | 80% | 0.43 / 0.36 |
| Long forward pass share | character | 0.76 | 0.66 | 80% | 0.48 / 0.37 |
| Progressive pass success | efficient | 0.69 | 0.64 | 70% | 0.39 / 0.38 |
| Own-third pass retention | efficient | 0.71 | 0.62 | 70% | 0.38 / 0.33 |
| Dominance while level | dominant | 0.63 | 0.59 | 80% | 0.31 / 0.31 |
| Final-third pass share | efficient | 0.62 | 0.56 | 60% | 0.30 / 0.25 |
| Defensive work per point of dominance | resourceful | 0.75 | 0.50 | 50% | 0.51 / 0.31 |
| Press height (share of regains in the opponent half) | character | 0.60 | 0.51 | 50% | 0.27 / 0.22 |

What did not repeat, and was replaced: conversion (xG per unit of field tilt) -0.01 U-17 and 0.12 senior;
security (xG conceded per opponent entry) 0.35 and 0.15; possession-based rates over a dozen possessions per
match, such as build-up success rate (a possession with 3 passes in the own third that reaches the middle
third) 0.24 and 0.14, middle-third progression 0.27 and 0.16, shots per final-third entry 0.24 and 0.10, xG per
entry 0.23 and 0.21; and final-third entries per 100 possessions 0.58 and 0.39 (kept as a descriptor). Rates
built on many passes repeat; rates built on a few possessions or on finishing do not.

Repeatability of the three scores (match level, Spearman-Brown, bar 0.5): U-17 men dominant 0.63, efficient
0.77 (0.44 with conversion and security), resourceful 0.83; U-17 women 0.62, 0.47 (0.33 before; just under the
bar, 24 teams), 0.72. Senior, median over 10 tournaments: dominant 0.58, efficient 0.69, resourceful 0.56, each
at the bar in 70%, 70% and 60% of the tournaments.

## Profiles at both levels

The raw scores are correlated (senior 0.73 to 0.79, U-17 0.74 to 0.85) because stronger teams do well on all
three, so a raw profile partly says "stronger or weaker". Adjusted for Elo the correlations fall to 0.46 to 0.57
for senior and 0.55 to 0.75 for U-17, and the adjusted profile separates teams of equal strength. Adjusted
senior profiles: dominant, efficient and resourceful 63 teams; less dominant, less efficient and costly 54;
dominant, less efficient, resourceful 30; dominant, less efficient, costly 22; less dominant, efficient,
resourceful 22; less dominant, less efficient, resourceful 19; less dominant, efficient, costly 18; dominant,
efficient, costly 12.

Character, senior (240): Mixed and Balanced 49, Patient and High press 38, Direct and Low block 37, Direct and
Balanced 32, Patient and Balanced 29, Mixed and High press 28, Mixed and Low block 17, Direct and High press 6,
Patient and Low block 4. U-17 (72): Mixed and Balanced 17, Mixed and High press 13, Patient and High press 11,
Direct and Balanced 10, Direct and Low block 9, Patient and Balanced 5, Mixed and Low block 5, one each of
Direct and High press and Patient and Low block.

Ireland (U-17 men): dominant +0.41, efficient -0.02, resourceful +0.32 standard deviations (Dominant, less
efficient, resourceful); adjusted for strength +0.90, +0.48 and +0.84, all three high.

## Performance by process standard

Verdict per team-match. The margin is the team's performance (mean of control and creation, standardised)
minus its opponent's; 0.5 standard deviations or more is clear.

| Verdict | Senior team-matches | Mean xG difference, share ahead on xG | U-17 team-matches | Mean xG difference, share ahead on xG |
|---|---|---|---|---|
| Earned (clear margin, won) | 240 | +1.20, 90% | 79 | +1.82, 92% |
| Deserved more (clear margin, drew) | 81 | +0.70, 88% | 23 | +0.83, 74% |
| Deserved better (clear margin, lost) | 64 | +0.47, 70% | 12 | +0.42, 83% |
| Even | 214 | 0.00, 50% | 84 | 0.00, 50% |
| Fortunate (outplayed, won) | 64 | -0.47, 30% | 12 | -0.42, 17% |
| Held on (outplayed, drew) | 81 | -0.70, 12% | 23 | -0.83, 26% |
| Outplayed (lost) | 240 | -1.20, 10% | 79 | -1.82, 8% |

The verdict follows real chance quality (xG is one third of the control part and none of the creation part).
43% of senior team-tournaments had at least one match that deserved more or better. Germany at the 2018 World
Cup had the largest average margin (+2.27 over 3 matches) and two matches that deserved better, and went out
in the group.

## Instructions for a coach

Sixteen rules over seven topics (build-up, progression, creation, control, cost, style, press). A rule fires when
a team is at least 0.75 standard deviations from the tournament average on a measure that repeats; the three
strongest signals, one per topic, are kept, each with the team's value and the tournament average. Senior: 225 of
240 team-tournaments have at least one instruction and 145 have three. U-17: 61 of 72 and 31.

Example, Morocco at the 2022 World Cup (Direct and Low block): "They defend deep: only 29% of their regains come
in your half (average 38%). Be patient and use width to find gaps." and "Stay compact in the middle third: only
12% of their passes are made in the final third (average 17%). Limited attacking presence."

## Context: results against Elo expectation (not the goal)

Points above expectation come from a leave-team-out ordered logit on the Elo gap. Rank correlation of each score
with points above expectation per team-tournament (95% interval), repeatability and whether a team's first
matches predict the rest:

| U-17 score | Spearman | Repeatable | First matches predict the rest |
|---|---|---|---|
| Men, dominant | +0.50 (+0.27 to +0.68) | 0.63 | +0.28 (+0.01 to +0.52), yes |
| Men, efficient | +0.27 (+0.04 to +0.49) | 0.77 | +0.21 (-0.08 to +0.45) |
| Men, resourceful | +0.41 (+0.19 to +0.61) | 0.83 | +0.31 (+0.02 to +0.55), yes |
| Women, dominant | +0.19 (-0.22 to +0.55) | 0.62 | +0.33 (-0.12 to +0.63) |
| Women, efficient | +0.03 (-0.33 to +0.37) | 0.47 | +0.11 (-0.30 to +0.50) |
| Women, resourceful | +0.24 (-0.16 to +0.58) | 0.72 | +0.17 (-0.33 to +0.56) |

U-17 men by profile: dominant, efficient, resourceful 18 teams, +0.19 points per match above expectation (-0.12
to +0.49), 12 of 18 above it; less dominant and less efficient and costly 9 teams, -0.64 (-0.88 to -0.43), none
above. Men, group-stage matches only: dominant +0.53, efficient +0.31, resourceful +0.44; without the strongest
quarter of teams by Elo: +0.56, +0.31, +0.46. Profile labels unchanged when one team is left out: 97% men, 96%
women; with the median as the threshold 77% and 83%.

Forecast tests against a rating (earlier work, reported as context): a team's earlier play adds about nothing to
Elo for senior results, and adds most where the rating is weakest (U-17 +8% in ranked probability score, women's
leagues +4%, men's leagues +1%, senior tournaments about 0). An earlier profile index (with conversion and security) does predict how a team plays
next beyond its rating: next-match xG difference, senior tournaments +5.3% (+0.5 to +10.1), U-17 +28.8% (+13.3
to +47.4). These are secondary checks; the project does not forecast results.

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
tournament; resourceful is defensive work per point of dominance only (no running in open data). Profiles with at
least 8 teams, points above expectation as context:

| Senior men (152 team-tournaments) | Teams | Points above expectation per match (95%) | Share above expectation |
|---|---|---|---|
| Dominant, less efficient, resourceful | 9 | +0.22 (-0.00 to +0.47) | 67% |
| Dominant, efficient, resourceful | 56 | -0.01 (-0.17 to +0.15) | 48% |
| Less dominant, less efficient, costly | 50 | -0.13 (-0.30 to +0.04) | 46% |
| Less dominant, less efficient, resourceful | 12 | -0.15 (-0.36 to +0.06) | 42% |
| Less dominant, efficient, resourceful | 11 | -0.42 (-0.61 to -0.22) | 9% |

| Senior women (88 team-tournaments) | Teams | Points above expectation per match (95%) | Share above expectation |
|---|---|---|---|
| Dominant, efficient, resourceful | 36 | -0.07 (-0.27 to +0.12) | 44% |
| Less dominant, less efficient, costly | 26 | -0.12 (-0.32 to +0.09) | 38% |
| Less dominant, less efficient, resourceful | 8 | -0.42 (-1.07 to +0.14) | 38% |

Rank correlation of each score with points above expectation per team-tournament, by tournament (16 to 32
teams): the interval excludes zero only for dominant at Euro 2024 (+0.38). Match-level repeatability (0.5 bar):
dominant passes in 7 of 10 tournaments, efficient in 7, resourceful in 6.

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

- Senior Elo stands in for under-17 strength, and is context only: scores are also shown adjusted for it.
- Few teams per tournament (16 to 48): intervals are wide. Profiles describe play; they say nothing about cause.
- Open data (senior) has events only: no running, no phases of play, no tracking. Senior resourcefulness is defensive
  work per point of dominance only; the running measures exist for U-17 men.
- Possession-based rates (build-up success, shots per entry) and finishing do not repeat from match to match and
  are not scored. Creation is measured through where passing happens and how forward passes arrive.
- The U-17 women's efficient score repeats at 0.47, just under the 0.5 bar (24 teams, 52 matches).
- A verdict compares two teams in one match on process; it is not a claim about what the score should have been.
- Instructions describe an opponent's measured tendencies in this tournament; they are not tested against how
  matches then went.
- Later matches only include teams still in the tournament (survivor effect).

## Questions a reader may ask

- **Is a profile just a strength rating?** Partly: raw scores correlate 0.73 to 0.79 with each other for senior
  teams. The adjusted scores remove the part Elo explains (correlations 0.46 to 0.57), so they compare teams of
  equal strength.
- **Does a profile repeat, or is it noise?** Every scored measure repeats from match to match (0.56 to 0.70 for
  senior; 0.62 to 0.76 for U-17), and the measures that did not were replaced.
- **Why is finishing not in efficiency?** Conversion repeats at -0.01 (U-17) and 0.12 (senior): it is mostly luck.
  Efficiency is secure build-up, progress that keeps the ball and creation in the final third.
- **What if a team plays well and loses?** It counts as a good performance: 145 senior team-matches were lost (64)
  or drawn (81) after a clear process margin, and the team also had the better chances in 70% of the lost ones and
  88% of the drawn ones.
- **What would a coach do?** Read the opponent's character and the instructions: for example, against a Direct and
  Low block team that makes few passes in the final third, stay compact in the middle third and use width to find
  gaps; against a team that keeps only 70% of its own-third passes, press its build-up.
