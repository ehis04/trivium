# Trivium

Tactical profiles for national teams: how a team controls games, builds and creates, and defends at a cost; what to do against it; and whether results were earned by the play. It describes play. It does not predict results.

Live app: https://trivium-web-delta.vercel.app

![Trivium home page](docs/images/home.jpg)

## The three scores

Each score compares a team with the other teams of the same tournament.

| Score | What it asks |
|---|---|
| Controls the game | How much of the match the team ran while the score was level: contests, territory and chances |
| Builds and creates cleanly | Keeping the ball in the own third, passing forward from it, progressing and reaching the final third |
| Defends at a low cost | Defensive work for each point of control, and how rarely opponents reach the final third |

A measure is used only if it repeats: a team's value from half of its matches has to agree with the other half. Definitions were compared in a search of 133 variants, chosen on one group of tournaments and confirmed on another. [docs/findings.md](docs/findings.md) gives the results, including what did not work and the limits.

## What it produces

- A profile, a style label and up to three instructions for playing against each team.
- A verdict on every match: whether the result was earned by the play.
- A read-only data service and a question box over team-level tables, used by the web app in [web/](web/README.md).
- A local Streamlit dashboard, Excel tables and slide figures.

![Matchup lab](docs/images/matchup.jpg)

## What has been tested

| Question | Result |
|---|---|
| Do the matchup readings show up in a held-out match? | The side given the edge was on that side of average in 70 to 78% of cases (chance 50%) |
| Do two event providers agree? | 10 of 16 measures and all three scores; Euro 2016 uses only those |
| Can match reports stand in for event data? | Two of three scores; the 2026 World Cup shows them as estimates and leaves control unscored |
| Does adjusting for opponents help? | No, apart from one marginal case, so scores are not adjusted |

## Data

The repository holds code and small public lookup files only. Data lives in a folder outside it, set by `data_root` in `config.yaml`. Senior tournaments are built from public sources: StatsBomb open data, Wyscout public data (Pappalardo et al. 2019, CC BY 4.0), FIFA and UEFA published reports, and public international results. Check each source's terms before reusing its data.

Every output is at team, tournament or position-group level. No player is named or profiled.

Most downloads are automatic. For Euro 2016, put the three Wyscout files listed in `src/trivium/ingest/wyscout.py` into the `external/wyscout/` folder of the data folder. Steps that need a person are listed in [docs/manual_steps.md](docs/manual_steps.md).

## Run it

Python 3.11 or later.

```sh
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
cp config.example.yaml config.yaml      # set data_root
.venv/bin/trivium check-config          # shows which inputs are found
.venv/bin/trivium build                 # builds every table, then checks them
.venv/bin/trivium senior-check          # senior tournaments and the checks on the profiles
.venv/bin/streamlit run app/Home.py     # local dashboard
```

To try it without any data:

```sh
.venv/bin/trivium demo-data --out /tmp/trivium-demo
```

## Data service

```sh
.venv/bin/trivium export                # writes the public bundle (team-level tables only)
TRIVIUM_BUNDLE=~/trivium_data/public_bundle .venv/bin/python -m uvicorn --factory trivium.api.app:create_app --port 8000
```

The question box uses the Anthropic API when `ANTHROPIC_API_KEY` is set and falls back to an offline matcher otherwise. A monthly spend cap applies to the whole service. Only aggregated tables reach the model. Deployment steps are in [deploy/README.md](deploy/README.md).

## Layout

```
src/trivium/   pipeline: ingest, tracking, features, models, export, data service, query box
app/           Streamlit dashboard
web/           web and phone app
deploy/        Cloud Run, spend ledger and monitoring scripts
tests/         automated tests on made-up data
docs/          findings
```

## Test

```sh
.venv/bin/python -m pytest -q
```
