# Design system

Tokens are defined in `web/src/app/globals.css` (`:root`); chart colours in `web/src/lib/palette.ts`.

## Principles

1. One dark surface system: near-black page, evenly spaced panels, one green, white for emphasis.
2. Interactive tools over static tables; one clear heading and action per section.
3. Accessible by default: WCAG 2.2 AA, checked with axe in the browser tests.

## Colour

| Token | Value | Use |
|---|---|---|
| `--bg` | `#090b0a` | Page background |
| `--header` | `#0e1210` | Header bar |
| `--panel` / `--panel-2` / `--panel-3` | `#131816` / `#1b221f` / `#252e2a` | Panels, insets, controls |
| `--line` / `--line-strong` | white 8% / 18% | Dividers, outlines |
| `--ink` / `--ink-2` / `--muted` | `#f3f6f4` / `#cdd6d1` / `#92a199` | Text |
| `--green` | `#35b877` | Accent, data marks |
| `--forest-fill` / `--forest-deep` / `--forest-3` | `#1d6b45` / `#0f2a1d` / `#8fdcb3` | Filled areas, links |
| `--invert` / `--invert-ink` | `#f3f6f4` / `#0a0d0b` | Primary button, selected pill |
| `--warn` | `#f0c674` | Cautions, always with a text label |

Chart series, in order: `#35b877`, `#f3f6f4`, `#b4ecce`, `#7d8a84`. Dark only; no light mode.

## Typography

Body: Inter Variable, 14px. Headings: Barlow Condensed 700/800, upper case. Secondary text 0.8rem.

## Spacing and shape

`--gap` 12px between panels, `--pad` 18px inside. Radius `--r` 14px (panels), `--r-sm` 10px (insets), pills fully
round. Controls at least 44px high.

## Layout

Top navigation with dropdown menus; results strip; foldable team panel from 1200px; bottom bar below 1024px. Grids
step at 760, 900, 1100, 1300 and 1500px. No horizontal scrolling at 320px.

## Components

Location: `web/src/components/`.

| Component | Use for |
|---|---|
| `ui.tsx` (`LoadState`, `VerdictChip`, `Meter`, `ScoreBars`, `RangeBar`, `BasisNote`) | Loading and error states, scores, notes |
| `Controls.tsx` (`Segmented`, `MeasureSelect`), `TeamSelect`, `TournamentPicker` | Choosing |
| `charts/` (`Scatter`, `Wheel`, `Ranking`, `Strip`, `Timeline`), `Radar` | Custom SVG charts |
| `PitchBoard`, `TeamPitch` | Pitch drawings |
| `Shell`, `Browser`, `Ticker`, `Flag`, `Icons` | Frame and identity |

## Voice

Plain English, sentence case, UK/Irish spelling. Say what a figure describes and what it does not. Never phrase a
profile as a forecast. Errors say what happened and what to do next.

## Photography

Freely licensed photographs only, listed on the credits page.
