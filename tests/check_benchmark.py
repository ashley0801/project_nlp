"""Exécution réelle avec les embeddings ESCO et le modèle SBERT du dépôt."""
import json,sys
from pathlib import Path
import pandas as pd
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
from src.recommender import recommend_jobs
p=ROOT/'data/evaluation_v3/profils_test_nlp.json'
profiles=json.loads(p.read_text(encoding='utf-8'))['profiles']
occ=pd.read_csv(ROOT/'data/processed/occupations_clean.csv',dtype={'occupation_code':str})
names=dict(zip(occ.occupation_code,occ.occupation_name))
rows=[]
for method in ['sbert','hybrid']:
    for s in profiles:
        if s['split']!='test':continue
        res=recommend_jobs(profile=s['profile'],method=method)
        top=[x['job'] for x in res]; target={names[c] for c in s['expected_codes']}
        rows.append(dict(method=method,case=s['case'],kind=s['kind'],positive=bool(target),top1=bool(top and top[0] in target),top3=bool(set(top)&target),rejected=not top,results=' | '.join(top)))
    art=recommend_jobs(['Je peins des paysages à l’aquarelle et je fabrique des poteries.'],method=method)
    print('Non-régression artistique',method, 'OK' if not art else 'ECHEC', [(x['job'],x['score']) for x in art])
d=pd.DataFrame(rows);d.to_csv(p.parent/'production_check.csv',index=False)
for m,g in d.groupby('method'):
    g=g[~g.kind.isin(['mastery_pair','mixed'])];a=g[g.positive];b=g[~g.positive]
    print(m,dict(n_positive=len(a),n_negative=len(b),top1=a.top1.mean(),top3=a.top3.mean(),rejection=b.rejected.mean(),false_rejection=a.rejected.mean()))
