"""Runs the three samples and stores the results that the public page shows.

python scripts/make_showcase.py
"""

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "scripts")]

from rarecatch.api import SAMPLE_INFO
from rarecatch.config import SAMPLES
from rarecatch.engine.data import describe, tidy
from rarecatch.engine.measure import cost, counts
from rarecatch.engine.study import compare

if __name__ == "__main__":
    out = {}
    for name, info in SAMPLE_INFO.items():
        d = tidy(pd.read_parquet(SAMPLES / f"{name}.parquet"))
        s = describe(d)["suggested"]
        r, kept, tb = compare(d, s["target"], s["rare"], s["time"], [], info["miss"], info["check"], None, lambda p, t: None)
        out[name] = {"title": info["title"], "about": info["about"], "source": info["source"], "result": r}
        if name == "parts":  # the true chance is known, so the best possible rule is known
            from prepare_data import parts

            truth = parts()[1][tb.order][tb.part == 2]
            y = tb.y[tb.part == 2]
            best = counts(y, truth, info["check"] / info["miss"])
            out[name]["perfect"] = {"saved": float(1 - cost(best[0], best[1], best[2], info["miss"], info["check"]) / r["nothing"]), "recall": best[0] / int(y.sum())}
        pick = next(x for x in r["rows"] if x["id"] == r["pick"])
        print(f"\r{name}: {r['pick']}, saved {pick['tuned']['saved']:.1%}, recall {pick['tuned']['recall']:.1%}, threshold {r['threshold']:.4f}" + " " * 40)
    text = json.dumps(out, default=lambda v: float(v) if isinstance(v, np.floating) else int(v))
    (ROOT / "backend" / "rarecatch" / "showcase.json").write_text(text, encoding="utf-8")
    print(round(len(text) / 1e3), "KB", out["parts"]["perfect"])
