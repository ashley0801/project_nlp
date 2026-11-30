"""Moteur ESCO issu du notebook 04_NLP_pipeline.
Le score est une couverture sémantique heuristique, pas une probabilité.
"""
import re
import unicodedata
from pathlib import Path
from functools import lru_cache

import numpy as np
import pandas as pd

MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
DATA = Path(__file__).resolve().parent.parent / "data" / "processed"

@lru_cache(maxsize=1)
def _load():
    """Charge les artefacts exportés par le notebook et le modèle une seule fois."""
    from sentence_transformers import SentenceTransformer
    skills = pd.read_csv(DATA / "skills_enriched.csv")
    reference = pd.read_csv(DATA / "reference_final.csv")
    with np.load(DATA.parent / "embeddings" / "skills_embeddings.npz", allow_pickle=False) as archive:
        vectors = archive["vectors"]
        ids = archive["skill_ids"]
        model_name = str(archive["model_name"].item())
    if model_name != MODEL_NAME or not np.array_equal(ids, skills.skill_id.to_numpy(dtype=str)):
        raise ValueError("Artefacts incohérents : réexécuter le notebook 04.")
    if vectors.shape != (len(skills), 384) or not np.isfinite(vectors).all():
        raise ValueError("Embeddings invalides : réexécuter le notebook 04.")
    if not skills.skill_id.is_unique or not reference.skill_id.isin(skills.skill_id).all():
        raise ValueError("Référentiel incohérent.")
    return skills, reference, vectors, SentenceTransformer(MODEL_NAME)

def normalize(text):
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', str(text))).strip()

def encode(texts):
    model = _load()[3]
    return model.encode(list(texts), normalize_embeddings=True, convert_to_numpy=True, show_progress_bar=False)

NEGATIVE = re.compile(r"\b(?:ne|n['’])\s*[^.!?;]{0,80}?\b(?:pas|jamais|plus|aucun[e]?)\b|\b(?:aucun[e]? expérience|sans expérience|pas d['’]expérience|pas de compétence|je sais pas|je maîtrise pas|je connais pas)\b", re.I)

def positive_texts(responses):
    if isinstance(responses, str):
        responses = [responses]
    texts = [normalize(t) for t in responses if isinstance(t, str) and t.strip()]
    if not texts:
        raise ValueError('Fournir au moins une description de compétence ou expérience.')
    clauses = [part.strip() for text in texts for part in re.split(r'(?<=[.!?;])\s+|\bmais\b', text, flags=re.I) if part.strip()]
    return [part for part in clauses if not NEGATIVE.search(part)]

def _notify(progress, step, message):
    if progress is not None:
        progress(step, message)


def semantic_scores(responses, progress=None):
    _notify(progress, 1, "Préparation des réponses")
    texts = positive_texts(responses)
    _notify(progress, 2, "Chargement de SBERT et du référentiel ESCO")
    skills, _, skill_vectors, _ = _load()
    result = skills[['skill_id','skill_name','block']].copy()
    if not texts:
        _notify(progress, 3, "Aucun texte affirmatif à encoder")
        _notify(progress, 4, "Aucune comparaison sémantique nécessaire")
        result['similarity'] = -1.0
        result['matched_response'] = ''
        return result
    _notify(progress, 3, "Encodage sémantique du profil")
    user_vectors = encode(texts)
    _notify(progress, 4, "Comparaison des vecteurs par similarité cosinus")
    similarity = user_vectors @ skill_vectors.T
    result['similarity'] = similarity.max(axis=0).clip(-1,1)
    result['matched_response'] = np.array(texts)[similarity.argmax(axis=0)]
    return result


LOW, HIGH = 0.30, 0.75
WEIGHTS = {'essential': 2.0, 'optional': 1.0}

def compute_scores(responses, progress=None):
    scores = semantic_scores(responses, progress=progress)
    _notify(progress, 5, "Calcul de la couverture et classement des métiers")
    scores['coverage'] = ((scores.similarity - LOW)/(HIGH-LOW)).clip(0,1)
    reference = _load()[1]
    detail = reference.merge(scores[['skill_id','similarity','coverage','matched_response']], on='skill_id', validate='many_to_one')
    detail['weight'] = detail.relation_type.map(WEIGHTS)
    detail['weighted'] = detail.coverage * detail.weight
    keys = ['occupation_id','occupation_name']
    by_block = detail.groupby(keys+['block'], as_index=False).agg(weighted=('weighted','sum'), weight=('weight','sum'))
    by_block['score'] = by_block.weighted / by_block.weight
    jobs = by_block.groupby(keys, as_index=False).agg(weighted=('weighted','sum'), weight=('weight','sum'))
    jobs['score'] = jobs.weighted/jobs.weight
    jobs = jobs.sort_values(['score','occupation_id'], ascending=[False,True]).reset_index(drop=True)
    return scores, detail, by_block, jobs


MIN_JOB_SCORE = 0.05
MIN_EVIDENCE = 0.45

def recommend_jobs(responses, top_k=3, progress=None):
    """Retourne les recommandations ; callback progress(step, message) facultatif."""
    scores, detail, by_block, jobs = compute_scores(responses, progress=progress)
    _notify(progress, 6, "Construction des explications")
    results = []
    for job in jobs.itertuples(index=False):
        if len(results) >= top_k or job.score < MIN_JOB_SCORE:
            break
        d = detail[detail.occupation_id == job.occupation_id]
        strongest = d[d.similarity >= MIN_EVIDENCE].nlargest(3,'similarity')
        if strongest.empty:
            continue
        gaps = d[(d.relation_type == 'essential') & (d.coverage < 0.5)].nsmallest(3,'coverage')
        strengths = strongest.skill_name.tolist()
        missing = gaps.skill_name.tolist()
        bs = by_block[by_block.occupation_id == job.occupation_id]
        explanation = ('Correspondances principales : ' + ', '.join(strengths) if strengths else 'Aucune correspondance suffisamment documentée.')
        if missing:
            explanation += '. Compétences essentielles à documenter : ' + ', '.join(missing)
        results.append({'occupation_id': job.occupation_id, 'job': job.occupation_name, 'rank': len(results)+1, 'score': round(float(job.score)*100,2), 'block_scores': {r.block: round(float(r.score)*100,2) for r in bs.itertuples()}, 'strengths': strengths, 'gaps': missing, 'evidence': strongest[['skill_name','similarity','matched_response']].to_dict('records'), 'explanation': explanation})
    _notify(progress, 7, "Analyse terminée")
    return results

