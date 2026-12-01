# Findings: tactical profiles

Every team gets a tactical profile: how it controls a match, how it turns the ball into progress and chances,
what that costs, and what its style is. The profile is judged by how well it describes play (repeatable from
match to match, tells teams apart, gives a coach something to act on), never by whether it predicts results.
A team that played better than its opponent and lost has succeeded by this standard. Results against Elo
expectation appear last, as context. Team level only; U-17 men 48 teams, U-17 women 24, senior 240
team-tournaments in 10 tournaments. Numbers come from the builds of 24 to 26 November 2026 (`measure_quality`,
`tactical_profile_*`, `tactical_character`, `tactical_instructions`, `performance_*`, and the `senior_`
versions).

## The profile

| Part | Built from | Reads as |
|---|---|---|
| Dominant | contests won, field tilt and share of non-penalty xG, counted while the score is level | how much of the match the team controlled |
| Efficient | build-up (own-third pass retention, completion of forward passes from the own third), progression (progressive pass success), creation (final-third pass share), equal weight per concept | secure build-up, progress that keeps the ball, creation in the final third; finishing is not scored |
| Resourceful | cost (defensive actions per point of dominance; U-17 men also high-speed running without the ball per point) and what the defending achieves (how rarely the opponent reaches the final third), equal weight | the same control at a lower cost |
| Character | build-up: Patient, Mixed or Direct (passes per possession, long forward pass share); press: High press, Balanced or Low block (press height, passes allowed per defensive action) | how the team plays |
| Adjusted | each score with the part explained by Elo removed | dominant, efficient or resourceful for a team of that strength |
| Verdict | the team's control and efficiency minus its opponent's in the same match, with the result | earned, deserved better, fortunate and the rest |

All scores are standardised within the tournament, and a rate is pooled over a team's matches (its counts added up, so
a match with three events does not weigh as much as one with thirty). Character thresholds are +0.5 and -0.5
standard deviations.

## Are the measures sound?

A style is a team trait only if it repeats. Each measure's definition was chosen by a search: 133
variations of build-up, progression, creation and defending (sequences of 2 to 5 passes inside three different zones with
different success tests; pass completion by zone, forward gain and pressure; shares of forward and long passes;
possession reach; what the opponent is allowed to do; pressing and regain rates) were scored on every tournament
(table `variant_search`). The senior men's tournaments chose; the senior women's and U-17 data confirmed.
Repeatability is split-half reliability over random halves of a team's matches (rates pooled, Spearman-Brown
corrected; bar 0.5); distinctness is the share of match-level variance that lies between teams.

| Measure | Role | U-17 reliability | Senior reliability | Senior tournaments at the bar | Between-team share, U-17 / senior |
|---|---|---|---|---|---|
| Own-third pass retention | efficient (build-up) | 0.72 | 0.63 | 70% | 0.38 / 0.33 |
| Own-third forward pass completion | efficient (build-up) | 0.65 | 0.61 | 70% | 0.34 / 0.34 |
| Progressive pass success | efficient (progression) | 0.69 | 0.64 | 70% | 0.39 / 0.38 |
| Final-third pass share | efficient (creation) | 0.59 | 0.55 | 60% | 0.30 / 0.25 |
| Dominance while level | dominant | 0.63 | 0.59 | 80% | 0.31 / 0.31 |
| Defensive work per point of dominance | resourceful (cost) | 0.75 | 0.51 | 50% | 0.51 / 0.31 |
| Opponent final-third reach rate | resourceful (defending) | 0.71 | 0.51 | 60% | 0.40 / 0.27 |
| Passes per possession | character (build-up) | 0.76 | 0.70 | 80% | 0.43 / 0.36 |
| Long forward pass share | character (build-up) | 0.76 | 0.66 | 80% | 0.48 / 0.37 |

The idea of a build-up as a sequence (a possession with several passes in the own third that keeps the ball and
progresses) was searched in 36 variations (2 to 5 passes; zones to 33, 40 or 48 yards; success as leaving the zone,
reaching 60 or 80 yards, or the average furthest point). As a yes/no success it does not repeat (3 passes in the
own third reaching the middle third: reliability -0.02 senior men, 0.18 senior women, 0.15 U-17); the best form, the
average furthest point reached after 2 passes inside 48 yards, reaches 0.45 senior men, 0.46 senior women and 0.54
U-17, below the bar for senior men. The same idea measured on passes does repeat (forward passes completed from the
own third: 0.59 senior men, 0.63 senior women, 0.65 U-17; all own-third passes: 0.64, 0.64, 0.71), and these are
the build-up measures used.

What was tried and left out: conversion (xG per unit of field tilt) -0.01 U-17 and 0.12 senior, security (xG conceded
per opponent entry) 0.35 and 0.15, possession-based rates over a dozen possessions a match (shots per entry 0.24
and 0.10, middle-third progression 0.27 and 0.16), box entries per pass (0.16 senior men), average gain
per pass (0.49 senior men), possessions reaching the penalty-area zone (0.48), and the opponent's middle-third
completion. More parts did not help: a seven-part efficient score repeated at 0.54 for senior men, the four-part one at
0.61. A rate that depends on few events or on finishing does not repeat; rates built on many passes do.

Repeatability of the three scores (halves of each team's matches, each half giving the full profile; bar 0.5):
U-17 men dominant 0.57, efficient 0.77, resourceful
0.83; U-17 women 0.60, 0.61,
0.74. Senior, median over 10 tournaments: dominant 0.57, efficient
0.67, resourceful 0.58, at the bar in 80%,
90% and 80% of the tournaments.

## Profiles at both levels

The raw scores are correlated (senior 0.74 to 0.81, U-17 0.72 to 0.88) because stronger
teams do well on all three, so a raw profile partly says "stronger or weaker". Adjusted for Elo the correlations fall to
0.48 to 0.62 for senior and 0.52 to 0.79 for U-17, and the adjusted profile separates teams of equal
strength. Adjusted senior profiles: dominant, efficient, resourceful 64; less dominant, less efficient, costly 61; dominant, less efficient, resourceful 31; less dominant, efficient, resourceful 20; dominant, less efficient, costly 19; less dominant, efficient, costly 17; less dominant, less efficient, resourceful 15; dominant, efficient, costly 13.

Character, senior (240): Mixed and Balanced 47, Patient and High press 39, Direct and Low block 39, Patient and Balanced 31, Direct and Balanced 29, Mixed and High press 29, Mixed and Low block 16, Direct and High press 6, Patient and Low block 4. U-17 (72): Mixed and Balanced 17, Patient and High press 14, Mixed and High press 11, Direct and Balanced 10, Direct and Low block 9, Mixed and Low block 5, Patient and Balanced 4, Direct and High press 1, Patient and Low block 1.

Ireland (U-17 men): dominant +0.41, efficient -0.16, resourceful +0.28 standard deviations
(Dominant, less efficient, resourceful); adjusted for strength +0.90, +0.31 and +0.87
(Dominant, efficient, resourceful).

## Performance by process standard

Verdict per team-match. The margin is the team's performance (mean of control and efficiency, standardised) minus its
opponent's; 0.5 standard deviations or more is clear.

| Verdict | Senior team-matches | Mean xG difference, share ahead on xG | U-17 team-matches | Mean xG difference, share ahead on xG |
|---|---|---|---|---|
| Earned (clear margin, won) | 239 | +1.20, 90% | 79 | +1.82, 92% |
| Deserved more (clear margin, drew) | 82 | +0.70, 88% | 23 | +0.83, 74% |
| Deserved better (clear margin, lost) | 65 | +0.44, 68% | 11 | +0.39, 82% |
| Even | 212 | +0.00, 50% | 86 | +0.00, 50% |
| Fortunate (outplayed, won) | 65 | -0.44, 32% | 11 | -0.39, 18% |
| Held on (outplayed, drew) | 82 | -0.70, 12% | 23 | -0.83, 26% |
| Outplayed (lost) | 239 | -1.20, 10% | 79 | -1.82, 8% |

The verdict follows real chance quality (xG is one third of the control part and none of the efficiency part).
43% of senior team-tournaments had at least one match that deserved more or better. Spain at the
EURO2020 had the largest average margin (+2.60 over 6 matches).
Germany at the 2018 World Cup had a margin of +2.23 over 3 matches and two matches that deserved better, and went out
in the group.

## Instructions for a coach

20 rules over eight topics (build-up, progression, creation, control, defence, cost, style, press). A rule fires when a team
is at least 0.75 standard deviations from the tournament average on a measure that repeats (median reliability 0.5 or
more in both families); the three strongest signals, one per topic, are kept, each with the team's value and the
tournament average. Senior: 233 of 240 team-tournaments have at least one instruction and 173 have three. U-17:
64 of 72 and 39. Stability: a rule that fires on one half of a team's matches fires again on the other half
43% of the time for senior teams (23% by chance) and 46% for U-17 (21%).

Example, Morocco at the 2022 World Cup (Direct and Low block): "They defend deep: only 29% of their regains come in your half (average 38%). Be patient and use width to find gaps." "Stay compact in the middle third: only 13% of their passes are made in the final third (average 17%). Limited attacking presence."

## Added on 27 November 2026

Everything below keeps the same bars as before; each rule was set before its result was seen unless stated.

**Euro 2016, from a second event provider (Wyscout public data, CC BY 4.0).** Both providers cover the 2018 World Cup
(128 team-matches paired). A measure agrees when it correlates 0.7 or more per match and per team: 10 of 16 do
(field tilt 0.98, chances share 0.92, level-score dominance 0.96, final-third pass share 0.88, own-third retention
0.70, progressive pass success 0.74, defensive work per point 0.81, passes per possession 0.91, long forward share
0.88, passes allowed per defensive action 0.84). Contests won (0.48), forward completion from the own third (0.63),
the opponent's reach rate (0.67), high regain share (0.65), progressive pass share (0.66) and entries (0.64) do not and
are left out. Scores built from the agreeing measures match the first provider's scores over teams: dominant 0.96,
efficient 0.87, resourceful 0.81. Match verdicts, checked the same way: margin 0.92, same verdict in 80% of
team-matches, opposite side in 2%. Chances use an expected-goals model fitted on the open-data open-play shots.

**World Cup 2026, from the published match reports (104 of 104; scores equal a public results list).** Team pages of
the 2022, 2023 and 2026 reports are read (key figures, phases, line breaks, line heights and widths, pressure, set
plays). A ridge model learns each event measure from both teams' report figures on the 2022 men's tournament and is
tested on held-out 2022 matches and on the 2023 women's tournament (bar 0.7 on both, per match). Eight measures pass;
level-score dominance (0.65, 0.79), final-third pass share (0.69, 0.81), the opponent's reach rate (0.69, 0.91) and
high regain share (0.65, 0.77) do not. Scores from the passing measures: efficient 0.88 and 0.92, resourceful 0.78 and
0.86; control is not scored and there are no verdicts. Efficient and resourceful estimates correlate strongly with each
other within 2026. The report figures shown on team pages are the reports' own and repeat at 0.5 or more over the three
tournaments (20 figures, for example midfield build-up length 0.75, passes 0.73, mid-block line height 0.59). Advice
for 2026 uses only these figures and has not been tested against later matches.

**Matchup readings on held-out matches (492 senior matches).** Both teams are described from their other matches in the
tournament, including later ones, and the held-out match is checked for the pattern the rule names. Share of called
edges on the predicted side of the tournament average (95% interval) and correlation: control 78% (73 to 82), 0.59;
build-up against the press 72% (68 to 75), 0.51; getting forward 71% (67 to 74), 0.49; chances created and allowed 70%
(67 to 74), 0.45. In all four the opponent's profile adds to the attacking side's own (correlation up by 0.10 to 0.25).
Width read from both sides did worse than the attacking side alone, so the rule reads the attacking side only, a
change made after seeing the result (with the calibrated width below: 61% and 0.32 against 74% and 0.51). The
sentences, the pitch projection and the sliders are not tested. Strong teams tend to score high on several themes, so
part of each figure is strength.

**Space in behind: contradicted and replaced (1 December 2026).** The reading said a high line facing a direct side was
at risk from balls over the top. Against high lines the same attacking team played a much larger share of long forward
passes (+0.62 standard deviations against deep lines, 95% interval 0.49 to 0.74) but fewer of them arrived (-0.42,
-0.57 to -0.28; 203 and 174 team-matches). Ten outcomes under three rules found support only for how often the ball
goes long. The reading is now "Going long": 85% of 168 calls on the predicted side (79 to 90), correlation 0.53, with
the opponent adding 0.11. The two line-height instructions say what the data shows. It was chosen after looking, and
confirmed on a random half of the matches (82%).

**Advice from match reports.** A report-based rule that fires on one half of a team's matches fires again on the other
half 43% of the time against 22% by chance (2022, 2023 and 2026 reports together), the same standard as the event rules.

**Likely ranges.** A team's matches are redrawn with replacement and each score placed on the tournament's own scale.
The middle 80% spans a median 1.1 standard deviations for senior teams (0.9 U-17); 58% of senior team scores are
clearly above or below average.

**Opponent adjustment: not adopted.** Removing the opponent's usual effect raised split-half reliability by up to 0.24,
but predicting a held-out match from the adjusted average was worse or no better for 10 of 11 measures (21 of 22
settings). The rise comes from a shared schedule within groups. One setting passed (defensive work per point, half
strength, error down 3%); with 22 settings tried it is not enough to change a score.

**Set pieces and transitions.** Of 12 measures defined first, only throw-ins kept repeated (0.59). About 35 further
definitions found one more: time on the ball after winning it in open play (0.55 overall; 0.49 men, 0.62 women, so
marginal). Corner conversion, set-piece chance quality, counter-attack share, shots after winning the ball and winning
it straight back did not repeat (-0.10 to 0.40). The two that pass are shown as descriptors and enter no score.

## Publishing the results

`trivium export` writes an allow-listed bundle of team, tournament and position-group tables outside the repository.
A read-only data service serves it to the web app. The question box answers from the same tables, with one monthly
spend cap for the whole service. The matchup readings, pitch projection and what-if sliders in the web app are fixed
rules applied to two profiles; see "Matchup readings on held-out matches" for what has been tested.

## Context: results against Elo expectation (not the goal)

Points above expectation come from a leave-team-out ordered logit on the Elo gap. Rank correlation of each score
with points above expectation per team-tournament (95% interval), repeatability and whether a team's first
matches predict the rest:

| U-17 score | Spearman | Repeatable | First matches predict the rest |
|---|---|---|---|
| Men, dominant | +0.50 (+0.27 to +0.68) | 0.57 | +0.28 (+0.01 to +0.52), yes |
| Men, efficient | +0.23 (-0.02 to +0.46) | 0.77 | +0.20 (-0.09 to +0.44) |
| Men, resourceful | +0.36 (+0.12 to +0.59) | 0.83 | +0.29 (-0.01 to +0.52) |
| Women, dominant | +0.19 (-0.22 to +0.55) | 0.60 | +0.33 (-0.12 to +0.63) |
| Women, efficient | -0.04 (-0.41 to +0.32) | 0.61 | +0.11 (-0.30 to +0.50) |
| Women, resourceful | -0.01 (-0.43 to +0.37) | 0.74 | +0.09 (-0.43 to +0.50) |

U-17 men by profile: dominant, efficient, resourceful 20 teams, +0.13 points per match above expectation (-0.15
to +0.41), 12 of 20 above it; less dominant, less efficient and costly 11 teams, -0.56 (-0.88 to -0.24),
1 above. Men, group-stage matches only: dominant +0.53, efficient +0.30, resourceful
+0.39; without the strongest quarter of teams by Elo: +0.56, +0.27, +0.43. Profile labels
unchanged when one team is left out: 98% men, 94% women; with the median as the threshold
75% and 88%.

Forecast tests against a rating (earlier work, reported as context): a team's earlier play adds about nothing to
Elo for senior results, and adds most where the rating is weakest (U-17 +8% in ranked probability score, women's
leagues +4%, men's leagues +1%, senior tournaments about 0). An earlier profile index (with conversion and security)
does predict how a team plays next beyond its rating: next-match xG difference, senior tournaments +5.3% (+0.5 to
+10.1), U-17 +28.8% (+13.3 to +47.4). These are secondary checks; the project does not forecast results.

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
tournament; resourceful counts running only where a published report gives distance (the 2022 and 2023 World Cups). Profiles with at least 8 teams, points above expectation as context:

| Senior men (152 team-tournaments) | Teams | Points above expectation per match (95%) | Share above expectation |
|---|---|---|---|
| Dominant, less efficient, resourceful | 11 | +0.08 (-0.09 to +0.25) | 55% |
| Dominant, efficient, resourceful | 53 | -0.04 (-0.21 to +0.13) | 47% |
| Less dominant, less efficient, costly | 50 | -0.12 (-0.28 to +0.04) | 48% |
| Less dominant, less efficient, resourceful | 12 | -0.17 (-0.39 to +0.08) | 33% |
| Less dominant, efficient, costly | 9 | -0.33 (-0.68 to -0.03) | 22% |
| Less dominant, efficient, resourceful | 9 | -0.62 (-0.83 to -0.36) | 11% |

| Senior women (88 team-tournaments) | Teams | Points above expectation per match (95%) | Share above expectation |
|---|---|---|---|
| Dominant, efficient, resourceful | 37 | -0.06 (-0.26 to +0.14) | 46% |
| Less dominant, less efficient, costly | 29 | -0.10 (-0.29 to +0.11) | 41% |

Rank correlation of each score with points above expectation per team-tournament, by tournament (16 to 32
teams): the interval excludes zero only for dominant at Euro 2024, men (+0.38). Profile-level repeatability (0.5 bar): dominant passes in 8 of 10 tournaments,
efficient in 9, resourceful in 8.

**Proxy for running and phases (events to FIFA report and PFF tracking figures).** Trained on U-17 men's matches,
tested on the World Cup 2022 men's and 2023 women's FIFA post-match reports (no extra time; 118 and 120
team-matches) and the PFF tracking of all 64 World Cup 2022 matches (118 team-matches, no extra time). Standardised within the
tournament; passes when correlation is at least 0.5 and out-of-sample R-squared above zero on every test set.

| Measure | World Cup 2022 report | Women's World Cup 2023 report | Passes |
|---|---|---|---|
| Pressures applied | r 0.89 | r 0.92 | yes |
| Completed line breaks | r 0.86 | r 0.87 | yes |
| Phases: final third / low block / mid block | r 0.85 / 0.88 / 0.67 | r 0.88 / 0.89 / 0.73 | yes |
| Phases: build-up opposed / high press | r 0.57 / 0.54 | r 0.70 / 0.52 | yes |
| Phase: counter-attack | r 0.62 | r 0.48 | no |
| Forced turnovers | r 0.28 | r 0.33 | no |
| Total distance | r 0.15 (PFF 0.18) | r 0.48 | no |
| High-speed running; high-speed running without the ball | r 0.16 (PFF 0.10); PFF 0.21 | not in report | no |

U-17 cross-validated R-squared for distance 0.24, high-speed running 0.00, without the ball 0.23. Running measures
are not estimated for senior teams. The tracking test was first run on 21 matches (38 team-matches; r 0.22, 0.16,
0.15) and repeated on all 64 on 1 December 2026: no running measure passes either time.

**Shape.** Seven of the ten tournaments have open camera-frame data (the positions of the players in view at each
event). Six defending and attacking shape measures are built from it; defending line height, defending width,
attacking line height and attacking width repeat at the 0.5 bar (0.56, 0.57, 0.62, 0.69), as does the calibrated
defending length (0.60). Closing distance and space on the ball (0.47) do not and are shown as descriptors only.

**Shape against full tracking (checked 1 December 2026, World Cup 2022, 64 matches, 128 team-matches).** The same
function was run on the PFF tracking, which holds all 22 players, at the moments of on-ball events by the side in
possession. Bar, set before the run: correlation 0.7 or more per match and per team (32 teams). Part of the tracking is
itself estimated for players off the broadcast picture.

| Measure | r per match | r per team | Camera frames, mean (yards) | Tracking, mean (yards) | Agrees |
|---|---|---|---|---|---|
| Defending line height | 0.91 | 0.95 | 38.3 | 40.5 | yes |
| Attacking line height | 0.94 | 0.96 | 71.3 | 74.7 | yes |
| Attacking width | 0.67 | 0.79 | 51.8 | 55.3 | no |
| Defending width | 0.61 | 0.71 | 39.9 | 43.9 | no |
| Defending length | 0.58 | 0.75 | 25.1 | 31.8 | no |
| Distance to the nearest defender | 0.45 | 0.63 | 6.4 | 7.1 | no |
| Space on the ball | 0.45 | 0.43 | 6.4 | 7.1 | no |

Against tracking sampled once a second over all possession time the results are the same (line heights 0.89 and 0.92
per match). Line height is therefore a sound measure; the widths and length rank teams roughly but read narrower and
shorter than the full picture and are weak for a single match. The calibrated estimates below replace the attacking-width and
defensive-length readings.

**Camera measures calibrated (1 December 2026).** Attacking width: about 53,000 definitions of frame choice, statistic
and summary were scored on a random half of the matches; the best reached 0.81 there and only 0.68 on the other half.
A ridge model of tracked width from a fixed set of camera readings reaches 0.74 per match and 0.86 per team on matches
held out (mean over 20 splits; lowest 0.72), error 2.5 yards against a spread of 3.8. Defensive length: a reading chosen
from the same search (90th percentile, during passes beyond the defence's own third, adjusted for visibility) reaches
0.82 on the held-out half and, on a straight line to the tracking scale, 0.84 per match and 0.90 per team. Both repeat
(0.69, 0.60). Against the published reports, an independent source, they do better than the plain readings in both World
Cups, including the 2023 women's, which has no tracking: width 0.88 against 0.83, length 0.64 against 0.25. Both replace
the plain readings; they are fitted on one men's tournament. Defending width did not pass by either route (0.54 held
out, 0.58 modelled) and, with the distances to opponents, is marked approximate.

**Running.** The published match reports of the 2022 men's and 2023 women's World Cups give distance covered, so in
those two tournaments the resourceful score also counts running per point of opponent possession (repeatability
0.72). The UEFA physical reports for the 2024 and 2025 European Championships are read for tournament-level and
position-group figures; their team charts are images and are not read.

**Reports and tracking.** FIFA post-match reports read for 64 of 64 matches at the men's World Cup 2022 and 64 of
64 at the women's World Cup 2023 (goals match every score). Their fast-running figure is not the U-17 zone 4
(20-25 km/h): report "high speed" averages 15.2 km per team-match against 5.3 km for U-17 zone 4 and 3.4 km for PFF
20-25 km/h. The 2023 women's reports give "Zone 4, 19-23 km/h". PFF broadcast tracking (64 of 64 matches) reads 16%
below FIFA total distance (r 0.78 over 128 team-matches), so it ranks and tests but sets no level.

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
  work per point of dominance and the opponent's final-third reach, plus distance covered in the two World Cups with
  published reports; the fuller running measures exist for U-17 men.
- Repeatability is moderate, not high: senior profile scores repeat at about 0.6 to 0.7 and one tournament in five misses the
  0.5 bar (a 16-team tournament has few matches per team). Some measures sit just above the bar (defensive work per
  point of dominance and the opponent's reach rate, 0.51 for senior).
- Possession-based rates (build-up success, shots per entry) and finishing do not repeat from match to match and
  are not scored. Build-up is measured on passes, not sequences.
- The definitions were chosen on the senior men's tournaments and confirmed on the senior women's and U-17 data;
  about 130 variations were tried, so a measure that confirms on both is more trustworthy than one that only won on
  the choosing data.
- A verdict compares two teams in one match on process; it is not a claim about what the score should have been.
- Instructions describe an opponent's measured tendencies in this tournament and are stable (a rule fires again on the
  other half of a team's matches about twice as often as chance), but they are not tested against how matches then went.
- Later matches only include teams still in the tournament (survivor effect).

## Questions a reader may ask

- **Is a profile just a strength rating?** Partly: raw scores correlate 0.74 to 0.81 with each other for senior
  teams. The adjusted scores remove the part Elo explains (correlations 0.48 to 0.62), so they compare teams of
  equal strength.
- **Does a profile repeat, or is it noise?** Every scored measure repeats from match to match (0.51 to 0.64 for
  senior; 0.59 to 0.75 for U-17) and the measures that did not were replaced.
- **Why is finishing not in efficiency?** Conversion repeats at -0.01 (U-17) and 0.12 (senior): it is mostly luck.
  Efficiency is secure build-up, progress that keeps the ball and creation in the final third.
- **What if a team plays well and loses?** It counts as a good performance: 147 senior team-matches were lost (65)
  or drawn (82) after a clear process margin, and the team also had the better chances in 68% of the lost ones and
  88% of the drawn ones.
- **What would a coach do?** Read the opponent's character and the instructions: for example, against a Direct and
  Low block team that makes few passes in the final third, stay compact in the middle third and use width to find
  gaps; against a team whose forward passes from the back rarely arrive, press its build-up.
