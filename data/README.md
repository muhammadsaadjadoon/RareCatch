# Data

The three samples are in `backend/samples`. `scripts/prepare_data.py` builds them.

| File | Rows | Rare | Source |
|---|---:|---:|---|
| `complaints.parquet` | 150,000 | 1.32% | [Consumer Complaint Database](https://www.consumerfinance.gov/data-research/consumer-complaints/), Consumer Financial Protection Bureau. A random sample of 2018 to 2026. |
| `cards.parquet` | 284,807 | 0.17% | [Credit Card Fraud Detection](https://www.kaggle.com/datasets/mlg-ulb/creditcardfraud), Machine Learning Group, Université Libre de Bruxelles. Open Database License. The columns V1 to V28 were made anonymous by the authors and are rounded to two decimals here. |
| `parts.parquet` | 40,000 | 1.13% | Invented. The true chance of a defect is known for every part. |

**Complaints.** The rare case is an answer that came too late. `company_late_rate` and `company_cases_30d` use only complaints from before the day of the case. Late answers of the last 60 days do not count yet, because nobody could know them.

Please cite for the card data: A. Dal Pozzolo, O. Caelen, R. Johnson, G. Bontempi (2015), *Calibrating Probability with Undersampling for Unbalanced Classification*, IEEE CIDM.
