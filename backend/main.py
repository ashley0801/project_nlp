# 1. IMPORTATIONS

from fastapi import FastAPI, HTTPException, UploadFile, File
from pydantic import BaseModel, Field
from google.genai import errors

from src.recommender import recommend_jobs
from src.cv_agent import CVAgent
from src.cv_parser import MAX_FILE_SIZE


# 2. INITIALISATION DE L'API

app = FastAPI(title="Career Match API")


# 3. STRUCTURE DES REQUETES

class RecommendationRequest(BaseModel):
    responses: list[str] = Field(
        default_factory=list,
        max_length=200
    )


# 4. VERIFICATION DE L'ETAT DE L'API

@app.get("/api/health")
def health():
    return {"status": "ok"}


# 5. RECOMMANDATION DES METIERS

@app.post("/api/recommend")
def recommend(request: RecommendationRequest):

    # 5.1. NETTOYAGE DES REPONSES

    texts = [
        text.strip()
        for text in request.responses
        if text.strip()
    ]

    # 5.2. SUPPRESSION DES DOUBLONS

    texts = list(dict.fromkeys(texts))

    # 5.3. GESTION DES REPONSES VIDES

    if not texts:
        return {"results": []}

    # 5.4. VALIDATION DE LA LONGUEUR DES REPONSES

    if any(len(text) > 3000 for text in texts):
        raise HTTPException(
            status_code=422,
            detail="Chaque réponse doit contenir au maximum 3000 caractères."
        )

    # 5.5. EXECUTION DU MOTEUR NLP

    try:
        results = recommend_jobs(
            texts,
            top_k=3
        )

        return {"results": results}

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

        # 6.2. VALIDATION DE LA TAILLE DU FICHIER

        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Le CV ne doit pas dépasser 10 Mo."
            )

        # 6.3. INITIALISATION DE L'AGENT GEMINI

        agent = CVAgent()

        # 6.4. ANALYSE DU CV ET GENERATION DU PROFIL

        profile = agent.analyze_file(
            filename=file.filename or "",
            content=content
        )

        # 6.5. TRANSMISSION DU PROFIL AU FRONTEND

        return {
            "success": True,
            "profile": profile
        }

    # 6.6. GESTION DES ERREURS DE VALIDATION

    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc)
        ) from exc

    # 6.7. GESTION DES ERREURS DE GEMINI

    except errors.APIError as exc:
        raise HTTPException(
            status_code=503 if exc.code in (429, 503) else 502,
            detail=(
                "Le service Gemini est temporairement "
                "indisponible ou a rejeté la requête."
            )
        ) from exc

    # 6.8. GESTION DES ERREURS DE L'AGENT

    except RuntimeError as exc:
        raise HTTPException(
            status_code=502,
            detail="L'agent n'a pas réussi à générer un profil valide."
        ) from exc

    # 6.9. FERMETURE DU FICHIER

    finally:
        file.file.close()