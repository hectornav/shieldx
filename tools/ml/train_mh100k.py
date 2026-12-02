#!/usr/bin/env python3
"""
ShieldX — clasificador local de malware entrenado con MH-100K (2010-2022).

MH-100K (CC BY 4.0): 101.934 APKs de AndroZoo etiquetados con VirusTotal
(malware = >= 4 motores), con 166 permisos, 250 acciones de intent y
24.417 llamadas a la API de Android.
  https://huggingface.co/datasets/hendriow/mh100k
  https://github.com/Malware-Hunter/MH-100K-dataset

Las características se pueden calcular igual en el móvil:
  Permission::X              → permiso solicitado X               (p:X)
  Intent::X                  → acción de intent-filter acabada en X (a:X, del AndroidManifest)
  APICall::Lpkg/Clase.m()    → referencia a método en el DEX        (m:Lpkg/Clase;.m)

Uso:
  python3 tools/ml/train_mh100k.py --data DIR_CON_PARQUET \
      --out android/app/src/main/assets/models/malware_model.json
DIR debe contener mh100.parquet, mh100-labels.csv y (opcional) mh100_labels.csv
(metadatos con la API objetivo, para la prueba de generalización temporal).
"""
import argparse
import gc
import json
import re
import sys
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.parquet as pq
from scipy import sparse
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold

API_RE = re.compile(r"^(L[\w/$]+)\.([\w$<>]+)\(\)$")


def terms_for(name):
    kind, _, value = name.partition("::")
    if kind == "Permission":
        return ["p:" + value]
    if kind == "Intent":
        return ["a:" + value]
    if kind == "APICall":
        m = API_RE.match(value)
        if not m:
            return None
        return ["m:" + m.group(1) + ";." + m.group(2)]
    return None


def short_name(name):
    kind, _, value = name.partition("::")
    if kind == "APICall":
        m = API_RE.match(value)
        if m:
            return m.group(1).rsplit("/", 1)[-1] + "." + m.group(2)
    return value


def select_features(pf, names, y, min_support, top_k):
    """chi² por bloques de columnas para no cargar la matriz entera (2,5 GB)."""
    n, n_mal = len(y), int(y.sum())
    scores, support = np.zeros(len(names)), np.zeros(len(names), dtype=np.int64)
    step = 1500
    for start in range(0, len(names), step):
        cols = names[start:start + step]
        block = pq.read_table(pf, columns=cols).to_pandas().to_numpy(dtype=np.int8) > 0
        a = block[y == 1].sum(0).astype(float)          # malware con la característica
        b = block[y == 0].sum(0).astype(float)          # benignas con la característica
        tot = a + b
        support[start:start + len(cols)] = tot
        c, d = n_mal - a, (n - n_mal) - b
        num = n * (a * d - b * c) ** 2
        den = (a + b) * (c + d) * (a + c) * (b + d)
        scores[start:start + len(cols)] = np.where(den > 0, num / np.maximum(den, 1), 0)
        del block
        gc.collect()
    ok = (support >= min_support) & np.array([terms_for(nm) is not None for nm in names])
    idx = np.where(ok)[0]
    idx = idx[np.argsort(-scores[idx])][:top_k]
    return sorted(idx.tolist())


def load_matrix(pf, names, idx):
    cols = [names[i] for i in idx]
    parts = []
    for start in range(0, len(cols), 1000):
        block = pq.read_table(pf, columns=cols[start:start + 1000]).to_pandas().to_numpy(dtype=np.int8)
        parts.append(sparse.csr_matrix((block > 0).astype(np.float32)))
        del block
        gc.collect()
    return sparse.hstack(parts, format="csr")


def threshold_at_fpr(proba, y, max_fpr):
    benign = np.sort(proba[y == 0])
    return max(float(benign[int(np.ceil((1 - max_fpr) * len(benign))) - 1]), 0.5)


def metrics(proba, y, thr):
    pred = proba >= thr
    return {"auc": round(float(roc_auc_score(y, proba)), 4),
            "detection_rate": round(float(pred[y == 1].mean()), 4),
            "false_positive_rate": round(float(pred[y == 0].mean()), 4),
            "accuracy": round(float((pred == y).mean()), 4)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--top-k", type=int, default=3000)
    ap.add_argument("--min-support", type=int, default=150)
    ap.add_argument("--C", type=float, default=0.3)
    ap.add_argument("--max-fpr", type=float, default=0.01)
    args = ap.parse_args()
    data = Path(args.data)

    pf = pq.ParquetFile(data / "mh100.parquet")
    names = pf.schema_arrow.names
    y = pd.read_csv(data / "mh100-labels.csv")["class"].to_numpy().astype(int)
    print(f"{len(y)} apps, {y.sum()} malware, {len(names)} características")

    idx = select_features(data / "mh100.parquet", names, y, args.min_support, args.top_k)
    X = load_matrix(data / "mh100.parquet", names, idx)
    feat = [names[i] for i in idx]
    print(f"seleccionadas {len(feat)} características → matriz {X.shape}, {X.nnz} valores no nulos")

    def model():
        return LogisticRegression(C=args.C, max_iter=3000, solver="liblinear", class_weight="balanced")

    # 1) Validación cruzada estratificada
    proba = np.zeros(len(y))
    for tr, te in StratifiedKFold(5, shuffle=True, random_state=42).split(X, y):
        proba[te] = model().fit(X[tr], y[tr]).predict_proba(X[te])[:, 1]
    thr = threshold_at_fpr(proba, y, args.max_fpr)
    cv = metrics(proba, y, thr)
    print(f"CV 5-fold: {cv} umbral={thr:.3f}")

    # 2) Generalización a apps más nuevas: entrenar con targetSdk <= 27, probar con >= 28
    temporal = None
    meta_path = data / "mh100_labels.csv"
    if meta_path.exists():
        api = pd.read_csv(meta_path)["API"].to_numpy()
        old, new = api <= 27, api >= 28
        m = model().fit(X[old], y[old])
        p_old = m.predict_proba(X[old])[:, 1]
        thr_old = threshold_at_fpr(p_old, y[old], args.max_fpr)
        temporal = metrics(m.predict_proba(X[new])[:, 1], y[new], thr_old)
        temporal["test_apps"] = int(new.sum())
        temporal["test_malware"] = int(y[new].sum())
        print(f"Temporal (entrena API<=27, prueba API>=28): {temporal}")

    # Modelo final con todo
    final = model().fit(X, y)
    coefs = final.coef_[0]
    features = []
    for name, w in zip(feat, coefs):
        if abs(w) < 0.01:
            continue
        features.append({"name": short_name(name), "terms": terms_for(name), "w": round(float(w), 4)})
    out = {
        "format": 2,
        "type": "logistic_regression",
        "version": date.today().isoformat() + "-mh100k",
        "dataset": "MH-100K (AndroZoo 2010-2022, etiquetas VirusTotal >= 4)",
        "samples": int(len(y)),
        "metrics": {"cv": cv, "temporal": temporal},
        "threshold": round(thr, 4),
        "bias": round(float(final.intercept_[0]), 5),
        "features": features,
    }
    Path(args.out).write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(features)} características con peso; modelo en {args.out} ({Path(args.out).stat().st_size // 1024} KB)")
    for f in sorted(features, key=lambda f: -f["w"])[:15]:
        print(f"  {f['w']:+.2f}  {f['name']}")


if __name__ == "__main__":
    sys.exit(main())
