from typing import Literal
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, StrictInt
from src.recommender import recommend_jobs, BLOCKS

app=FastAPI(title='Career Match API')
class Block(BaseModel):
    id: str
    level: StrictInt | None = Field(default=None,ge=1,le=5)
    tools: list[str]=Field(default_factory=list,max_length=100)
    activities: list[str]=Field(default_factory=list,max_length=100)
    contexts: list[str]=Field(default_factory=list)
    guidedAnswer: str=''
    text: str=Field(default='',max_length=3000)
    tool_levels: dict[str,StrictInt]=Field(default_factory=dict)
    activity_levels: dict[str,StrictInt]=Field(default_factory=dict)
class Preferences(BaseModel):
    interests: list[str]=Field(default_factory=list)
    work_environment: str=''
    career_goals: str=Field(default='',max_length=3000)
    learning_goals: str=Field(default='',max_length=3000)
class Profile(BaseModel):
    general: dict[str,str]=Field(default_factory=dict)
    blocks: list[Block]=Field(default_factory=list,max_length=8)
    preferences: Preferences=Field(default_factory=Preferences)
class RecommendationRequest(BaseModel):
    responses: list[str]=Field(default_factory=list,max_length=200)
    profile: Profile | None=None
    method: Literal['sbert','hybrid']='sbert'
    ranking: Literal['coverage','orientation']='coverage'
@app.get('/api/health')
def health(): return {'status':'ok'}
@app.post('/api/recommend')
def recommend(request: RecommendationRequest):
    texts=list(dict.fromkeys(t.strip() for t in request.responses if t.strip()))
    if any(len(t)>3000 for t in texts): raise HTTPException(422,'Chaque réponse doit contenir au maximum 3000 caractères.')
    profile=request.profile.model_dump() if request.profile else None
    if profile is not None:
        for b in profile['blocks']:
            for field,items in [('tool_levels','tools'),('activity_levels','activities')]:
                if any(k not in b[items] or not 1<=v<=5 for k,v in b[field].items()):
                    raise HTTPException(422,'Niveau individuel invalide ou élément non sélectionné.')
            if any(len(t)>3000 for t in b['tools']+b['activities']): raise HTTPException(422,'Élément trop long.')
    try:
        return {'results':recommend_jobs(texts,top_k=3,profile=profile,method=request.method,ranking=request.ranking)}
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from exc
