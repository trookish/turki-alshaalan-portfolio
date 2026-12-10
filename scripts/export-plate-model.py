"""Rebuild the portfolio calculator's distilled model from the plate project's production model.

The teacher is the fitted fair-price forest in the plate project's prepared bundle
(data/models/prepared-models.pkl). Synthetic plates are drawn across digit counts,
letter shapes, markets, tiers and plate types; the browser feature vector for each is
computed by this site's own src/lib/predict.js (so parity is by construction), the
teacher labels each with its log closing price, and a student gradient-boosted forest learns
that mapping within a node budget. Bands come from the production model's walk-forward residuals (its
state.cells), exactly as production pricing derives them.

The export's walk-forward figures are measured on a time split: a replica teacher and
student fitted only on closes before the cut, evaluated on closes after it.

Usage (with the plate project's venv, which carries scikit-learn):
  .venv\\Scripts\\python.exe scripts\\export-plate-model.py --project-dir <plate project>
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random
import sqlite3
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import numpy as np

SEED = 20261208
LETTERS17 = list("ABDEGHJKLNRSTUVXZ")
TIERS = ["0", "1", "2", "3", "4"]
PTYPES = ["21", "22", "23", "1", "10"]

NODE_FEATURES = r"""
import { readFileSync, writeFileSync } from 'node:fs';
const [modelPath, wordsPath, inPath, outPath] = process.argv.slice(2);
const { normalizePlate, features } = await import(process.env.PREDICT_JS);
const model = JSON.parse(readFileSync(modelPath, 'utf8'));
if (wordsPath && wordsPath !== '-') model.word_letters = JSON.parse(readFileSync(wordsPath, 'utf8'));
const lines = readFileSync(inPath, 'utf8').split('\n').filter(Boolean);
const out = [];
for (const line of lines) {
  const s = JSON.parse(line);
  const plate = normalizePlate(model, s.number, s.letters);
  if (plate.error) { console.error('bad sample', s, plate.error); process.exit(1); }
  out.push(JSON.stringify(features(model, plate, { market: s.market, tier: s.tier, plate_type: s.plate_type })));
}
writeFileSync(outPath, out.join('\n') + '\n');
"""


def gen_number(rng: random.Random, digits: int) -> str:
    lo = 1 if digits == 1 else 10 ** (digits - 1)
    hi = 10**digits - 1
    r = rng.random()
    if r < 0.72:
        return str(rng.randint(lo, hi))
    # structured numbers: repeats, palindromes, sequences, round values
    for _ in range(20):
        kind = rng.choice(["same", "pal", "seq", "pair", "round", "year"])
        if kind == "same":
            s = str(rng.randint(1, 9)) * digits
        elif kind == "pal" and digits >= 2:
            half = str(rng.randint(10 ** (digits // 2 - 1) if digits > 2 else 1, 10 ** (digits // 2) - 1)) if digits > 2 else str(rng.randint(1, 9))
            s = half + half[::-1][: digits - len(half)] if digits % 2 else half + half[::-1]
            s = (half + half[::-1])[:digits] if digits % 2 else half + half[::-1]
        elif kind == "seq" and digits >= 2:
            start = rng.randint(0, 9 - (digits - 1)) if digits <= 4 else 0
            step = rng.choice([1, -1])
            vals = [start + i * step for i in range(digits)]
            if step < 0:
                start = rng.randint(digits - 1, 9)
                vals = [start - i for i in range(digits)]
            if any(v < 0 or v > 9 for v in vals):
                continue
            s = "".join(str(v) for v in vals)
        elif kind == "pair" and digits == 4:
            a, b = rng.randint(1, 9), rng.randint(0, 9)
            s = rng.choice([f"{a}{b}{a}{b}", f"{a}{a}{b}{b}", f"{a}{b}{b}{a}"])
        elif kind == "round" and digits >= 2:
            s = str(rng.randint(lo // 10, hi // 10) * 10)
        elif kind == "year" and digits == 4:
            s = str(rng.randint(1970, 2035))
        else:
            continue
        if lo <= int(s) <= hi and len(str(int(s))) == digits:
            return str(int(s))
    return str(rng.randint(lo, hi))


def gen_letters(rng: random.Random, words: list[str]) -> str:
    r = rng.random()
    if r < 0.12 and words:
        return rng.choice(words)  # a lexicon word, printed form
    length = rng.choices([1, 2, 3], weights=[0.15, 0.35, 0.5])[0]
    kind = rng.random()
    if kind < 0.55:
        return "".join(rng.choice(LETTERS17) for _ in range(length))
    if kind < 0.65:
        return rng.choice(LETTERS17) * length
    if kind < 0.78:
        s = rng.sample(LETTERS17, length)
        return "".join(sorted(s) if rng.random() < 0.5 else sorted(s, reverse=True))
    if length == 3:
        a, b = rng.choice(LETTERS17), rng.choice(LETTERS17)
        return rng.choice([a + b + a, a + a + b, a + b + b])
    return "".join(rng.choice(LETTERS17) for _ in range(length))


def gen_samples(rng: random.Random, n: int, words: list[str]) -> list[dict]:
    out = []
    for i in range(n):
        digits = i % 4 + 1  # exact balance across digit counts
        number = gen_number(rng, digits)
        printed = gen_letters(rng, words)
        market = "mvp" if rng.random() < 0.5 else "auction"
        tier = "" if rng.random() < 0.45 else rng.choice(TIERS)
        ptype = "" if rng.random() < 0.45 else rng.choice(PTYPES)
        out.append({"number": number, "letters": printed, "market": market, "tier": tier, "plate_type": ptype})
    rng.shuffle(out)
    return out


def browser_features(samples, predict_js: Path, template_model: Path, words: list[str], tmp: Path) -> np.ndarray:
    inp, outp, wordp = tmp / "samples.jsonl", tmp / "features.jsonl", tmp / "words.json"
    inp.write_text("\n".join(json.dumps(s) for s in samples) + "\n", encoding="utf-8")
    wordp.write_text(json.dumps(words), encoding="utf-8")
    script = tmp / "features-batch.mjs"
    script.write_text(NODE_FEATURES, encoding="utf-8")
    env = {**os.environ, "PREDICT_JS": Path(predict_js).resolve().as_uri()}
    subprocess.run([os.environ.get("NODE", "node"), str(script), str(template_model), str(wordp), str(inp), str(outp)],
                   check=True, env=env)
    rows = [json.loads(x) for x in outp.read_text(encoding="utf-8").splitlines() if x.strip()]
    assert len(rows) == len(samples), (len(rows), len(samples))
    return np.asarray(rows, dtype=float)


def teacher_logs(fp, forest, samples) -> np.ndarray:
    x = np.array([
        fp.plate_vector_ext(s["number"], s["letters"][::-1], s["market"] == "mvp",
                            s["tier"] or None, s["plate_type"] or None)
        for s in samples
    ], dtype=float)
    return np.asarray(forest.predict(x), dtype=float)


def fidelity(student_pred: np.ndarray, teacher_pred: np.ndarray) -> dict:
    err = np.abs(student_pred - teacher_pred)
    return {
        "n": int(len(err)),
        "median_abs_log": round(float(np.median(err)), 4),
        "p90_abs_log": round(float(np.percentile(err, 90)), 4),
        "max_abs_log": round(float(err.max()), 4),
        "share_within_5pct": round(float(np.mean(err <= math.log(1.05))), 4),
        "share_within_10pct": round(float(np.mean(err <= math.log(1.10))), 4),
    }


def spearman(a, b) -> float:
    from scipy.stats import rankdata  # sklearn env carries scipy
    ra, rb = rankdata(a), rankdata(b)
    return float(np.corrcoef(ra, rb)[0, 1])


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--project-dir", required=True)
    ap.add_argument("--out", default=None)
    ap.add_argument("--train-samples", type=int, default=240_000)
    ap.add_argument("--trees", type=int, default=150)
    args = ap.parse_args()

    project = Path(args.project_dir)
    portfolio = Path(__file__).resolve().parent.parent
    out_path = Path(args.out) if args.out else portfolio / "src" / "data" / "plate-model.json"
    predict_js = portfolio / "src" / "lib" / "predict.js"
    template_model = portfolio / "src" / "data" / "plate-model.json"

    sys.path.insert(0, str(project))
    os.chdir(project)
    import pickle
    with open(project / "data" / "models" / "prepared-models.pkl", "rb") as f:
        prepared = pickle.load(f)
    fair = prepared["bundle"]["fair"]
    state = fair["state"]
    forest = state["forest"]
    cells = state["cells"]
    backtest = fair["backtest"]
    print(f"teacher {fair['version']} trained_through={fair['trained_through']} n={fair['n_training']}", flush=True)

    import prediction.fair_price as fp
    from prediction.outcomes import build_listing_corpus
    from knowledge_base import plate_lexicon

    # Printed forms of the lexicon words the production model reads: its lexicon is keyed by
    # canonical (stored) letters and the browser feature runs on printed letters, so the
    # export list is the reversal. The previous export shipped canonical forms, which made
    # the browser's spells_known_word check the wrong direction.
    lex = sorted({
        e["latin"][::-1]
        for e in plate_lexicon.entries()
        if e.get("latin") and e.get("kind") in ("name", "word", "tribe") and 1 <= len(e["latin"]) <= 3
        and set(e["latin"]) <= set(LETTERS17)
    })
    old = json.loads(template_model.read_text(encoding="utf-8"))
    overlap = len(set(lex) & set(old["word_letters"]))
    print(f"lexicon printed words: {len(lex)} (old export had {len(old['word_letters'])}, overlap {overlap})", flush=True)

    tmp = Path(tempfile.mkdtemp(prefix="plate-export-"))
    rng = random.Random(SEED)
    t0 = time.time()
    train = gen_samples(rng, args.train_samples, lex)
    holdout = gen_samples(random.Random(SEED + 1), 30_000, lex)
    print(f"samples generated {len(train)}+{len(holdout)} in {round(time.time()-t0,1)}s", flush=True)

    t0 = time.time()
    x_train = browser_features(train, predict_js, template_model, lex, tmp)
    x_hold = browser_features(holdout, predict_js, template_model, lex, tmp)
    print(f"browser features: train {x_train.shape} holdout {x_hold.shape} in {round(time.time()-t0,1)}s", flush=True)

    y_train = teacher_logs(fp, forest, train)
    y_hold = teacher_logs(fp, forest, holdout)
    print(f"teacher labels done; y_train log-price mean {y_train.mean():.3f}", flush=True)

    from sklearn.ensemble import HistGradientBoostingRegressor
    # The student ships as JSON loaded lazily on first calculator open, so tree SIZE is a
    # budget, not an afterthought: leaf-1 ExtraTrees on 240k samples blow past 700 MB, and
    # depth-capped ExtraTrees spend ~200k nodes for a median fidelity of 0.016. Gradient-
    # boosted trees reach 0.011 at 75k nodes — the pick is the most faithful student inside
    # a 110k-node budget (~2 MB serialised).
    candidates = [
        ("hgb600-leaf63-lr05", dict(max_iter=600, learning_rate=0.05, max_leaf_nodes=63, min_samples_leaf=40)),
        ("hgb800-leaf63-lr04", dict(max_iter=800, learning_rate=0.04, max_leaf_nodes=63, min_samples_leaf=40)),
        ("hgb400-leaf127-lr06", dict(max_iter=400, learning_rate=0.06, max_leaf_nodes=127, min_samples_leaf=60)),
        ("hgb500-leaf127-lr05", dict(max_iter=500, learning_rate=0.05, max_leaf_nodes=127, min_samples_leaf=60)),
    ]
    NODE_BUDGET = 110_000
    scored = []
    for name, kw in candidates:
        t0 = time.time()
        stu = HistGradientBoostingRegressor(random_state=SEED, **kw).fit(x_train, y_train)
        f = fidelity(stu.predict(x_hold), y_hold)
        nodes = int(sum(len(p.nodes) for row in stu._predictors for p in row))
        scored.append((name, kw, stu, f, nodes))
        print(f"student {name}: nodes={nodes} fidelity={f} ({round(time.time()-t0,1)}s)", flush=True)
    in_budget = [s for s in scored if s[4] <= NODE_BUDGET]
    if in_budget:
        chosen = min(in_budget, key=lambda s: (s[3]["median_abs_log"], s[3]["p90_abs_log"]))
    else:
        chosen = min(scored, key=lambda s: s[4])
        print(f"WARNING: no candidate within node budget {NODE_BUDGET}; using smallest ({chosen[0]}, {chosen[4]} nodes)", flush=True)
    name, kw, student, fid, nodes = chosen
    print(f"chosen student: {name} {kw} nodes={nodes} fidelity={fid}", flush=True)

    # --- honest walk-forward for the recipe: teacher+student fitted pre-cut, judged post-cut
    db = project / "data" / "saudi-plate-prediction.sqlite3"
    conn = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    rows = fp.training_rows(build_listing_corpus(conn))
    rows_sorted = sorted(rows, key=lambda r: r["end_at"])
    cut_idx = int(len(rows_sorted) * 0.75)
    cut = rows_sorted[cut_idx]["end_at"]
    pre = [r for r in rows if r["end_at"] < cut]
    post = [r for r in rows if r["end_at"] >= cut]
    print(f"time split at {cut}: pre={len(pre)} post={len(post)}", flush=True)
    x_pre, y_pre = fp._matrix(pre), fp._log_price(pre)
    teacher_pre = fp._forest(x_pre, y_pre)
    rng2 = random.Random(SEED + 7)
    rep_train = gen_samples(rng2, 120_000, lex)
    x_rep = browser_features(rep_train, predict_js, template_model, lex, tmp)
    y_rep = teacher_logs(fp, teacher_pre, rep_train)
    student_pre = HistGradientBoostingRegressor(random_state=SEED, **kw).fit(x_rep, y_rep)
    # browser features for post-cut plates (printed = reverse of stored canonical)
    post_samples = [
        {"number": str(int(r["number"])), "letters": str(r["letters"])[::-1],  # stored canonical -> printed
         "market": "mvp" if r["source"] == "mvp" else "auction",
         "tier": str(r.get("tier") or ""), "plate_type": str(r.get("plate_type") or "")}
        for r in post
    ]
    x_post = browser_features(post_samples, predict_js, template_model, lex, tmp)
    y_post = fp._log_price(post)
    pred_student = student_pre.predict(x_post)
    pred_teacher = teacher_pre.predict(fp._matrix(post))
    err_s = np.abs(y_post - pred_student)
    err_t = np.abs(y_post - pred_teacher)
    seg_pred = fp._segment_baseline(x_pre, y_pre, fp._matrix(post))
    err_seg = np.abs(y_post - seg_pred)
    wf = {
        "n": int(len(post)),
        "typical_error_x": round(float(math.exp(np.median(err_s))), 3),
        "p80_error_x": round(float(math.exp(np.percentile(err_s, 80))), 3),
        "mean_abs_log_error": round(float(err_s.mean()), 4),
        "rank_correlation": round(spearman(pred_student, y_post), 3),
        "gain_vs_segment": round(float((err_seg.mean() - err_s.mean()) / err_seg.mean()), 4),
        "cut_at": str(cut),
        "teacher_typical_error_x_same_split": round(float(math.exp(np.median(err_t))), 3),
    }
    print("export walk-forward (time-split replica):", json.dumps(wf), flush=True)

    # --- bands exactly as production derives them
    bands = {}
    for market in ("mvp", "auction"):
        bands[market] = {}
        for d in (1, 2, 3, 4):
            wide = fp.band_radius_info(cells, market, d, state.get("target"))
            likely = fp.band_radius_info(cells, market, d, fp.LIKELY_TARGET)
            if wide is None:  # production falls back to per-market radii
                wide = {"radius": state["radius"][market], "group": fp._group_name(market, None),
                        "n_tested": None, "typical_error_x": None}
                likely = {"radius": (state.get("radius_50") or {}).get(market, wide["radius"])}
            bands[market][str(d)] = {
                "wide_log": round(float(wide["radius"]), 6),
                "likely_log": round(float((likely or wide)["radius"]), 6),
                "group": wide.get("group"),
                "n_tested": wide.get("n_tested"),
                "typical_error_x": wide.get("typical_error_x"),
            }
    print("bands:", json.dumps(bands), flush=True)

    def export_trees(est: HistGradientBoostingRegressor) -> list[dict]:
        # predict.js averages leaf values over trees; boosting sums them onto a baseline.
        # Encoding leaf' = n_trees * value + baseline makes the browser's mean come out at
        # baseline + sum(values), which is exactly the fitted model's prediction.
        baseline = float(np.ravel(est._baseline_prediction)[0])
        preds = [p for row in est._predictors for p in row]
        n = len(preds)
        trees = []
        for p in preds:
            f, t, l, r = [], [], [], []
            for nd in p.nodes:
                if nd["is_leaf"]:
                    f.append(-2)
                    t.append(round(float(nd["value"]) * n + baseline, 6))
                    l.append(0)
                    r.append(0)
                else:
                    f.append(int(nd["feature_idx"]))
                    # full precision: some thresholds exactly equal a possible feature value
                    # (e.g. log10(13)), and rounding one down flips the split at runtime
                    t.append(float(nd["num_threshold"]))
                    l.append(int(nd["left"]))
                    r.append(int(nd["right"]))
            trees.append({"f": f, "t": t, "l": l, "r": r})
        # parity: walking the exported trees (predict.js rules) must reproduce the fit
        sub = x_hold[:2000]
        walked = []
        for row in sub:
            s = 0.0
            for tr in trees:
                i = 0
                while tr["f"][i] >= 0:
                    i = tr["l"][i] if row[tr["f"][i]] <= tr["t"][i] else tr["r"][i]
                s += tr["t"][i]
            walked.append(s / len(trees))
        maxdiff = float(np.abs(np.array(walked) - est.predict(sub)).max())
        print(f"export parity vs fitted student: max |diff| over 2000 plates = {maxdiff:.6f}", flush=True)
        assert maxdiff < 1e-3, maxdiff
        return trees

    trees = export_trees(student)
    trained_through = fair["trained_through"]
    trained_str = trained_through.strftime("%Y-%m-%d %H:%M:%S") if hasattr(trained_through, "strftime") else str(trained_through)
    model = {
        "schema": "plate-fair-price-web-v2",
        "exported_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "model_version": fair["version"],
        "export_kind": f"distilled student forest ({name})",
        "trained_through": trained_str,
        "n_training_rows": int(fair["n_training"]),
        "n_trees": len(trees),
        "caveat": (f"A {len(trees)}-tree stand-in for the production 300-tree forest, not the forest itself. "
                   "It reproduces the console's figure within the fidelity figures below, and it does not apply "
                   "the relisted-plate blend, which needs the plate's own earlier close."),
        "target": old["target"],
        "input": {"number": old["input"]["number"], "letters": old["input"]["letters"],
                  "market": ["mvp", "auction"], "tier": list(fp.TIER_VALUES), "plate_type": list(fp.PLATE_TYPE_VALUES)},
        "feature_order": list(old["feature_order"]),
        "feature_notes": old["feature_notes"],
        "trees": trees,
        "word_letters": lex,
        "arabic_to_latin": old["arabic_to_latin"],
        "bands": bands,
        "fidelity_to_production_model": {
            **fid,
            "sample": (f"{fid['n']} held-out random plates, balanced across 1/2/3/4-digit values, "
                       "structured and uniform letter shapes, both markets, tier and plate type including unknown; "
                       f"student trained on {len(train)} teacher-labelled plates of the same draw"),
        },
        "export_walk_forward": {k: v for k, v in wf.items() if k not in ("cut_at", "teacher_typical_error_x_same_split")},
        "export_walk_forward_note": (f"Time-split replica: teacher and student fitted only on closes before {str(cut)[:10]}, "
                                     f"student distilled from that teacher, judged on {len(post)} later closes. "
                                     "The shipped student is distilled the same way from the full production forest."),
        "production_walk_forward": {
            "n": backtest["metrics"]["n"],
            "typical_error_x": backtest["metrics"]["typical_error_x"],
            "p80_error_x": backtest["metrics"]["p80_error_x"],
            "mean_abs_log_error": backtest["metrics"]["mean_abs_log_error"],
            "rank_correlation": backtest["metrics"]["rank_correlation"],
            "gain_vs_segment": backtest["metrics"]["gain_vs_segment"],
            "gain_ci95_abs": backtest["metrics"]["gain_ci95_abs"],
        },
        "production_baselines": backtest["baselines"],
        "reliability": backtest["reliability"],
        "type_reliability": backtest["type_reliability"],
        "gate": fair["gate"],
        "n_out_of_fold": int(backtest["metrics"]["n"]),
    }
    out_path.write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size = out_path.stat().st_size
    print(f"wrote {out_path} ({size/1024:.0f} KiB raw)", flush=True)
    # stash the python-side student predictions for the JS parity check
    np.savez(tmp / "parity.npz", x_hold=x_hold, y_hold=y_hold,
             student_hold=student.predict(x_hold))
    with open(tmp / "holdout.json", "w", encoding="utf-8") as f:
        json.dump(holdout, f)
    print(f"parity artifacts in {tmp}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
