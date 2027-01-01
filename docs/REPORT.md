# Class imbalance: which strategy belongs in production?

Lab problem 10: the target class is below 2%. Compare resampling, class weighting, and threshold tuning. Evaluate with appropriate metrics. Argue for the best production strategy.

| Task | Where |
|---|---|
| Resampling, class weighting, threshold tuning | Sections 2 and 4: twenty strategies on three problems |
| Appropriate metrics | Section 3 |
| Best production strategy | Section 6 |

## 1. Data

| Problem | Learn | Tune | Test | Split |
|---|---:|---:|---:|---|
| Late answers | 90,000 (1165 rare) | 30,000 (243 rare) | 30,000 (575 rare) | by time |
| Card fraud | 170,884 (360 rare) | 56,961 (57 rare) | 56,962 (75 rare) | by time |
| Faulty parts | 23,999 (271 rare) | 8,000 (90 rare) | 8,001 (91 rare) | at random, same share of rare cases |

Late answers and card fraud are real. Faulty parts are invented, so that the best possible result is known. Sources are in [data/README.md](../data/README.md).

## 2. Strategies

**Training:** as it is, class weights, random undersampling, random oversampling, SMOTE. All balanced versions use a ratio of one to one. SMOTE is written from scratch, and text columns take the most common value among the neighbours (SMOTE-NC).

**Threshold:** the usual 50%, or the cheapest one on the tuning rows.

**Models:** logistic regression and gradient boosted trees.

Three rules keep the comparison honest:

1. Only the training rows are resampled. Resampling before the split would put copies of one case into training and test.
2. The threshold and the recommended strategy are chosen on the tuning rows. The test rows only report.
3. Strategies with chance in them run three times, and the tables show the mean.

## 3. Metrics

Accuracy is useless here: always saying no gives 98.1% for late answers. The main measure is **cost**: every flagged case costs a check, every missed case costs its damage. The costs are assumptions: 60 per late answer, 120 per fraud, 90 per faulty part, and 2, 2 and 3 per check. In the app they can be changed.

PR-AUC describes the ranking for rare classes. ROC-AUC looks high for everybody, because many easy normal cases carry it. The Brier score shows if the chances can be believed. Differences in cost get a 95% range from 2,000 paired bootstrap draws.

## 4. Results

Cost saved, with the better model of each problem. The recommended strategy is bold.

| Training | Late answers, 50% | Late answers, tuned | Card fraud, 50% | Card fraud, tuned | Faulty parts, 50% | Faulty parts, tuned |
|---|---:|---:|---:|---:|---:|---:|
| As it is | 3% | **36%** | 68% | 73% | 4% | **46%** |
| Class weights | 30% | 30% | 78% | **78%** | 46% | 48% |
| Undersampling | 31% | 32% | 49% | 76% | 28% | 41% |
| Oversampling | 30% | 31% | 79% | 79% | 49% | 47% |
| SMOTE | 24% | 24% | 78% | 76% | 41% | 41% |

### Late answers

| Strategy | PR-AUC | ROC-AUC | Brier | Caught at 50% | Saved at 50% | Caught, tuned | Right, tuned | Saved, tuned | Recommended is cheaper by, per 1,000 (95% range) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Logistic regression, as it is** | 0.241 | 0.793 | 0.0168 | 3% | 3% | 43% | 20% | 36% |  |
| Logistic regression, class weights | 0.220 | 0.816 | 0.0921 | 55% | 30% | 35% | 23% | 30% | 64.0 (38.5 to 91.3) |
| Logistic regression, undersampling | 0.238 | 0.808 | 0.0996 | 58% | 31% | 37% | 24% | 32% | 54.1 (28.3 to 81.3) |
| Logistic regression, oversampling | 0.222 | 0.813 | 0.0914 | 55% | 30% | 37% | 22% | 31% | 64.1 (36.1 to 91.0) |
| Logistic regression, SMOTE | 0.157 | 0.805 | 0.0798 | 45% | 24% | 30% | 15% | 24% | 140.0 (103.9 to 175.0) |
| Boosted trees, as it is | 0.186 | 0.844 | 0.0174 | 0% | 0% | 30% | 26% | 26% | 108.6 (69.6 to 145.6) |
| Boosted trees, class weights | 0.213 | 0.838 | 0.0823 | 57% | 33% | 34% | 24% | 29% | 75.7 (41.9 to 110.0) |
| Boosted trees, undersampling | 0.201 | 0.840 | 0.1078 | 61% | 32% | 39% | 22% | 33% | 47.3 (20.3 to 74.7) |
| Boosted trees, oversampling | 0.213 | 0.837 | 0.0829 | 57% | 34% | 34% | 24% | 29% | 71.1 (37.5 to 103.7) |
| Boosted trees, SMOTE | 0.163 | 0.850 | 0.0638 | 49% | 32% | 36% | 14% | 27% | 78.9 (42.0 to 115.9) |

### Card fraud

| Strategy | PR-AUC | ROC-AUC | Brier | Caught at 50% | Saved at 50% | Caught, tuned | Right, tuned | Saved, tuned | Recommended is cheaper by, per 1,000 (95% range) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Logistic regression, as it is | 0.785 | 0.964 | 0.0005 | 53% | 52% | 76% | 79% | 74% | 6.1 (-0.4 to 14.8) |
| Logistic regression, class weights | 0.714 | 0.979 | 0.0202 | 91% | 59% | 77% | 54% | 75% | 5.3 (-0.9 to 13.4) |
| Logistic regression, undersampling | 0.495 | 0.977 | 0.0277 | 91% | 48% | 79% | 31% | 74% | 6.7 (-1.8 to 16.6) |
| Logistic regression, oversampling | 0.713 | 0.979 | 0.0202 | 91% | 59% | 78% | 54% | 75% | 3.2 (-1.2 to 9.7) |
| Logistic regression, SMOTE | 0.696 | 0.977 | 0.0189 | 89% | 59% | 77% | 53% | 75% | 5.3 (-0.9 to 13.5) |
| Boosted trees, as it is | 0.766 | 0.984 | 0.0004 | 69% | 68% | 76% | 41% | 73% | 8.5 (1.8 to 17.1) |
| **Boosted trees, class weights** | 0.794 | 0.979 | 0.0016 | 81% | 78% | 81% | 45% | 78% |  |
| Boosted trees, undersampling | 0.747 | 0.987 | 0.0264 | 88% | 49% | 80% | 30% | 76% | 2.9 (0.4 to 7.3) |
| Boosted trees, oversampling | 0.792 | 0.978 | 0.0015 | 82% | 79% | 83% | 33% | 79% | -0.7 (-7.1 to 3.8) |
| Boosted trees, SMOTE | 0.776 | 0.974 | 0.0029 | 83% | 78% | 79% | 45% | 76% | 4.5 (-1.7 to 12.7) |

### Faulty parts

| Strategy | PR-AUC | ROC-AUC | Brier | Caught at 50% | Saved at 50% | Caught, tuned | Right, tuned | Saved, tuned | Recommended is cheaper by, per 1,000 (95% range) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Logistic regression, as it is | 0.133 | 0.854 | 0.0106 | 2% | 2% | 45% | 8% | 26% | 205.8 (100.5 to 317.6) |
| Logistic regression, class weights | 0.121 | 0.857 | 0.1454 | 77% | 14% | 47% | 8% | 27% | 193.1 (93.0 to 297.0) |
| Logistic regression, undersampling | 0.121 | 0.852 | 0.1588 | 78% | 8% | 48% | 7% | 26% | 229.1 (130.8 to 333.4) |
| Logistic regression, oversampling | 0.123 | 0.857 | 0.1459 | 77% | 14% | 51% | 7% | 25% | 214.1 (114.0 to 318.3) |
| Logistic regression, SMOTE | 0.104 | 0.823 | 0.1265 | 62% | 9% | 27% | 10% | 18% | 259.1 (136.5 to 394.1) |
| **Boosted trees, as it is** | 0.246 | 0.930 | 0.0098 | 4% | 4% | 69% | 10% | 46% |  |
| Boosted trees, class weights | 0.239 | 0.923 | 0.0594 | 73% | 46% | 73% | 10% | 48% | -19.5 (-76.9 to 36.0) |
| Boosted trees, undersampling | 0.139 | 0.912 | 0.1330 | 87% | 28% | 73% | 8% | 41% | 47.6 (-10.1 to 107.2) |
| Boosted trees, oversampling | 0.227 | 0.921 | 0.0574 | 75% | 49% | 75% | 9% | 47% | -22.9 (-84.0 to 41.2) |
| Boosted trees, SMOTE | 0.197 | 0.902 | 0.0646 | 68% | 41% | 63% | 9% | 41% | 58.1 (-28.5 to 141.4) |

The best possible rule, which knows the true chances, saves 55% and catches 74%.

## 5. What we learn

**At 50%, the plain model looks broken.** It catches 3% of the late answers. Balancing seems to repair it, and this is why balancing is so popular.

**Most of that repair is a moved threshold.** Balanced training shifts all chances upwards, so more cases pass 50%. Moving the threshold does the same without touching the data. For late answers, threshold tuning alone saves 36%, the best balanced training without tuning saves 31%.

**Balancing can still help the ranking.** For fraud with 360 training cases, class weights raise the PR-AUC of the trees from 0.766 to 0.794, and save 78% against 73%.

**SMOTE was never the best.** After tuning, it was the weakest of the five in 3 of the 6 pairs of problem and model.

**Balanced training lies about the chances.** Average chance on the test rows:

| Training | Late answers: says | corrected | Card fraud: says | corrected | Faulty parts: says | corrected |
|---|---:|---:|---:|---:|---:|---:|
| As it is | 0.99% |  | 0.11% |  | 1.0% |  |
| Class weights | 18.3% | 0.98% | 0.69% | 0.11% | 12.8% | 1.1% |
| Undersampling | 20.0% | 0.97% | 8.3% | 0.11% | 23.7% | 1.2% |
| Oversampling | 18.1% | 0.97% | 0.70% | 0.12% | 12.4% | 1.1% |
| SMOTE | 13.6% | 0.91% | 1.3% | 0.12% | 13.1% | 1.1% |
| **Really** | **1.9%** |  | **0.13%** |  | **1.1%** |  |

The correction first puts the share of rare training rows back (Elkan 2001) and is then fine-tuned on the tuning rows (Platt 1999). The order of the cases does not change.

## 6. The argument for production

**Leave the data as it is, and tune the threshold by cost. Try class weights as the one alternative, and keep them only if they win on separate tuning cases.**

1. **Cost.** On each of the three problems, one of these two was the cheapest on the test cases, or its difference to the cheapest could be luck.
2. **Chances stay honest.** Then the rule is simple: check when the chance is above the cost of a check divided by the cost of a miss. For late answers that is 2/60 = 3.3%. The tuned threshold is 3.4%.
3. **New costs need no new training.** When a check becomes more expensive, only the line moves.
4. **Less to go wrong.** There is no random step, no invented case, and no extra package. Oversampling and SMOTE double the training rows, undersampling throws most of them away.
5. **It can be watched.** Honest chances are promises. The app compares them with the decisions of people, so a change of the world shows up.

## 7. Limits

- Late answers became more frequent: 0.81% in the tuning period, 1.9% in the test period. The model says 0.99% on average, so its chances are too low for the newest cases. It should be trained again with new data.
- The fraud test has only 75 frauds, so its ranges are wide. Some strategies there cannot be told apart.
- Each model uses fixed settings. With a long search for each strategy, the distances could change a little.
- Resampling was tested at one to one only. Milder ratios lie between this and no resampling.

## 8. Repeat it

```bash
python scripts/make_showcase.py   # with the packages of backend/requirements.txt
```

## Sources

- N. V. Chawla, K. W. Bowyer, L. O. Hall, W. P. Kegelmeyer (2002). SMOTE: Synthetic Minority Over-sampling Technique. JAIR 16.
- C. Elkan (2001). The Foundations of Cost-Sensitive Learning. IJCAI.
- A. Dal Pozzolo, O. Caelen, R. A. Johnson, G. Bontempi (2015). Calibrating Probability with Undersampling for Unbalanced Classification. IEEE CIDM.
- J. Platt (1999). Probabilistic Outputs for Support Vector Machines. Advances in Large Margin Classifiers.
- T. Saito, M. Rehmsmeier (2015). The Precision-Recall Plot Is More Informative than the ROC Plot When Evaluating Binary Classifiers on Imbalanced Datasets. PLoS ONE 10(3).
