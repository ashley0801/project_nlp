# Moteur NLP de recommandation de métiers

## Objectif

- Recommander des métiers informatiques à partir des expériences déclarées en français.
- Référentiel : compétences et métiers [ESCO](https://esco.ec.europa.eu/) (version française).
- Pour lancer l'application web (backend + frontend) : voir [README_app.md](README_app.md).

## Architecture

```mermaid
flowchart LR
    cv["CV PDF / DOCX"] --> parse["POST /api/parse-cv<br/>extraction du texte<br/>(src/cv_parser.py)"]
    parse --> agent["Agent LangChain + Gemini<br/>(src/cv_agent.py)"]
    agent -- "profil prérempli" --> form["Questionnaire<br/>(frontend React)"]
    form -- "profil validé par l'utilisateur" --> api["POST /api/recommend<br/>(backend/main.py)"]
    api --> engine["Moteur SBERT<br/>(src/recommender.py)"]
    data["data/processed/<br/>data/embeddings/"] --> engine
    engine -- "3 métiers + explications" --> form
```

- **Frontend** (`frontend/`, React) : questionnaire, import du CV, affichage des résultats.
- **Backend** (`backend/main.py`, FastAPI) : `POST /api/parse-cv`, `POST /api/recommend`, `GET /api/health`.
- **Agent CV** (`src/cv_*.py`) : texte du CV → profil au format du questionnaire, vérifié par le schéma `src/cv_schema.py`. Clés Gemini dans `.env` (`GEMINI_API_KEY`, `GEMINI_MODEL`, non versionné).
- **Moteur NLP** (`src/recommender.py`) : profil → phrases de preuve → similarité avec les compétences ESCO → scores des métiers (détails ci-dessous).

## Installation et exécution

- Python 3.12, depuis la racine du dépôt : `python -m pip install -r requirements.txt`
- Le premier chargement du modèle SBERT demande une connexion Internet (ensuite, cache local).
- Reconstruire les données : exécuter dans l'ordre, depuis `notebooks/` :
	1. `02_Sélection_des_métiers_et_compétences_v2.ipynb` : `data/raw/` → `data/selected/`
	2. `03_Nettoyage_Preparation_ESCO_v2.ipynb` : → `data/processed/`
	3. `04_NLP_pipeline_v2.ipynb` : embeddings et blocs → `data/processed/`, `data/embeddings/`, `data/review/`
- Exécution en local, sans Google Colab ni Google Drive.
- ⚠️ **Ne pas réexécuter les notebooks v1** (`notebooks/v1/`) : ils écraseraient les données v2. Les données v1 sont conservées dans `data/v1/`.

## Schéma des données

Les colonnes ajoutées en version 2 sont marquées `v2`. Seules les colonnes principales sont montrées.

```mermaid
erDiagram
    OCCUPATIONS_CLEAN ||--o{ RELATIONS_CLEAN : "demande"
    SKILLS_CLEAN ||--o{ RELATIONS_CLEAN : "est demandée par"
    SKILLS_ENRICHED ||--o{ SKILL_BLOCKS : "1 à 3 lignes (une par bloc)"
    SKILLS_ENRICHED ||--o{ REFERENCE_FINAL : "décrit"
    OCCUPATIONS_CLEAN ||--o{ REFERENCE_FINAL : "décrit"
    OCCUPATIONS_CLEAN {
        string occupation_id PK
        string occupation_code
        string occupation_name
        string occupation_description
        string display_name "v2"
    }
    RELATIONS_CLEAN {
        string occupation_id FK
        string skill_id FK
        string relation_type "essential / optional"
    }
    SKILLS_CLEAN {
        string skill_id PK
        string skill_name
        string skill_description
        string esco_parent_skill "v2"
        string esco_groups "v2"
        int n_occupations "v2"
        string occupations "v2"
    }
    SKILLS_ENRICHED {
        string skill_id PK
        string text
        string block "bloc principal"
        float block_margin
        string block_source "v2"
    }
    SKILL_BLOCKS {
        string skill_id FK
        string block
        string role "v2 : principal / supplémentaire"
        string reason "v2"
    }
    REFERENCE_FINAL {
        string occupation_id FK
        string skill_id FK
        string relation_type
        string block
        string display_name "v2"
    }
```

## Méthodologie

1. Sélection de 24 métiers (codes ESCO) et de toutes leurs compétences : 619 compétences, 1 718 relations.
2. Nettoyage : doublon, valeurs manquantes, espaces, renommage.
3. Colonnes ajoutées : compétence parente et groupes ESCO, intitulé court des métiers, métiers associés à chaque compétence.
4. Normalisation Unicode NFKC et des espaces (accents conservés). Texte de référence = intitulé + description.
5. Encodage SBERT de chaque compétence : 619 vecteurs de 384 dimensions, normalisés L2.
6. Attribution des blocs thématiques (voir [Blocs thématiques](#blocs-thématiques)).
7. Encodage des réponses de l'utilisateur et similarité cosinus avec chaque compétence.
8. Scores par compétence, bloc et métier, classement, explications générées par règles.

### Choix du modèle d'embeddings et de la similarité

**SBERT plutôt que des embeddings de mots (Word2Vec, GloVe, fastText)**
- Réponses et compétences sont des **phrases**, pas des mots isolés.
- SBERT : un vecteur par phrase, qui tient compte du contexte et de l'ordre des mots.
- Word2Vec, GloVe, fastText : un mot a toujours le même vecteur ; une phrase n'est qu'une moyenne de mots.
- Les utilisateurs n'emploient pas les mots d'ESCO. Le modèle *paraphrase-* est entraîné sur des paraphrases : même sens, vocabulaire différent → vecteurs proches.

**Modèle [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)**
- **Multilingue** : référentiel et réponses en français ; un modèle anglais seul (`all-MiniLM-L6-v2`) ne convient pas.
- **Léger** : 384 dimensions, tourne sur CPU. Vecteurs des compétences calculés une seule fois ; seules les réponses sont encodées à chaque requête.
- **Préentraîné, sans fine-tuning** : pas assez de paires réponse-compétence annotées.

**Similarité cosinus**
- Mesure pour laquelle le modèle est entraîné.
- Indépendante de la norme : une réponse longue n'est pas favorisée.
- Vecteurs normalisés L2 → cosinus = produit scalaire ; toutes les similarités en un seul produit matriciel.

**Résultats du moteur (notebook 09)** : réglages de `src/recommender.py`, nouveau questionnaire, données v2 (`data/evaluation_v4/production_final_metrics.csv`).

| Jeu de profils | Positifs / hors domaine | Top 1 | Top 3 | MRR | Rejet hors domaine | Faux rejets |
|---|---:|---:|---:|---:|---:|---:|
| Validation (réglage des seuils) | 26 / 6 | 0,62 | 0,88 | 0,72 | 1,00 | 0,00 |
| Test historique | 52 / 12 | 0,52 | 0,77 | 0,63 | 1,00 | 0,06 |
| Nouveaux profils natifs | 18 / 6 | 0,67 | 0,94 | 0,78 | 1,00 | 0,00 |

- Seuils choisis sur la validation seulement ; le test historique avait déjà été consulté lors d'expériences précédentes, les profils natifs n'ont pas servi au réglage.
- Profils synthétiques, conversion automatique vers le nouveau questionnaire : pas de validation humaine indépendante.

### Blocs thématiques

- 8 blocs, choisis par l'équipe (pas des catégories ESCO) : Data Analysis et statistiques ; IA et Machine Learning ; Data Engineering et bases de données ; Développement logiciel ; Cloud, systèmes et DevOps ; Cybersécurité et réseaux ; Gestion de projet et analyse métier ; Compétences transversales.
- Mêmes noms dans les données, `data/questionnaire.json` et `src/recommender.py`.
- **Bloc principal** (`block`) :
	- chaque bloc = une ligne de mots-clés + 6 à 8 phrases prototypes ;
	- score d'une compétence pour un bloc = moyenne de ses 3 meilleures similarités avec les prototypes ;
	- outils et langages : 70 % score de l'outil + 30 % score de sa compétence parente ESCO ;
	- bloc de plus haut score, sauf correction manuelle (`data/manual/block_overrides.csv`, 22 lignes).
- **Blocs supplémentaires** (`skill_blocks.csv`) : uniquement depuis la liste manuelle `block_extra.csv`. Les 36 compétences réseau et infrastructure sont dans « Cloud, systèmes et DevOps » **et** « Cybersécurité et réseaux ».
- **Relecture** : notebook 04 v2, section 3.6, et `data/review/block_review.csv`.

| Méthode d'attribution | Accord avec `block_gold.csv` (143 compétences) |
|---|---:|
| Version 1 : une ligne de mots-clés par bloc | 0,71 |
| Phrases prototypes | 0,87 |
| Prototypes + bonus selon le groupe ESCO | 0,83 à 0,85 |
| **Prototypes + compétence parente (retenue)** | **0,89** |

### Scoring

- **Couverture d'une compétence** : similarité cosinus $s$ de la meilleure réponse, ramenée entre 0 et 1, puis multipliée par le facteur de maîtrise.
	- $L$ = 0,50 (0,475 pour le profil du questionnaire actuel) : couverture nulle sous $L$, maximale à partir de 0,75 ;
	- facteur de maîtrise selon le niveau de 1 à 5 : 0 ; 0,25 ; 0,5 ; 0,75 ; 1 (1 si non renseigné).

```
c = clip((s - L) / (0.75 - L), 0, 1) × facteur
```

- **Poids** : compétence essentielle 3, optionnelle 1.
- **Score d'un bloc, puis du métier** : moyenne pondérée des couvertures, en pourcentage :

```
score = 100 × Σ wᵢ cᵢ / Σ wᵢ
```

- **Conditions pour recommander un métier** :
	- au moins une compétence prouvée (similarité ≥ 0,45) ;
	- au moins une preuve hors « Compétences transversales » (similarité > 0,50) : un profil non informatique n'obtient pas de métier informatique.
- **Classement** : par couverture, 3 métiers. Score d'affinité (intérêts, objectif professionnel) renvoyé à part ; classement par orientation (85 % couverture + 15 % affinité) en option.
- Seuils réglés empiriquement sur les jeux d'évaluation (notebooks 05 à 09), pas calibrés statistiquement.

## Intégration dans l'interface web

- API : `POST /api/recommend` avec `{"profile": {...}}` → 3 métiers. Chaque requête est sauvegardée en JSON dans `user_profiles/` (non versionné).
- Appel direct en Python :

```python
from src.recommender import recommend_jobs

results = recommend_jobs([
	'Je nettoie des données avec Python et SQL.',
	'Je réalise des analyses statistiques.'
], top_k=3)
```

| Clé | Signification |
|---|---|
| `occupation_id`, `job`, `rank` | Identifiant ESCO, intitulé, rang |
| `score` (= `coverage_score`) | Couverture pondérée, en % |
| `affinity_score`, `orientation_score` | Affinité avec les préférences ; score d'orientation |
| `block_scores` | Couverture par bloc du métier |
| `strengths` | Jusqu'à 3 compétences les mieux couvertes |
| `gaps` | Jusqu'à 3 compétences essentielles peu documentées (pas des lacunes certaines) |
| `evidence` | Compétence, similarité et réponse qui la justifie |
| `explanation` | Explication générée par règles |

- Réponses vides → `ValueError` ; aucune preuve suffisante → liste vide.

## Tests et résultats

- Notebook 04 v2 : mêmes recommandations et embeddings avec les données v1 et v2 ; assertions sur les blocs (*Puppet* en cloud, compétences réseau dans deux blocs, *Nessus* en cybersécurité…).
- Notebooks 05 à 07 et 09 : évaluation (Top 1, Top 3, MRR, rejet des profils hors domaine), résultats dans `data/evaluation*/`.
- `tests/` : tests du moteur, de l'API et de l'agent CV.
- Exemple ci-dessus, moteur actuel :

| Rang | Métier | Couverture |
|---|---|---:|
| 1 | Analyste de données | 9,77 % |
| 2 | Scientifique des données | 5,85 % |
| 3 | Ingénieur·e de données | 4,73 % |

## Limites

- La couverture reflète des indices textuels, pas une probabilité d'employabilité ni une certification.
- Réponses courtes → peu de compétences documentées → scores faibles.
- Négations : filtre par expressions régulières, incomplet.
- **Langages de programmation** : ESCO associe ~40 langages optionnels (ABAP, COBOL, Scratch…) à 8 métiers ou plus ; ne pas les connaître fait baisser le score.
- **Taille des métiers** : peu de compétences (*ingénieur·e de données*, 28) → plus facile à couvrir que beaucoup (*ingénieur·e IA*, 89).
- **Compétences hors informatique** rattachées par ESCO à certains métiers (surtout *data scientist*) : conservées.
- **Blocs multiples non utilisés** : `block_scores` est calculé avec le bloc principal ; le moteur ne lit pas `skill_blocks.csv`.
- Attribution des blocs approximative (accord 0,89) : relire en priorité les faibles marges (`block_review.csv`).
- **Intitulés alternatifs ESCO** non retenus : correspondances fausses sur des réponses courtes (*Git* → *logiciel d'édition graphique*).
- Jeux de test petits : les évaluations comparent des variantes, elles ne mesurent pas une précision statistique.

## Références

- [ESCO, Commission européenne](https://esco.ec.europa.eu/)
- [Sentence Transformers](https://www.sbert.net/)
- [Fiche du modèle multilingue](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)
