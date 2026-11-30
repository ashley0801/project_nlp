# Intégration du moteur NLP
Copier src/recommender.py, backend/main.py, tests/test_nlp.py et tests/check_benchmark.py dans les dossiers correspondants du dépôt. Ne pas écraser le frontend. Vérifier git diff avant tout commit.

## API
POST /api/recommend accepte encore {"responses":["Je programme en Python"]}. Pour le profil structuré, chaque bloc doit porter son id (ex. data_analysis); le frontend peut envoyer `profile: {...profile, blocks: profile.blocks.map((b,i)=>({...b,id:blocks[i].id}))}` en plus de responses. Le profil structuré est alors la source des preuves, les textes aplatis ne sont pas ajoutés une seconde fois. Niveaux 1–5 ou null, tool_levels/activity_levels optionnels. method=sbert par défaut, hybrid en option. ranking=coverage par défaut, orientation en option. score reste la couverture pour compatibilité UI; orientation_score et affinity_score sont ajoutés. Les intérêts et career_goals alimentent l’affinité, learning_goals et autres métadonnées restent déclaratifs. L'orientation ne crée pas de recommandation en l’absence de preuves.

## Contrôles
`python -m unittest discover -s tests -v` (six tests avec embeddings simulés, dépend de httpx). Si httpx manque: `python -m pip install httpx`.
`python tests/check_benchmark.py` (vrai modèle, benchmark 07, export production_check.csv). Examiner le profil artistique avant déploiement. Ce contrôle n'a pas été exécuté ici faute des artefacts complets du modèle. La version intégrée peut différer des résultats notebook du fait des contrôles de cohérence et de l'explicabilité des preuves.
