"""Tests déterministes sans téléchargement; exécuter depuis la racine du dépôt."""
import unittest
from unittest.mock import patch
import numpy as np
import pandas as pd
from src import recommender as r
from fastapi.testclient import TestClient
from backend.main import app

class TestEngine(unittest.TestCase):
    def setUp(self):
        block=r.BLOCKS['data_analysis']
        skills=pd.DataFrame({'skill_id':['p','s'],'skill_name':['Python','SQL'],'skill_description':['Python','SQL'],'block':[block,block]})
        ref=pd.DataFrame({'occupation_id':['a','b'],'occupation_name':['Analyste Python','Analyste SQL'],'skill_id':['p','s'],'skill_name':['Python','SQL'],'block':[block,block],'relation_type':['essential','essential']})
        def enc(texts):
            return np.array([[1.,0.] if 'python' in t.lower() else [0.,1.] if 'sql' in t.lower() else [0.,0.] for t in texts])
        self.patches=[patch.object(r,'_load',return_value=(skills,ref,np.eye(2),None)),patch.object(r,'encode',side_effect=enc)]
        for p in self.patches:p.start();self.addCleanup(p.stop)
        r._lexical.cache_clear(); self.addCleanup(r._lexical.cache_clear)
        self.profile={'blocks':[{'id':'data_analysis','level':4,'tools':['Python','SQL'],'tool_levels':{'Python':5,'SQL':2}}], 'preferences':{}}
    def test_old_call(self):
        self.assertEqual(r.recommend_jobs(['Python'])[0]['job'],'Analyste Python')
    def test_individual(self):
        s=r.semantic_scores(profile=self.profile).set_index('skill_id')
        self.assertAlmostEqual(s.loc['p','coverage'],1);self.assertAlmostEqual(s.loc['s','coverage'],.25)
        self.profile['blocks'][0]['tool_levels']['Python']=2
        t=r.semantic_scores(profile=self.profile).set_index('skill_id')
        self.assertAlmostEqual(t.loc['p','coverage'],.25);self.assertEqual(t.loc['s','coverage'],s.loc['s','coverage'])
    def test_aspiration(self):
        self.profile['preferences']['career_goals']='SQL'
        self.assertEqual(r.recommend_jobs(profile=self.profile)[0]['score'],100.)
        self.assertEqual(r.recommend_jobs(profile={'blocks':[],'preferences':{'career_goals':'SQL'}}),[])
    def test_reject(self):
        for t in ['', 'Je peins des paysages à l’aquarelle et je fabrique des poteries.', 'Je ne maîtrise pas Python.']:
            self.assertEqual(r.recommend_jobs([t]),[])
    def test_hybrid(self):
        self.assertEqual(r.recommend_jobs(profile=self.profile,method='hybrid')[0]['method'],'hybrid')
    def test_transversal_only_rejection(self):
        block=r.BLOCKS['data_analysis']
        soft=r.BLOCKS['soft_skills']
        skills=pd.DataFrame({'skill_id':['p','c'],'skill_name':['Python','développer des idées créatives'],'skill_description':['Python','peinture et poterie'],'block':[block,soft]})
        ref=pd.DataFrame({'occupation_id':['a','a'],'occupation_name':['Analyste','Analyste'],'skill_id':['p','c'],'skill_name':skills.skill_name,'block':[block,soft],'relation_type':['essential','optional']})
        def enc(texts):
            return np.array([[.765,.1] if 'python' in t.lower() else [.2,.555] for t in texts])
        with patch.object(r,'_load',return_value=(skills,ref,np.eye(2),None)), patch.object(r,'encode',side_effect=enc):
            r._lexical.cache_clear()
            try:
                for method in ('sbert','hybrid'):
                    with self.subTest(method=method):
                        self.assertEqual(r.recommend_jobs(['peinture et poterie'],method=method),[])
                        self.assertTrue(r.recommend_jobs(['Python'],method=method))
                        self.assertTrue(r.recommend_jobs(['peinture et poterie','Python'],method=method))
            finally:
                r._lexical.cache_clear()
    def test_api(self):
        c=TestClient(app)
        self.assertEqual(c.post('/api/recommend',json={'responses':['Python']}).status_code,200)
        out=c.post('/api/recommend',json={'responses':['SQL'],'profile':self.profile})
        self.assertEqual(out.status_code,200);self.assertEqual(out.json()['results'][0]['job'],'Analyste Python')
        self.assertEqual(c.post('/api/recommend',json={'profile':{'blocks':[{'id':'wrong'}]}}).status_code,422)
        self.assertEqual(c.post('/api/recommend',json={'profile':{'blocks':[{'id':'data_analysis','level':9}]}}).status_code,422)
if __name__=='__main__':unittest.main()
