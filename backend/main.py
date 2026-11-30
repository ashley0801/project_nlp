# 1. IMPORTATIONS

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from src.recommender import recommend_jobs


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

    # Nettoyage des réponses

    texts = [
        text.strip()
        for text in request.responses
        if text.strip()
    ]

    # Suppression des doublons

    texts = list(dict.fromkeys(texts))

    # Gestion des réponses vides

    if not texts:
        return {"results": []}

    # Validation de la longueur des réponses

    if any(len(text) > 3000 for text in texts):
        raise HTTPException(
            status_code=422,
            detail="Chaque réponse doit contenir au maximum 3000 caractères."
        )

    # Exécution du moteur NLP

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