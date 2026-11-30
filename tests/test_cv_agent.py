# 1. IMPORTATIONS

import json

from src.cv_agent import CVAgent


# 2. SIMULATION D'UN CV

cv_text = """
Formation :
Master Data Science et Intelligence Artificielle.

Situation actuelle :
Alternant Data Analyst.

Compétences :
Python, SQL, Pandas, Power BI, Apache Spark,
Docker, Kubernetes et Git.

Expériences :
Création de tableaux de bord avec Power BI.
Nettoyage et analyse de données avec Pandas.
Développement de pipelines ETL avec Apache Spark.
Déploiement d'applications avec Docker et Kubernetes.

Projets académiques :
Classification de données avec Scikit-learn.
Évaluation de modèles de Machine Learning.

Objectif professionnel :
Devenir Data Engineer.
"""


# 3. INITIALISATION DE L'AGENT

agent = CVAgent()


# 4. ANALYSE DU CV

profile = agent.analyze_text(cv_text)


# 5. AFFICHAGE DU PROFIL FINAL

print("\nPROFIL FINAL :\n")

print(
    json.dumps(
        profile,
        indent=4,
        ensure_ascii=False
    )
)