# 1. IMPORTATIONS

import re
import unicodedata
from pathlib import Path
from functools import lru_cache

import numpy as np
import pandas as pd

from src.cv_schema import (
    TOOL_CATALOG,
    DOMAIN_NAMES,
    validate_profile
)


# 2. CONFIGURATION DU MOTEUR NLP

MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"

DATA = Path(__file__).resolve().parent.parent / "data" / "processed"

LOW, HIGH = .50, .75

WEIGHTS = {
    "essential": 3.,
    "optional": 1.
}

MIN_JOB_SCORE = 0.

MIN_EVIDENCE = .45

BLOCKS = DOMAIN_NAMES

FACTORS = [0., .25, .50, .75, 1.]

UNKNOWN_LEVEL_FACTOR = .50

PROJECT_FACTOR = .50


# 3. CHARGEMENT DU MODELE ET DES ARTEFACTS

@lru_cache(maxsize=1)
def _load():

    from sentence_transformers import SentenceTransformer

    skills = pd.read_csv(
        DATA / "skills_enriched.csv"
    )

    reference = pd.read_csv(
        DATA / "reference_final.csv"
    )

    with np.load(
        DATA.parent / "embeddings" / "skills_embeddings.npz",
        allow_pickle=False
    ) as archive:

        vectors = archive["vectors"]

        ids = archive["skill_ids"]

        model_name = str(
            archive["model_name"].item()
        )

    if (
        model_name != MODEL_NAME
        or not np.array_equal(
            ids,
            skills.skill_id.to_numpy(dtype=str)
        )
    ):

        raise ValueError(
            "Artefacts incohérents : réexécuter le notebook 04."
        )

    if (
        vectors.shape != (len(skills), 384)
        or not np.isfinite(vectors).all()
    ):

        raise ValueError(
            "Embeddings invalides : réexécuter le notebook 04."
        )

    if (
        not skills.skill_id.is_unique
        or not reference.skill_id.isin(skills.skill_id).all()
    ):

        raise ValueError(
            "Référentiel incohérent."
        )

    return (
        skills,
        reference,
        vectors,
        SentenceTransformer(MODEL_NAME)
    )


# 4. NORMALISATION DES TEXTES

def normalize(text):

    return re.sub(
        r"\s+",
        " ",
        unicodedata.normalize("NFKC", str(text))
    ).strip()


# 5. GENERATION DES EMBEDDINGS

def encode(texts):

    model = _load()[3]

    return model.encode(
        list(texts),
        normalize_embeddings=True,
        convert_to_numpy=True,
        show_progress_bar=False
    )


# 6. DETECTION DES NEGATIONS

NEGATIVE = re.compile(
    r"\b(?:ne|n['’])\s*[^.!?;]{0,80}?\b"
    r"(?:pas|jamais|plus|aucun[e]?)\b"
    r"|\b(?:aucun[e]? expérience|sans expérience|"
    r"pas d['’]expérience|pas de compétence|"
    r"je sais pas|je maîtrise pas|je connais pas)\b",
    re.I
)


# 7. EXTRACTION DES TEXTES POSITIFS

def positive_texts(responses):

    if isinstance(responses, str):

        responses = [responses]

    texts = [
        normalize(text)
        for text in responses
        if isinstance(text, str) and text.strip()
    ]

    if not texts:

        raise ValueError(
            "Fournir au moins une description de compétence ou expérience."
        )

    clauses = [
        part.strip()
        for text in texts
        for part in re.split(
            r"(?<=[.!?;])\s+|\bmais\b",
            text,
            flags=re.I
        )
        if part.strip()
    ]

    return [
        part
        for part in clauses
        if not NEGATIVE.search(part)
    ]


# 8. PONDERATION DES NIVEAUX DE MAITRISE

def _factor(level):

    if level is None:

        return 1.

    if type(level) is not int or not 1 <= level <= 5:

        raise ValueError(
            "Niveau attendu : entier de 1 à 5 ou null."
        )

    return FACTORS[level - 1]


# 9. EXTRACTION DES PREUVES DE COMPETENCES

def evidence_rows(responses=None, profile=None):

    rows = []

    # 9.1. AJOUT D'UNE PREUVE

    def add(
        text,
        level=None,
        block=None,
        label="text",
        factor_override=None
    ):

        factor = (
            _factor(level)
            if factor_override is None
            else factor_override
        )

        if isinstance(text, str) and text.strip():

            rows.extend(
                (part, factor, block, label, level)
                for part in positive_texts([text])
            )

    # 9.2. COMPATIBILITE AVEC LES ANCIENNES REPONSES TEXTUELLES

    if profile is None:

        if isinstance(responses, str):

            responses = [responses]

        for text in responses or []:

            add(text)

    # 9.3. EXPLOITATION DU NOUVEAU PROFIL STRUCTURE

    elif "selectedToolIds" in profile:

        profile = validate_profile(profile)

        selected_tools = profile["selectedToolIds"]

        tool_details = profile["toolDetails"]

        for tool_id in selected_tools:

            tool = TOOL_CATALOG[tool_id]

            tool_name = tool["name"]

            domains = tool["domains"]

            details = tool_details.get(tool_id, {})

            level = details.get("level")

            uses = details.get("uses", [])

            example = details.get("example", "")

            factor = (
                UNKNOWN_LEVEL_FACTOR
                if level is None
                else _factor(level)
            )

            if factor == 0:

                continue

            source_block = (
                domains[0]
                if len(domains) == 1
                else None
            )

            # 9.3.1. OUTIL SELECTIONNE

            add(
                f"J'ai utilisé {tool_name}.",
                level=level,
                block=source_block,
                label=tool_name,
                factor_override=factor
            )

            # 9.3.2. USAGES DE L'OUTIL

            for usage in uses:

                add(
                    f"J'ai utilisé {tool_name} pour : {usage}.",
                    level=level,
                    block=source_block,
                    label=tool_name,
                    factor_override=factor
                )

            # 9.3.3. EXEMPLE CONCRET D'UTILISATION

            add(
                example,
                level=level,
                block=source_block,
                label=tool_name,
                factor_override=factor
            )

        # 9.3.4. PROJETS ET EXPERIENCES REELLES

        projects = profile.get("projects", "")

        add(
            projects,
            level=None,
            block=None,
            label="projects",
            factor_override=PROJECT_FACTOR
        )

    # 9.4. COMPATIBILITE AVEC LES ANCIENS PROFILS PAR BLOCS

    else:

        blocks = profile.get("blocks", [])

        seen = set()

        for block in blocks:

            block_id = block.get("id")

            if (
                not block_id
                or block_id not in BLOCKS
                or block_id in seen
            ):

                raise ValueError(
                    "Chaque bloc doit avoir un id connu et unique."
                )

            seen.add(block_id)

            level = block.get("level")

            _factor(level)

            tools = block.get("tools", [])

            activities = block.get("activities", [])

            if level == 1 and (
                tools
                or activities
                or block.get("guidedAnswer") == "Oui"
                or block.get("text", "").strip()
            ):

                raise ValueError(
                    "Bloc sans connaissance mais avec preuves : "
                    + block_id
                )

            add(
                block.get("text", ""),
                level,
                block_id
            )

            for activity in activities:

                add(
                    f"J'ai déjà réalisé cette activité : {activity}.",
                    block.get("activity_levels", {}).get(
                        activity,
                        level
                    ),
                    block_id,
                    activity
                )

            for tool in tools:

                add(
                    f"J'ai déjà utilisé {tool} dans le domaine suivant : "
                    f"{BLOCKS[block_id]}.",
                    block.get("tool_levels", {}).get(
                        tool,
                        level
                    ),
                    block_id,
                    tool
                )

    return list(dict.fromkeys(rows))


# 10. CONSTRUCTION DU MODELE LEXICAL TF-IDF

@lru_cache(maxsize=1)
def _lexical():

    from sklearn.feature_extraction.text import TfidfVectorizer

    skills = _load()[0]

    corpus = (
        skills.skill_name.fillna("")
        + ". "
        + skills.skill_description.fillna("")
    ).map(normalize).tolist()

    tf = TfidfVectorizer(
        ngram_range=(1, 2),
        token_pattern=r"(?u)\b\w+\b"
    )

    return tf, tf.fit_transform(corpus)


# 11. CALCUL DES SCORES SEMANTIQUES

def semantic_scores(
    responses=None,
    *,
    profile=None,
    method="sbert",
    low=LOW
):

    if method not in ("sbert", "hybrid"):

        raise ValueError(
            "Méthode inconnue."
        )

    rows = evidence_rows(
        responses,
        profile
    )

    skills, _, vectors, _ = _load()

    result = skills[
        ["skill_id", "skill_name", "block"]
    ].copy()

    if not rows:

        empty_values = {
            "similarity": -1.,
            "coverage": 0.,
            "matched_response": "",
            "proof": False,
            "mastery_level": None,
            "source_block": None
        }

        for key, value in empty_values.items():

            result[key] = value

        return result

    # 11.1. EXTRACTION DES TEXTES ET DES COEFFICIENTS

    texts = [
        row[0]
        for row in rows
    ]

    factors = np.array([
        row[1]
        for row in rows
    ])

    # 11.2. CALCUL DE LA SIMILARITE COSINUS

    similarity = (
        encode(texts) @ vectors.T
    ).clip(-1, 1)

    # 11.3. CALCUL DE LA COUVERTURE SEMANTIQUE

    per = np.clip(
        (similarity - low) / (HIGH - low),
        0,
        1
    )

    # 11.4. METHODE HYBRIDE SBERT ET TF-IDF

    if method == "hybrid":

        tf, matrix = _lexical()

        lexical = (
            tf.transform(texts) @ matrix.T
        ).toarray()

        per = (
            .75 * per
            + .25 * np.clip(lexical / .20, 0, 1)
        )

    # 11.5. APPLICATION DES NIVEAUX DE MAITRISE

    per *= factors[:, None]

    # 11.6. SELECTION DE LA MEILLEURE CORRESPONDANCE

    indices = per.argmax(axis=0)

    columns = np.arange(len(skills))

    result["coverage"] = per[
        indices,
        columns
    ]

    result["similarity"] = similarity[
        indices,
        columns
    ]

    result["matched_response"] = [
        rows[index][0]
        for index in indices
    ]

    result["mastery_level"] = [
        rows[index][4]
        for index in indices
    ]

    result["source_block"] = [
        rows[index][2]
        for index in indices
    ]

    result["proof"] = (
        (similarity >= MIN_EVIDENCE)
        & (factors[:, None] > 0)
    ).any(axis=0)

    return result


# 12. CALCUL DES SCORES PAR DOMAINE ET PAR METIER

def compute_scores(
    responses=None,
    *,
    profile=None,
    method="sbert",
    legacy=False
):

    scores = semantic_scores(
        responses,
        profile=profile,
        method=method,
        low=.30 if legacy else LOW
    )

    reference = _load()[1]

    detail = reference.merge(
        scores.drop(
            columns=["skill_name", "block"]
        ),
        on="skill_id",
        validate="many_to_one"
    )

    # 12.1. PONDERATION DES COMPETENCES ESCO

    detail["weight"] = detail.relation_type.map(
        {
            "essential": 2.,
            "optional": 1.
        }
        if legacy
        else WEIGHTS
    )

    detail["weighted"] = (
        detail.coverage * detail.weight
    )

    keys = [
        "occupation_id",
        "occupation_name"
    ]

    # 12.2. CALCUL DES SCORES PAR DOMAINE

    by_block = detail.groupby(
        keys + ["block"],
        as_index=False
    ).agg(
        weighted=("weighted", "sum"),
        weight=("weight", "sum")
    )

    by_block["score"] = (
        by_block.weighted / by_block.weight
    )

    # 12.3. CALCUL DES SCORES PAR METIER

    jobs = by_block.groupby(
        keys,
        as_index=False
    ).agg(
        weighted=("weighted", "sum"),
        weight=("weight", "sum")
    )

    jobs["score"] = (
        jobs.weighted / jobs.weight
    )

    # 12.4. CLASSEMENT DES METIERS

    jobs = jobs.sort_values(
        [
            "score",
            "occupation_name",
            "occupation_id"
        ],
        ascending=[
            False,
            True,
            True
        ]
    ).reset_index(drop=True)

    return scores, detail, by_block, jobs


# 13. CALCUL DES SCORES D'AFFINITE

def affinity_scores(profile, detail):

    if profile is None:

        return {}

    preferences = profile.get(
        "preferences",
        {}
    )

    # 13.1. RECUPERATION DES DOMAINES D'INTERET

    interests = set(
        preferences.get("interests", [])
    )

    interests.update(
        profile.get("interests", [])
    )

    interests = {
        BLOCKS.get(interest, interest)
        for interest in interests
    }

    # 13.2. RECUPERATION DES OBJECTIFS PROFESSIONNELS

    goal = preferences.get(
        "career_goals",
        ""
    ).strip()

    data = detail.copy()

    parts = []

    denominator = data.groupby(
        "occupation_id"
    ).weight.sum()

    # 13.3. AFFINITE AVEC LES DOMAINES D'INTERET

    if interests.intersection(BLOCKS.values()):

        parts.append(
            (
                data.weight
                * data.block.isin(interests)
            ).groupby(
                data.occupation_id
            ).sum() / denominator
        )

    # 13.4. AFFINITE AVEC LES OBJECTIFS PROFESSIONNELS

    if goal:

        skills, _, vectors, _ = _load()

        similarity = (
            encode([goal]) @ vectors.T
        )[0]

        coverage = dict(
            zip(
                skills.skill_id,
                np.clip(
                    (similarity - .30) / .45,
                    0,
                    1
                )
            )
        )

        parts.append(
            (
                data.weight
                * data.skill_id.map(coverage)
            ).groupby(
                data.occupation_id
            ).sum() / denominator
        )

    # 13.5. CALCUL DE L'AFFINITE GLOBALE

    return (
        pd.concat(
            parts,
            axis=1
        ).mean(axis=1).to_dict()
        if parts
        else {}
    )


# 14. RECOMMANDATION DES METIERS

def recommend_jobs(
    responses=None,
    top_k=3,
    *,
    profile=None,
    method="sbert",
    ranking="coverage",
    legacy=False
):

    # 14.1. VALIDATION DES PARAMETRES

    if ranking not in (
        "coverage",
        "orientation"
    ):

        raise ValueError(
            "Classement inconnu."
        )

    if legacy and (
        profile is not None
        or method != "sbert"
    ):

        raise ValueError(
            "Mode historique réservé aux textes SBERT."
        )

    # 14.2. VERIFICATION DES PREUVES

    if not evidence_rows(
        responses,
        profile
    ):

        return []

    # 14.3. CALCUL DES SCORES DE COUVERTURE

    scores, detail, by_block, jobs = compute_scores(
        responses,
        profile=profile,
        method=method,
        legacy=legacy
    )

    # 14.4. CALCUL DES SCORES D'AFFINITE

    affinity = affinity_scores(
        profile,
        detail
    )

    jobs["affinity"] = jobs.occupation_id.map(
        affinity
    )

    # 14.5. CALCUL DES SCORES D'ORIENTATION

    jobs["orientation"] = np.where(
        jobs.affinity.notna(),
        .85 * jobs.score + .15 * jobs.affinity,
        jobs.score
    )

    # 14.6. CLASSEMENT PAR ORIENTATION

    if ranking == "orientation":

        jobs = jobs.sort_values(
            [
                "orientation",
                "occupation_name"
            ],
            ascending=[
                False,
                True
            ]
        )

    results = []

    # 14.7. SELECTION DES MEILLEURS METIERS

    for job in jobs.itertuples(index=False):

        if len(results) >= top_k:

            break

        min_score = (
            .05
            if legacy
            else .005
            if method == "sbert"
            else MIN_JOB_SCORE
        )

        if job.score <= 0 or job.score < min_score:

            continue

        job_detail = detail[
            detail.occupation_id == job.occupation_id
        ]

        if not job_detail.proof.any():

            continue

        # 14.8. VERIFICATION DES COMPETENCES TECHNIQUES

        if not legacy:

            domain_proof = (
                job_detail.block.isin([
                    name
                    for key, name in BLOCKS.items()
                    if key != "soft_skills"
                ])
                & (job_detail.coverage > 0)
                & (job_detail.similarity > LOW)
                & job_detail.proof
            )

            if not domain_proof.any():

                continue

        # 14.9. IDENTIFICATION DES POINTS FORTS

        strongest = job_detail[
            (job_detail.coverage > 0)
            & (job_detail.similarity >= MIN_EVIDENCE)
        ].nlargest(
            3,
            "coverage"
        )

        if strongest.empty:

            continue

        # 14.10. IDENTIFICATION DES COMPETENCES MANQUANTES

        gaps = job_detail[
            (job_detail.relation_type == "essential")
            & (job_detail.coverage < .5)
        ].nsmallest(
            3,
            "coverage"
        )

        strengths = strongest.skill_name.tolist()

        missing = gaps.skill_name.tolist()

        block_scores = by_block[
            by_block.occupation_id == job.occupation_id
        ]

        # 14.11. CONSTRUCTION DES PREUVES SEMANTIQUES

        evidence = []

        for row in strongest.itertuples():

            evidence.append({
                "skill_name": row.skill_name,
                "similarity": float(row.similarity),
                "matched_response": row.matched_response,
                "coverage": float(row.coverage),
                "mastery_level": (
                    None
                    if pd.isna(row.mastery_level)
                    else int(row.mastery_level)
                ),
                "source_block": (
                    None
                    if pd.isna(row.source_block)
                    else row.source_block
                )
            })

        # 14.12. GENERATION DE L'EXPLICATION

        explanation = (
            "Correspondances principales : "
            + ", ".join(strengths)
        )

        if missing:

            explanation += (
                ". Compétences essentielles à documenter : "
                + ", ".join(missing)
            )

        # 14.13. CONSTRUCTION DU RESULTAT FINAL

        results.append({
            "occupation_id": job.occupation_id,
            "job": job.occupation_name,
            "rank": len(results) + 1,
            "score": round(float(job.score) * 100, 2),
            "coverage_score": round(float(job.score) * 100, 2),
            "affinity_score": (
                None
                if pd.isna(job.affinity)
                else round(float(job.affinity) * 100, 2)
            ),
            "orientation_score": round(
                float(job.orientation) * 100,
                2
            ),
            "method": method,
            "ranking": ranking,
            "block_scores": {
                row.block: round(
                    float(row.score) * 100,
                    2
                )
                for row in block_scores.itertuples()
            },
            "strengths": strengths,
            "gaps": missing,
            "evidence": evidence,
            "explanation": explanation
        })

    return results