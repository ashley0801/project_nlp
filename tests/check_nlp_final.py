"""Contrôle de production sans monkeypatch ni appel Gemini."""
import json
from pathlib import Path
import sys
import numpy as np
import pandas as pd
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from src import recommender as r
from src.cv_schema import validate_profile
OUT = ROOT/'data/evaluation_v4'
code_map = pd.read_csv(ROOT/'data/processed/occupations_clean.csv',dtype={'occupation_code':str}).set_index('occupation_id').occupation_code.to_dict()
paired = json.loads((OUT/'profils_apparies.json').read_text(encoding='utf-8'))
native = json.loads((OUT/'profils_natifs_v4.json').read_text(encoding='utf-8'))
rows=[]
for dataset,cases in [('validation',[c for c in paired if c['split']=='validation']),('historique',[c for c in paired if c['split']=='test']),('natif',native)]:
    for c in cases:
        p=validate_profile(c['new_profile'])
        jobs=r.recommend_jobs(profile=p,method='sbert',top_k=3)
        predicted=[code_map[j['occupation_id']] for j in jobs]
        expected=set(map(str,c['expected_codes']))
        ranks=[i+1 for i,code in enumerate(predicted) if code in expected]
        rows.append(dict(dataset=dataset,case=c['case'],kind=c['kind'],positive=bool(expected),top1=bool(ranks and ranks[0]==1),top3=bool(ranks),rr=1/min(ranks) if ranks else 0.,rejected=not jobs,predicted_codes=predicted,score=jobs[0]['score'] if jobs else 0.))
frame=pd.DataFrame(rows)
metrics=[]
for dataset,group in frame.groupby('dataset',sort=False):
    core=group[~group.kind.isin(['mastery_pair','mixed'])]; pos=core[core.positive]; neg=core[~core.positive]
    metrics.append(dict(dataset=dataset,n_positive=len(pos),n_negative=len(neg),top1=pos.top1.mean(),top3=pos.top3.mean(),mrr=pos.rr.mean(),rejection=neg.rejected.mean(),false_rejection=pos.rejected.mean()))
summary=pd.DataFrame(metrics).set_index('dataset')
print(summary.to_string())
summary.to_csv(OUT/'production_final_metrics.csv')
frame.to_json(OUT/'production_final_predictions.json',orient='records',force_ascii=False,indent=2)
art=validate_profile({'projects':'Je peins des paysages à l’aquarelle et je fabrique des poteries.'})
assert r.recommend_jobs(profile=art)==[], 'Profil artistique non rejeté'
print('Profil artistique : OK')
# Comparaison avec les résultats de la dernière cellule du notebook 09.
ref=pd.read_csv(OUT/'correction_rejet_metrics.csv').set_index('dataset').loc[summary.index,summary.columns]
assert np.allclose(summary.to_numpy(float),ref.to_numpy(float),atol=1e-10,rtol=0), 'Écart avec le notebook 09 : comparer les CSV avant de valider.'
print('Parité des métriques notebook / production : OK')
from fastapi.testclient import TestClient
from backend.main import app
client=TestClient(app)
assert client.get('/api/health').status_code==200
p=validate_profile(native[0]['new_profile'])
expected=r.recommend_jobs(profile=p)
resp=client.post('/api/recommend',json={'profile':p})
assert resp.status_code==200, resp.text
assert resp.json()['results']==expected, 'Écart moteur / API'
resp=client.post('/api/recommend',json={'profile':art})
assert resp.status_code==200 and resp.json()['results']==[], resp.text
print('API recommandation : OK (profil natif et artistique ; aucun appel Gemini)')
