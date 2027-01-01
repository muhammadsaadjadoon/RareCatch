<p align="center"><img src="frontend/public/logo.svg" width="96" alt=""></p>

<h1 align="center">RareCatch</h1>

<p align="center">A web app that finds the cheapest way to catch rare events, and then runs it every day.</p>

<p align="center">
<a href="https://github.com/muhammadsaadjadoon/RareCatch/actions/workflows/ci.yml"><img src="https://github.com/muhammadsaadjadoon/RareCatch/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python">
<img src="https://img.shields.io/badge/FastAPI-Backend-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI">
<img src="https://img.shields.io/badge/scikit--learn-ML-F7931E?style=flat-square&logo=scikitlearn&logoColor=white" alt="scikit-learn">
<img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=111" alt="React">
<img src="https://img.shields.io/badge/TypeScript-Web%20app-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
</p>

![RareCatch: 98% accurate, and blind to what matters](docs/screenshots/readme-feature.png)

Fraud, defects, late answers: less than 2% of all cases, and the only ones that matter. A model that always says no is 98% right and prevents nothing. The usual advice is to balance the data. RareCatch tests if that is true for **your** data, in **your** costs.

It trains five ways (as it is, class weights, undersampling, oversampling, SMOTE) with two models, each with the usual threshold and with a tuned one. That makes twenty strategies. It recommends one, explains why, and puts it to work: new cases arrive, the risky ones wait in a queue with reasons, and your decisions show if the model keeps its promise.

## What came out

| Problem | Rare | Best strategy | Flag from | Caught | Right when flagged | Cost saved | Same model, untouched |
|---|---:|---|---:|---:|---:|---:|---:|
| Late answers | 1.3% | Logistic regression, as it is, tuned | 3.4% | 43% | 20% | **36%** | 3% |
| Card fraud | 0.17% | Boosted trees, class weights, tuned | 2.3% | 81% | 45% | **78%** | 68% |
| Faulty parts | 1.1% | Boosted trees, as it is, tuned | 2.5% | 69% | 10% | **46%** | 4% |

Cost saved means: compared with checking nobody, after paying for every check. All numbers come from cases that were used for nothing else.

- **Late answers:** at the usual 50%, the plain model catches 3%. With a tuned threshold the same model catches 43% and beats every kind of resampling.
- **Card fraud:** class weights beat the plain trees. Oversampling is about as good, but doubles the training rows. Undersampling keeps only 720 of 170,884 training rows, and at 50% it raises 1,686 false alarms for 75 frauds.
- **Faulty parts:** the true chances are known, so the best possible rule is known. It saves 55%. RareCatch reaches 46%.

The full comparison and the argument for production are in [docs/REPORT.md](docs/REPORT.md).

## Start

You need Python 3.11 or newer. The web part is already built, so Node.js is not needed.

**Windows:** double-click `start_windows.bat`.

**Any system:**

```bash
git clone https://github.com/muhammadsaadjadoon/RareCatch.git
cd RareCatch
python run.py
```

The first start installs the Python packages and takes a few minutes. Then the app opens at http://localhost:8000. You can try everything without an account.

In VS Code, open the folder and press `Ctrl+Shift+B`.

## Tour

### The evidence

![Cost saved by five ways to train, at the usual threshold and a tuned one](docs/screenshots/readme-evidence.png)

**Everyone says: balance the data.** Moving the threshold does more than any resampling: 43% caught, with the plainest training.

### Overview

![Three ready problems: late answers, card fraud and faulty parts](docs/screenshots/readme-overview.png)

**Start with a problem that is ready, or bring your own table.** One in 76 is rare, one in 588, one in 88.

### Twenty strategies

![Training and testing twenty strategies](docs/screenshots/readme-training.png)

**Five ways to train, two models, two thresholds.** A large table takes about a minute, and you can leave the page.

### Recommendation

![Leave the data as it is, and move the threshold](docs/screenshots/readme-recommendation.png)

**43 of 100 caught, against 3 of 100 at the usual 50%.** Measured on 30,000 newest cases that were used for nothing else.

### Playbook

![Five ways to train, with what speaks for and against each](docs/screenshots/readme-playbook.png)

**Every strategy explained with real results.** What it does, what speaks for it, and what speaks against it.

### New project

![Your own table, or an example](docs/screenshots/readme-new-project.png)

**Everything starts with a table of past cases.** CSV, Excel or Parquet, up to 100 MB.

### Threshold

![Where do you draw the line](docs/screenshots/readme-threshold.png)

**Drag the line and see the cost at once.** Your costs decide where the cheapest line is.

## The app

| | |
|---|---|
| ![Overview](docs/screenshots/02-overview.png) **Overview.** What waits, what was caught, what it saved. | ![Recommendation](docs/screenshots/03-recommendation.png) **Recommendation.** The best strategy, and what made the difference. |
| ![Strategies](docs/screenshots/04-strategies.png) **Strategies.** All twenty, with six measures and honest ranges. | ![Threshold](docs/screenshots/05-threshold.png) **Threshold.** Drag the line, change the costs, see the effect at once. |
| ![Queue](docs/screenshots/06-queue.png) **Review queue.** The most expensive risks first, with reasons. Keys: J, K, C, F. | ![Trust](docs/screenshots/07-trust.png) **Trust.** Balanced training exaggerates. This page shows how much. |
| ![New cases](docs/screenshots/08-new-cases.png) **New cases.** By file, form or API. Compares promises with decisions. | ![Dark](docs/screenshots/09-dark.png) **Dark colours.** |

Each project also has a [decision memo](docs/screenshots/10-memo.png) to print, and a Python script that trains the same strategy without RareCatch.

## Use your own data

CSV, Excel or Parquet, up to 100 MB and 400,000 rows. One row per case, one column with the outcome, and at least 50 rare cases. Then tell the app what a missed case costs and what a check costs. Switch off columns that are only known after the outcome.

With a time column, the test uses the newest cases. That is stricter and closer to real life.

## API

Create a key under Account, then:

```python
import requests

r = requests.post(
    "http://localhost:8000/api/v1/projects/PROJECT_ID/score",
    headers={"Authorization": "Bearer YOUR_KEY"},
    json={"cases": [{"line": "A", "temperature": 196.5}]},
)
print(r.json()["results"])  # [{"chance": 0.12, "flagged": True}]
```

## Folders

```text
backend/rarecatch/
├── engine/
│   ├── data.py      reads tables, splits them, turns them into numbers
│   ├── learn.py     five ways to train (SMOTE is written from scratch), two models, repair of the chances
│   ├── measure.py   cost, thresholds, bootstrap ranges, reliability
│   ├── study.py     the comparison, the recommendation, the reasons
│   └── codegen.py   the Python script to download
├── live.py          new cases, the queue, and the count of decisions
├── api.py           accounts, projects, queue, public API
└── jobs.py          runs comparisons in the background
backend/samples/     three tables to start with (see data/README.md)
frontend/src/        React and TypeScript, charts drawn by hand
scripts/             builds the samples and the numbers on the public page
```

```bash
cd backend  && pip install -r requirements-dev.txt && python -m pytest   # 39 tests
cd frontend && npm ci && npm test                                        # 8 tests
python run.py --build                                                    # after changes in frontend/src
```

## Limits

- It handles yes or no outcomes. Text is used as categories, not read as language.
- Unflagged cases are never checked, so real misses stay unknown after the launch. Look at some by hand.
- The costs are yours. With wrong costs, the cheapest line is wrong too.

## Author

**Muhammad Saad Jadoon**, University of Haripur
[Portfolio](https://muhammadsaadjadoon.netlify.app) | [LinkedIn](https://www.linkedin.com/in/muhammad-saad-jadoon) | [GitHub](https://github.com/muhammadsaadjadoon)

© 2027 Muhammad Saad Jadoon. All rights reserved. This project is not open source.
