"""ESCO engine, version 2 (built by notebooks/04_NLP_pipeline_v2.ipynb).

Same scoring as src/recommender.py (v1). Differences:
- reads the v2 artefacts in data/v2/ (off-topic skills removed from the scoring reference);
- a skill can belong to several blocks (data/v2/processed/skill_blocks.csv): block scores
  use that membership, while the job score still counts each job-skill relation once;
- optional matching on ESCO alternative labels (USE_ALT_LABELS, off by default).

The score is a heuristic semantic coverage, not a probability.
"""
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data" / "v2" / "processed"
EMBEDDINGS = ROOT / "data" / "v2" / "embeddings" / "skills_embeddings.npz"
USE_ALT_LABELS = False


@lru_cache(maxsize=1)
def _load():
    """Load the artefacts exported by notebook 04 v2 and the model, once."""
    from sentence_transformers import SentenceTransformer
    skills = pd.read_csv(DATA / "skills_enriched.csv")
    reference = pd.read_csv(DATA / "reference_final.csv")
    memberships = pd.read_csv(DATA / "skill_blocks.csv")
    with np.load(EMBEDDINGS, allow_pickle=False) as archive:
        vectors = archive["vectors"]
        ids = archive["skill_ids"]
        model_name = str(archive["model_name"].item())
        alt_vectors = archive["alt_vectors"]
        alt_index = archive["alt_skill_index"]
    if model_name != MODEL_NAME or not np.array_equal(ids, skills.skill_id.to_numpy(dtype=str)):
        raise ValueError("Artefacts incohérents : réexécuter le notebook 04 v2.")
    if vectors.shape != (len(skills), 384) or not np.isfinite(vectors).all():
        raise ValueError("Embeddings invalides : réexécuter le notebook 04 v2.")
    if not skills.skill_id.is_unique or not reference.skill_id.isin(skills.skill_id).all():
        raise ValueError("Référentiel incohérent.")
    if not memberships.skill_id.isin(skills.skill_id).all():
        raise ValueError("Appartenance aux blocs incohérente.")
    return skills, reference, memberships, vectors, alt_vectors, alt_index, SentenceTransformer(MODEL_NAME)


def normalize(text):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", str(text))).strip()


def encode(texts):
    model = _load()[-1]
    return model.encode(list(texts), normalize_embeddings=True, convert_to_numpy=True, show_progress_bar=False)


NEGATIVE = re.compile(r"\b(?:ne|n['’])\s*[^.!?;]{0,80}?\b(?:pas|jamais|plus|aucun[e]?)\b|\b(?:aucun[e]? expérience|sans expérience|pas d['’]expérience|pas de compétence|je sais pas|je maîtrise pas|je connais pas)\b", re.I)


def positive_texts(responses):
    if isinstance(responses, str):
        responses = [responses]
    texts = [normalize(t) for t in responses if isinstance(t, str) and t.strip()]
    if not texts:
        raise ValueError("Fournir au moins une description de compétence ou expérience.")
    clauses = [part.strip() for text in texts for part in re.split(r"(?<=[.!?;])\s+|\bmais\b", text, flags=re.I) if part.strip()]
    return [part for part in clauses if not NEGATIVE.search(part)]


def max_by_skill(sim_alt, alt_index, n_skills):
    """For each skill, the best similarity over its alternative labels (-1 when it has none)."""
    out = np.full((sim_alt.shape[0], n_skills), -1.0, dtype=sim_alt.dtype)
    if len(alt_index) == 0:
        return out
    order = np.argsort(alt_index, kind="stable")
    sorted_idx = alt_index[order]
    starts = np.flatnonzero(np.r_[True, sorted_idx[1:] != sorted_idx[:-1]])
    out[:, sorted_idx[starts]] = np.maximum.reduceat(sim_alt[:, order], starts, axis=1)
    return out


def semantic_scores(responses, use_alt_labels=None):
    use_alt = USE_ALT_LABELS if use_alt_labels is None else use_alt_labels
    texts = positive_texts(responses)
    skills, _, _, skill_vectors, alt_vectors, alt_index, _ = _load()
    result = skills[["skill_id", "skill_name", "block"]].copy()
    if not texts:
        result["similarity"] = -1.0
        result["matched_response"] = ""
        return result
    text_vectors = encode(texts)
    similarity = text_vectors @ skill_vectors.T
    if use_alt:
        similarity = np.maximum(similarity, max_by_skill(text_vectors @ alt_vectors.T, alt_index, len(skills)))
    result["similarity"] = similarity.max(axis=0).clip(-1, 1)
    result["matched_response"] = np.array(texts)[similarity.argmax(axis=0)]
    return result


LOW, HIGH = 0.30, 0.75
WEIGHTS = {"essential": 2.0, "optional": 1.0}


def compute_scores(responses, use_alt_labels=None):
    scores = semantic_scores(responses, use_alt_labels)
    scores["coverage"] = ((scores.similarity - LOW) / (HIGH - LOW)).clip(0, 1)
    _, reference, memberships, *_ = _load()
    detail = reference.merge(scores[["skill_id", "similarity", "coverage", "matched_response"]], on="skill_id", validate="many_to_one")
    detail["weight"] = detail.relation_type.map(WEIGHTS)
    detail["weighted"] = detail.coverage * detail.weight
    keys = ["occupation_id", "occupation_name"]
    # Job score: each job-skill relation counted once.
    jobs = detail.groupby(keys, as_index=False).agg(weighted=("weighted", "sum"), weight=("weight", "sum"))
    jobs["score"] = jobs.weighted / jobs.weight
    jobs = jobs.sort_values(["score", "occupation_id"], ascending=[False, True]).reset_index(drop=True)
    # Block scores: a skill counts in every block it belongs to.
    exploded = detail.drop(columns="block").merge(memberships[["skill_id", "block"]], on="skill_id")
    by_block = exploded.groupby(keys + ["block"], as_index=False).agg(weighted=("weighted", "sum"), weight=("weight", "sum"))
    by_block["score"] = by_block.weighted / by_block.weight
    return scores, detail, by_block, jobs


MIN_JOB_SCORE = 0.05
MIN_EVIDENCE = 0.45


def recommend_jobs(responses, top_k=3, use_alt_labels=None):
    scores, detail, by_block, jobs = compute_scores(responses, use_alt_labels)
    results = []
    for job in jobs.itertuples(index=False):
        if len(results) >= top_k or job.score < MIN_JOB_SCORE:
            break
        d = detail[detail.occupation_id == job.occupation_id]
        strongest = d[d.similarity >= MIN_EVIDENCE].nlargest(3, "similarity")
        if strongest.empty:
            continue
        gaps = d[(d.relation_type == "essential") & (d.coverage < 0.5)].nsmallest(3, "coverage")
        strengths = strongest.skill_name.tolist()
        missing = gaps.skill_name.tolist()
        bs = by_block[by_block.occupation_id == job.occupation_id]
        explanation = ("Correspondances principales : " + ", ".join(strengths) if strengths else "Aucune correspondance suffisamment documentée.")
        if missing:
            explanation += ". Compétences essentielles à documenter : " + ", ".join(missing)
        results.append({
            "occupation_id": job.occupation_id,
            "job": job.occupation_name,
            "display_name": d.display_name.iloc[0],
            "rank": len(results) + 1,
            "score": round(float(job.score) * 100, 2),
            "block_scores": {r.block: round(float(r.score) * 100, 2) for r in bs.itertuples()},
            "strengths": strengths,
            "gaps": missing,
            "evidence": strongest[["skill_name", "similarity", "matched_response"]].to_dict("records"),
            "explanation": explanation,
        })
    return results
