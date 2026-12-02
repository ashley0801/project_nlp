"""Moteur ESCO issu du notebook 04_NLP_pipeline.
Le score est une couverture sémantique heuristique, pas une probabilité.
Adaptation au questionnaire new_questionnaire (410f07d), en conservant
les paramètres SBERT validés sur feature/nlp-evaluation.
"""
import json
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

# Configuration du notebook 07, et H3 du notebook 09 pour le nouveau profil SBERT.
# LOW reste le seuil historique et le seuil de preuve technique.
LOW, HIGH = .50, .75
NEW_PROFILE_LOW = .475
DESCRIPTION_WEIGHT = .50
NON_TECHNICAL_PROOF_NAMES = {"développer des idées créatives"}

@lru_cache(maxsize=1)
def _tool_descriptions():
    questionnaire = DATA.parent / "questionnaire.json"
    return json.loads(questionnaire.read_text(encoding="utf-8"))["toolDescriptions"]
WEIGHTS = {'essential': 3., 'optional': 1.}
MIN_JOB_SCORE, MIN_EVIDENCE = 0., .45
BLOCKS = dict(zip(['data_analysis','machine_learning','data_engineering','software_development','cloud_devops','cybersecurity','project_management','soft_skills'], ['Data Analysis et statistiques','IA et Machine Learning','Data Engineering et bases de données','Développement logiciel','Cloud, systèmes et DevOps','Cybersécurité et réseaux','Gestion de projet et analyse métier','Compétences transversales']))
FACTORS = [0., .25, .50, .75, 1.]

def _factor(level):
    if level is None: return 1.
    if type(level) is not int or not 1 <= level <= 5:
        raise ValueError('Niveau attendu : entier de 1 à 5 ou null.')
    return FACTORS[level-1]

def evidence_rows(responses=None, profile=None):
    """Profil structuré prioritaire : évite le double comptage des textes aplatis."""
    rows = []
    def add(text, level=None, block=None, label='text', weight=1.):
        factor = _factor(level) * weight
        if text and text.strip():
            rows.extend((t,factor,block,label,level) for t in positive_texts([text]))
    if profile is None:
        if isinstance(responses,str): responses=[responses]
        for text in responses or []: add(text)
    elif 'selectedToolIds' in profile:
        # Le schéma commun au frontend et à l'agent CV valide le profil.
        # Aucun plafond de six outils dans la version actuelle du schéma.
        from src.cv_schema import TOOL_CATALOG, validate_profile, DOMAIN_NAMES
        profile = validate_profile(profile)
        descriptions = _tool_descriptions()
        for tool_id in profile['selectedToolIds']:
            tool = TOOL_CATALOG[tool_id]
            name = tool['name']
            domains = tool['domains']
            details = profile['toolDetails'].get(tool_id, {})
            level = details.get('level')
            if _factor(level) == 0:
                continue
            source = domains[0] if len(domains) == 1 else None
            context = f' dans le domaine {DOMAIN_NAMES[source]}' if source else ''
            uses = details.get('uses', [])
            example = details.get('example', '').strip()
            add(f'J’ai utilisé {name}{context}.', level, source, name)
            for usage in uses:
                add(f'J’ai utilisé {name} pour : {usage}.', level, source, name)
            add(example, level, source, name)
            # Variante C validée : description seulement en absence d'usage et d'exemple.
            if not uses and not example and tool_id in descriptions:
                add(f'J’ai utilisé {name} ({descriptions[tool_id]}).', level, source, name, DESCRIPTION_WEIGHT)
        add(profile['projects'], None, None, 'projects')
    else:
        blocks=profile.get('blocks',[])
        seen=set()
        for i,b in enumerate(blocks):
            bid=b.get('id')
            if not bid or bid not in BLOCKS or bid in seen:
                raise ValueError('Chaque bloc doit avoir un id connu et unique.')
            seen.add(bid)
            level=b.get('level'); _factor(level)
            tools=b.get('tools',[]); activities=b.get('activities',[])
            if level==1 and (tools or activities or b.get('guidedAnswer')=='Oui' or b.get('text','').strip()):
                raise ValueError('Bloc sans connaissance mais avec preuves : '+bid)
            add(b.get('text',''),level,bid)
            for a in activities:
                add(f"J'ai déjà réalisé cette activité : {a}.",b.get('activity_levels',{}).get(a,level),bid,a)
            for t in tools:
                add(f"J'ai déjà utilisé {t} dans le domaine suivant : {BLOCKS[bid]}.",b.get('tool_levels',{}).get(t,level),bid,t)
    return list(dict.fromkeys(rows))

@lru_cache(maxsize=1)
def _lexical():
    from sklearn.feature_extraction.text import TfidfVectorizer
    skills=_load()[0]
    corpus=(skills.skill_name.fillna('')+'. '+skills.skill_description.fillna('')).map(normalize).tolist()
    tf=TfidfVectorizer(ngram_range=(1,2),token_pattern=r'(?u)\b\w+\b')
    return tf,tf.fit_transform(corpus)

def semantic_scores(responses=None, *, profile=None, method='sbert', low=LOW):
    if method not in ('sbert','hybrid'): raise ValueError('Méthode inconnue.')
    rows=evidence_rows(responses,profile)
    skills,_,vectors,_=_load()
    result=skills[['skill_id','skill_name','block']].copy()
    if not rows:
        for k,v in dict(similarity=-1.,coverage=0.,matched_response='',proof=False,mastery_level=None,source_block=None).items(): result[k]=v
        return result
    texts=[r[0] for r in rows]; f=np.array([r[1] for r in rows])
    sim=(encode(texts)@vectors.T).clip(-1,1)
    optimized = method == "sbert" and profile is not None and "selectedToolIds" in profile
    coverage_low = NEW_PROFILE_LOW if optimized else low
    per=np.clip((sim-coverage_low)/(HIGH-coverage_low),0,1)
    if method=='hybrid':
        tf,T=_lexical(); lex=(tf.transform(texts)@T.T).toarray()
        per=.75*per+.25*np.clip(lex/.20,0,1)
    per*=f[:,None]
    idx=per.argmax(axis=0); col=np.arange(len(skills))
    result['coverage']=per[idx,col]
    result['similarity']=sim[idx,col]
    result['matched_response']=[rows[i][0] for i in idx]
    result['mastery_level']=[rows[i][4] for i in idx]
    result['source_block']=[rows[i][2] for i in idx]
    result['proof']=((sim>=MIN_EVIDENCE)&(f[:,None]>0)).any(axis=0)
    # Correction ciblée du notebook 09 : conserve la couverture, pas la preuve.
    if optimized:
        result.loc[result.skill_name.str.lower().isin(NON_TECHNICAL_PROOF_NAMES), 'proof'] = False
    return result

def compute_scores(responses=None, *, profile=None, method='sbert', legacy=False):
    scores=semantic_scores(responses,profile=profile,method=method,low=.30 if legacy else LOW)
    reference=_load()[1]
    detail=reference.merge(scores.drop(columns=['skill_name','block']),on='skill_id',validate='many_to_one')
    detail['weight']=detail.relation_type.map({'essential':2.,'optional':1.} if legacy else WEIGHTS)
    detail['weighted']=detail.coverage*detail.weight
    keys=['occupation_id','occupation_name']
    by_block=detail.groupby(keys+['block'],as_index=False).agg(weighted=('weighted','sum'),weight=('weight','sum'))
    by_block['score']=by_block.weighted/by_block.weight
    jobs=by_block.groupby(keys,as_index=False).agg(weighted=('weighted','sum'),weight=('weight','sum'))
    jobs['score']=jobs.weighted/jobs.weight
    jobs=jobs.sort_values(['score','occupation_name','occupation_id'],ascending=[False,True,True]).reset_index(drop=True)
    return scores,detail,by_block,jobs

def affinity_scores(profile,detail):
    if profile is None: return {}
    p=profile.get('preferences',{}); interests=set(p.get('interests',[]))
    if 'selectedToolIds' in profile: interests.update(profile.get('interests',[]))
    interests={BLOCKS.get(x,x) for x in interests}
    goal=p.get('career_goals','').strip(); d=detail.copy(); parts=[]
    denom=d.groupby('occupation_id').weight.sum()
    if interests.intersection(BLOCKS.values()):
        parts.append((d.weight*d.block.isin(interests)).groupby(d.occupation_id).sum()/denom)
    if goal:
        skills,_,vectors,_=_load(); sim=(encode([goal])@vectors.T)[0]
        cov=dict(zip(skills.skill_id,np.clip((sim-.30)/.45,0,1)))
        parts.append((d.weight*d.skill_id.map(cov)).groupby(d.occupation_id).sum()/denom)
    return pd.concat(parts,axis=1).mean(axis=1).to_dict() if parts else {}

def recommend_jobs(responses=None, top_k=3, *, profile=None, method='sbert', ranking='coverage', legacy=False):
    """Compatible recommend_jobs(list[str]); profil facultatif, hybride explicite."""
    if ranking not in ('coverage','orientation'): raise ValueError('Classement inconnu.')
    if legacy and (profile is not None or method!='sbert'): raise ValueError('Mode historique réservé aux textes SBERT.')
    if not evidence_rows(responses,profile): return []
    scores,detail,by_block,jobs=compute_scores(responses,profile=profile,method=method,legacy=legacy)
    affinity=affinity_scores(profile,detail)
    jobs['affinity']=jobs.occupation_id.map(affinity)
    jobs['orientation']=np.where(jobs.affinity.notna(),.85*jobs.score+.15*jobs.affinity,jobs.score)
    if ranking=='orientation': jobs=jobs.sort_values(['orientation','occupation_name'],ascending=[False,True])
    results=[]
    for job in jobs.itertuples(index=False):
        if len(results)>=top_k: break
        min_score = .05 if legacy else .005 if method == "sbert" else MIN_JOB_SCORE
        if job.score <= 0 or job.score < min_score: continue
        d=detail[detail.occupation_id==job.occupation_id]
        if not d.proof.any(): continue
        # Une compétence transversale seule ne justifie pas un métier informatique.
        # Le mode hybride doit aussi disposer d'une preuve sémantique du domaine.
        if not legacy:
            domain_proof = (
                d.block.isin([name for key, name in BLOCKS.items() if key != 'soft_skills'])
                & (d.coverage > 0)
                & (d.similarity > LOW)
                & d.proof
            )
            if not domain_proof.any():
                continue
        strongest=d[(d.coverage>0)&(d.similarity>=MIN_EVIDENCE)].nlargest(3,'coverage')
        if strongest.empty: continue
        gaps=d[(d.relation_type=='essential')&(d.coverage<.5)].nsmallest(3,'coverage')
        strengths=strongest.skill_name.tolist(); missing=gaps.skill_name.tolist()
        bs=by_block[by_block.occupation_id==job.occupation_id]
        ev=[]
        for r in strongest.itertuples():
            ev.append(dict(skill_name=r.skill_name,similarity=float(r.similarity),matched_response=r.matched_response,coverage=float(r.coverage),mastery_level=None if pd.isna(r.mastery_level) else int(r.mastery_level),source_block=r.source_block))
        explanation='Correspondances principales : '+', '.join(strengths)
        if missing: explanation+='. Compétences essentielles à documenter : '+', '.join(missing)
        results.append(dict(occupation_id=job.occupation_id,job=job.occupation_name,rank=len(results)+1,score=round(float(job.score)*100,2),coverage_score=round(float(job.score)*100,2),affinity_score=None if pd.isna(job.affinity) else round(float(job.affinity)*100,2),orientation_score=round(float(job.orientation)*100,2),method=method,ranking=ranking,block_scores={r.block:round(float(r.score)*100,2) for r in bs.itertuples()},strengths=strengths,gaps=missing,evidence=ev,explanation=explanation))
    return results
