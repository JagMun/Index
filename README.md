# Neighbourhood Health Index (beta)

An independent, public-data view of how GP practices in England compare with what would be expected for their patients.

Live site: https://jagmun.github.io/Index/

## What is here

| File | What it is |
|---|---|
| `index.html` | Home page |
| `practices.html` | Practice results: blood pressure and diabetes control against expected, and registers against expected |
| `method.html` | How the expected results are worked out, how to read them, and their limits |
| `assets/` | Page styling and the script that loads and filters the practice table |
| `data/practices.csv` | All practice results as a spreadsheet file |
| `data/practices.json` | The same results in the form the website reads |

## How it is built

The results are produced by an R script (`19_site_data.R`, kept with the analysis code, not in this repository) from public data only: QOF 2023-24 to 2025-26, patients registered at a GP practice (April 2026), the English Indices of Deprivation 2025 and Census 2021 ethnicity. No patient-level or restricted data is used.

The website is plain HTML, CSS and JavaScript, served by GitHub Pages from the `main` branch. There is no build step.

## Corrections

If a result looks wrong, for example because of a practice merger, please open an issue.

Contains public sector information licensed under the Open Government Licence v3.0. Not produced or endorsed by NHS England or any NHS body.
