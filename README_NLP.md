# Moteur NLP de recommandation de métiers

## Objectif

Recommander des métiers informatiques en comparant les expériences déclarées en français aux compétences du référentiel [ESCO](https://esco.ec.europa.eu/). Le moteur couvre les étapes 4, 6, 7, 8 et 9 du projet. Les tests exploratoires sont intégrés au notebook.

## Installation et exécution

Depuis la racine du dépôt, avec Python 3.12 (version utilisée lors du développement) :

```bash
python -m pip install -r requirements.txt
```

Le premier chargement du modèle nécessite une connexion Internet. Les exécutions suivantes peuvent réutiliser le modèle en cache.

Pour reconstruire les artefacts, exécuter toutes les cellules de `notebooks/04_NLP_pipeline.ipynb` dans l'ordre. Les trois CSV nettoyés produits par les notebooks 01 à 03 doivent être présents dans `data/processed/`. Si les artefacts sont déjà présents, il n'est pas nécessaire de réexécuter le notebook pour utiliser le moteur.

```bash
python -c "from src.recommender import recommend_jobs; print(recommend_jobs(['Je nettoie des données avec Python et SQL. Je réalise des analyses statistiques.']))"
```

## Données et artefacts

Le sous-ensemble ESCO préparé par l'équipe comprend 24 métiers, 619 compétences et 1 718 relations (603 essentielles, 1 115 optionnelles).

| Fichier | Rôle |
|---|---|
| `data/processed/occupations_clean.csv` | Métiers nettoyés |
| `data/processed/skills_clean.csv` | Compétences nettoyées |
| `data/processed/relations_clean.csv` | Relations métiers-compétences |
| `data/processed/reference_final.csv` | Référentiel enrichi par bloc |
| `data/processed/skills_enriched.csv` | Textes et blocs des compétences |
| `data/embeddings/skills_embeddings.npz` | Vecteurs, identifiants et nom du modèle |
| `src/recommender.py` | Moteur importable par l'interface |

Le notebook vérifie l'unicité des identifiants, les relations et les dimensions des vecteurs. Le module vérifie notamment l'alignement des identifiants et embeddings au chargement.

## Méthodologie

1. Fusion des tables ESCO en conservant les relations essentielles et optionnelles.
2. Normalisation Unicode NFKC et des espaces, sans suppression des accents. Le texte de référence associe le nom et la description de la compétence.
3. Encodage avec le modèle SBERT multilingue [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2), préentraîné, sans entraînement supplémentaire. Les 619 vecteurs de 384 dimensions sont normalisés L2 et sauvegardés.
4. Attribution de chaque compétence au bloc dont la description présente la plus forte similarité cosinus. Trois corrections manuelles sont conservées par identifiant ESCO (IBM Informix, surveillance du nuage et gestion de la documentation).
5. Encodage des réponses positives de l'utilisateur et comparaison à chaque compétence. Pour chaque compétence, on retient la similarité maximale parmi les réponses et le texte correspondant.
6. Calcul des scores par compétence, bloc et métier, puis classement et génération d'explications déterministes.

### Blocs thématiques

Data Analysis et statistiques ; IA et Machine Learning ; Data Engineering et bases de données ; Développement logiciel ; Cloud, systèmes et DevOps ; Cybersécurité et réseaux ; Gestion de projet et analyse métier ; Compétences transversales.

Ces huit blocs sont des choix de conception de l'équipe, pas des catégories officielles ESCO.

### Scoring

Pour une compétence i, soit s_i la similarité cosinus maximale avec les réponses. Sa couverture est :

```
c_i = clip((s_i - 0.30) / (0.75 - 0.30), 0, 1)
```

La couverture est nulle à 0,30 ou moins et maximale à 0,75 ou plus. Une compétence essentielle reçoit un poids de 2 et une compétence optionnelle un poids de 1. Pour un bloc d'un métier, puis pour le métier entier, la couverture est la moyenne pondérée des compétences concernées :

```
score = 100 * sum(w_i * c_i) / sum(w_i)
```

L'agrégation des blocs utilise leur poids total, ce qui équivaut à la moyenne pondérée de toutes les compétences requises. Le poids plus élevé des compétences essentielles reflète leur importance dans ESCO. Les seuils 0,30 et 0,75 sont des réglages empiriques, non calibrés statistiquement.

Pour être recommandé, un métier doit atteindre au moins 5 % de couverture et contenir au moins une compétence de similarité supérieure ou égale à 0,45. Le classement est décroissant, sans renormalisation par le meilleur métier.

## Intégration dans l'interface web

```python
from src.recommender import recommend_jobs

responses = [
    'Je nettoie des données avec Python et SQL.',
    'Je réalise des analyses statistiques.'
]
results = recommend_jobs(responses, top_k=3)
```

Le paramètre `responses` accepte une chaîne ou une liste de chaînes. Le résultat est une liste de dictionnaires, limitée à trois métiers par défaut.

| Clé | Signification |
|---|---|
| `occupation_id` | Identifiant ESCO |
| `job` | Intitulé du métier |
| `rank` | Rang |
| `score` | Couverture pondérée en pourcentage |
| `block_scores` | Couverture par bloc pertinent pour le métier |
| `strengths` | Jusqu'à trois correspondances fortes |
| `gaps` | Jusqu'à trois compétences essentielles peu documentées |
| `evidence` | Compétence, similarité brute et réponse correspondante |
| `explanation` | Explication textuelle fondée sur les scores |

L'interface doit contrôler les réponses vides avant l'appel (le moteur lève `ValueError`), et afficher un message adapté si la liste de recommandations est vide. Recueillir séparément les expériences positives, les aspirations et les compétences non maîtrisées. Ne pas présenter `gaps` comme des lacunes certaines. Les préférences numériques du questionnaire ne sont pas directement exploitées par ce module.

## Tests et résultats

Le notebook contient des profils illustratifs en analyse de données, cybersécurité, développement web, paraphrase, hors domaine, négation et profil mixte. Il vérifie les bornes, le classement, la taille de la liste, l'abstention et certains premiers métiers attendus. Une entrée vide doit déclencher une exception.

Le test indépendant réalisé sur le Mac avec le module Python et la phrase d'exemple ci-dessus a retourné :

| Rang | Métier | Couverture |
|---|---|---:|
| 1 | Analyste de données | 30,76 % |
| 2 | Ingénieur/ingénieure de données | 30,34 % |
| 3 | Scientifique des données | 23,40 % |

## Limites et validation restante

- La couverture reflète des indices textuels, pas une probabilité d'employabilité ni une certification de compétence.
- Une réponse courte ne documente qu'une partie des compétences requises ; les scores peuvent donc rester faibles.
- Le filtre par expressions régulières ne traite pas toutes les négations et peut exclure des phrases mixtes. Le questionnaire doit privilégier des descriptions d'expériences distinctes.
- L'attribution automatique des blocs reste approximative. Les seuils et poids sont des hypothèses à valider sur de nouveaux profils annotés.
- Les tests actuels sont exploratoires et ne mesurent pas la précision statistique du système.
- L'intégration avec le questionnaire, l'affichage des résultats et les tests de bout en bout restent à réaliser collectivement.

## Références

- [ESCO, Commission européenne](https://esco.ec.europa.eu/)
- [Sentence Transformers](https://www.sbert.net/)
- [Fiche du modèle multilingue](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)
