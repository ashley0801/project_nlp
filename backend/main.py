
# 1. IMPORTATIONS

import json
import logging
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, HTTPException, UploadFile, File
from pydantic import BaseModel, ConfigDict
from google.genai import errors

from src.recommender import recommend_jobs
from src.cv_agent import CVAgent
from src.cv_parser import MAX_FILE_SIZE
from src.cv_schema import UserProfile


# 2. INITIALISATION DE L'API

app = FastAPI(title="Career Match API")

logger = logging.getLogger(__name__)

logger = logging.getLogger(__name__)

# Dossier de sauvegarde des réponses (ignoré par git : données personnelles)
RESPONSES_DIR = Path(__file__).resolve().parent.parent / "user_profiles"

logger = logging.getLogger(__name__)


# 2.1. SAUVEGARDE DES REPONSES AU FORMAT JSON

def save_responses(profile, results):

    # Un fichier par soumission : horodatage + identifiant court unique

    submitted_at = datetime.now()
    submission_id = uuid.uuid4().hex[:8]

    path = RESPONSES_DIR / (
        f"{submitted_at:%Y%m%d-%H%M%S}_{submission_id}.json"
    )

    record = {
        "id": submission_id,
        "submitted_at": submitted_at.isoformat(timespec="seconds"),
        "profile": profile,
        "results": results
    }

    # Un échec d'écriture ne doit pas bloquer la recommandation

    try:

        RESPONSES_DIR.mkdir(exist_ok=True)

        path.write_text(
            json.dumps(record, ensure_ascii=False, indent=4),
            encoding="utf-8"
        )

    except OSError:

        logger.exception("Sauvegarde des réponses impossible : %s", path)


# 3. STRUCTURE DES REQUETES

class RecommendationRequest(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        strict=True
    )

    profile: UserProfile


# 4. VERIFICATION DE L'ETAT DE L'API

@app.get("/api/health")
def health():

    return {"status": "ok"}


# 5. RECOMMANDATION DES METIERS

@app.post("/api/recommend")
def recommend(request: RecommendationRequest):

    try:

        profile = request.profile.model_dump()

        results = recommend_jobs(
            profile=profile,
            top_k=3
        )

        # 5.3. SAUVEGARDE DES REPONSES ET DES RESULTATS

        save_responses(
            profile=profile,
            results=results
        )

        # 5.4. TRANSMISSION DES RESULTATS AU FRONTEND

        return {
            "results": results
        }

    # 5.5. GESTION DES ERREURS DE VALIDATION

    except ValueError as exc:

        raise HTTPException(
            status_code=422,
            detail=str(exc)
        ) from exc


# 6. ANALYSE DU CV

@app.post("/api/parse-cv")
def analyze_cv(file: UploadFile = File(...)):

    try:

        # 6.1. LECTURE DU FICHIER

        content = file.file.read(MAX_FILE_SIZE + 1)

        # 6.2. VALIDATION DE LA TAILLE

        if len(content) > MAX_FILE_SIZE:

            raise HTTPException(
                status_code=413,
                detail="Le CV ne doit pas dépasser 10 Mo."
            )

        # 6.3. INITIALISATION DE L'AGENT LANGCHAIN

        agent = CVAgent()

        # 6.4. ANALYSE DU CV

        profile = agent.analyze_file(
            filename=file.filename or "",
            content=content
        )

        # 6.5. TRANSMISSION DU PROFIL

        return {
            "success": True,
            "profile": profile
        }

    # 6.6. GESTION DES ERREURS HTTP

    except HTTPException:

        raise

    # 6.7. GESTION DES ERREURS GEMINI

    except errors.APIError as exc:

        raise HTTPException(
            status_code=503 if exc.code in (429, 503) else 502,
            detail=(
                "Le service Gemini est temporairement "
                "indisponible ou a rejeté la requête."
            )
        ) from exc

    # 6.8. GESTION DES ERREURS DE VALIDATION

    except ValueError as exc:

        raise HTTPException(
            status_code=422,
            detail=str(exc)
        ) from exc

    # 6.9. GESTION DES ERREURS DE L'AGENT

    except RuntimeError as exc:

        raise HTTPException(
            status_code=502,
            detail=(
                "L'agent n'a pas réussi "
                "à générer un profil valide."
            )
        ) from exc

    # 6.10. GESTION DES ERREURS INATTENDUES

    except Exception as exc:

        logger.error(
            "Erreur pendant l'analyse du CV : %s",
            type(exc).__name__
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "Une erreur interne est survenue "
                "pendant l'analyse du CV."
            )
        ) from exc

    # 6.11. FERMETURE DU FICHIER

    finally:

        file.file.close()
