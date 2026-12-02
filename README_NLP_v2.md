# Moteur NLP de recommandation de métiers (version 2)

> Copie de [README_NLP.md](README_NLP.md) mise à jour pour la version 2 du référentiel. Les données v2 sont dans les dossiers par défaut (`data/processed/`, `data/embeddings/`) : `src/recommender.py` les lit **sans modification**. Les données de la version 1 sont conservées dans `data/v1/processed/` et `data/v1/embeddings/`, pour comparaison. Les notebooks v1 ne sont pas modifiés.
>
> **En bref** : la version 2 ne supprime aucune donnée. Elle garde les 24 métiers, les 619 compétences et les 1 718 relations de la version 1. Les compétences reçoivent de **meilleurs blocs** et peuvent en avoir **plusieurs**. Des **colonnes sont ajoutées** à la fin des fichiers, et toutes les colonnes de la version 1 restent en place. Le moteur `src/recommender.py` fonctionne tel quel sur ces fichiers. Ce que l'équipe doit adapter est listé dans [Ce que l'équipe doit adapter](#ce-que-léquipe-doit-adapter).

## Objectif

Recommander des métiers informatiques en comparant les expériences déclarées en français aux compétences du référentiel [ESCO](https://esco.ec.europa.eu/). Le moteur couvre les étapes 4, 6, 7, 8 et 9 du projet. Les tests exploratoires sont intégrés au notebook.

## Installation et exécution

Depuis la racine du dépôt, avec Python 3.12 (version utilisée lors du développement) :

```bash
python -m pip install -r requirements.txt
```

Le premier chargement du modèle nécessite une connexion Internet. Les exécutions suivantes peuvent réutiliser le modèle en cache.

Pour reconstruire les artefacts, exécuter dans l'ordre, depuis le dossier `notebooks/` :

1. `02_Sélection_des_métiers_et_compétences_v2.ipynb` : lit les CSV ESCO bruts dans `data/raw/`, écrit `data/selected/` ;
2. `03_Nettoyage_Preparation_ESCO_v2.ipynb` : nettoie et ajoute des colonnes, écrit `data/processed/` ;
3. `04_NLP_pipeline_v2.ipynb` : embeddings, blocs, relecture, tests ; écrit `data/processed/`, `data/embeddings/` et `data/review/`.

Les trois notebooks s'exécutent en local, sans Google Colab ni Google Drive. Le notebook 02 v2 vérifie que la sélection est identique à la version 1, le 03 v2 que le nettoyage donne les mêmes intitulés et descriptions, et le 04 v2 que les embeddings et les recommandations sont identiques.

## Schéma des données : version 1 et version 2

### Chaîne de traitement

```mermaid
flowchart LR
    raw["data/raw/<br/>CSV ESCO bruts"] --> nb02["notebook 02 v2<br/>sélection des 24 métiers"]
    nb02 --> sel["data/selected/"]
    sel --> nb03["notebook 03 v2<br/>nettoyage + colonnes ajoutées"]
    raw -- "hiérarchie ESCO" --> nb03
    nb03 --> clean["occupations_clean<br/>skills_clean<br/>relations_clean"]
    clean --> nb04["notebook 04 v2<br/>embeddings + blocs"]
    manual["data/manual/<br/>décisions manuelles"] --> nb04
    nb04 --> out["skills_enriched<br/>reference_final<br/>skill_blocks (nouveau)<br/>skills_embeddings.npz"]
    nb04 --> review["data/review/<br/>block_review.csv"]
    out --> engine["src/recommender.py<br/>(inchangé)"]
    engine --> api["backend / questionnaire"]
```

### Tables et liens

Les colonnes ajoutées en version 2 sont marquées `v2`.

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

Le diagramme ne montre que les colonnes principales. Le détail est dans les tableaux ci-dessous.

### Colonnes par fichier

Tous les fichiers sont dans `data/processed/`. Les colonnes de la version 1 gardent leur nom, leur sens et leur position ; les colonnes `v2` sont ajoutées à la fin.

**`occupations_clean.csv`** (24 lignes, une par métier)

| Colonne | v1 | v2 | Contenu | Pourquoi |
|---|:-:|:-:|---|---|
| `occupation_id`, `occupation_code`, `occupation_name`, `occupation_alt_labels`, `description_original`, `isco_group`, `occupation_description` | ✓ | ✓ | Inchangées | |
| `display_name` | | ✓ | Intitulé court en écriture inclusive (*Développeur·se web*) | Les intitulés ESCO sont longs et doublés (*développeur web/développeuse web*) : illisibles dans l'interface |

**`relations_clean.csv`** (1 718 lignes, une par couple métier-compétence) : inchangé (`occupation_id`, `skill_id`, `relation_type`).

**`skills_clean.csv`** (619 lignes, une par compétence)

| Colonne | v1 | v2 | Contenu | Pourquoi |
|---|:-:|:-:|---|---|
| `skill_id`, `skill_name`, `skill_alt_labels`, `description_original`, `skill_type`, `reuse_level`, `skill_description` | ✓ | ✓ | Inchangées | |
| `esco_parent_skill` | | ✓ | Compétence plus générale dans la hiérarchie ESCO (*Nessus* → *outil de test d'intrusion*), vide si aucune (309 compétences en ont une) | La description ESCO d'un outil est souvent générique (« programme logiciel… ») ; sa parente dit ce qu'il est. Sert à placer les outils dans le bon bloc |
| `esco_groups` | | ✓ | Groupes ESCO les plus proches (libellés en anglais), séparés par ` \| ` | Testé pour l'attribution des blocs ; non retenu (trop larges), gardé pour information |
| `n_occupations` | | ✓ | Nombre de métiers qui demandent la compétence (1 à 11) | Rendre visible dans la table des compétences ce qui n'était que dans les relations : 360 compétences sont demandées par au moins 2 métiers |
| `n_essential`, `n_optional` | | ✓ | Dont en essentielle, en optionnelle | Idem |
| `occupations` | | ✓ | `display_name` des métiers concernés, séparés par ` \| ` | Filtrer les compétences d'un métier sans jointure (ex. proposer dans le questionnaire les compétences des métiers préférés) |

**`skills_enriched.csv`** (619 lignes), lu par le moteur

| Colonne | v1 | v2 | Contenu | Pourquoi |
|---|:-:|:-:|---|---|
| `skill_id` … `skill_description` | ✓ | ✓ | Comme `skills_clean.csv` | |
| `text` | ✓ | ✓ | Texte encodé par SBERT (intitulé + description) | Inchangé |
| `block` | ✓ | ✓ | **Bloc principal**, un seul par compétence | Gardée parce que le moteur actuel la lit ; même sens qu'en v1, valeurs mieux attribuées (voir [Blocs thématiques](#blocs-thématiques)). Tous les blocs sont dans `skill_blocks.csv` |
| `block_margin` | ✓ | ✓ | Écart de score entre le meilleur et le deuxième bloc | Inchangé ; une marge proche de 0 = attribution incertaine |
| `block_second` | | ✓ | Deuxième meilleur bloc | Relecture |
| `block_source` | | ✓ | `automatique` ou `manuel : <raison>` | Traçabilité des corrections |
| `esco_parent_skill`, `esco_groups`, `n_occupations`, `n_essential`, `n_optional`, `occupations` | | ✓ | Comme `skills_clean.csv` | |

**`reference_final.csv`** (1 718 lignes, une par couple métier-compétence), lu par le moteur

| Colonne | v1 | v2 | Contenu | Pourquoi |
|---|:-:|:-:|---|---|
| `occupation_id`, `skill_id`, `relation_type`, `occupation_name`, `occupation_description`, `skill_name`, `skill_description`, `skill_type` | ✓ | ✓ | Inchangées | |
| `block` | ✓ | ✓ | Bloc principal de la compétence | Le moteur calcule les `block_scores` avec cette colonne |
| `display_name` | | ✓ | Intitulé court du métier | Affichage |

Une compétence demandée par plusieurs métiers apparaît déjà sur plusieurs lignes (une par métier), comme en v1. Les lignes ne sont **pas** dupliquées par bloc : le moteur additionne les lignes d'un métier pour calculer son score, et une compétence à deux blocs compterait alors deux fois.

**`skill_blocks.csv`** (nouveau, 658 lignes) : **la table des blocs**, une ligne par couple compétence-bloc. Une compétence à deux blocs y apparaît sur deux lignes. C'est le fichier à interroger pour savoir à quels domaines appartient une compétence.

| Exemple | `block` | `role` | `reason` |
|---|---|---|---|
| *routage de réseau* | Cloud, systèmes et DevOps | principal | automatique |
| *routage de réseau* | Cybersécurité et réseaux | supplémentaire | manuel : réseau |

| Colonne | Contenu |
|---|---|
| `skill_id`, `skill_name` | Compétence |
| `block` | Un de ses blocs |
| `role` | `principal` (= colonne `block`) ou `supplémentaire` |
| `reason` | Pourquoi la compétence est dans ce bloc (attribution automatique, correction manuelle ou liste manuelle) |

**`data/embeddings/skills_embeddings.npz`** : mêmes clés et mêmes vecteurs qu'en v1 (`vectors`, `skill_ids`, `model_name`).

**`data/review/block_review.csv`** (nouveau) : toutes les compétences avec bloc v1, bloc automatique v2, bloc principal, tous les blocs (colonne de lecture `blocks`), marge, deuxième bloc, parente et groupes ESCO. Pour la relecture seulement, non lu par le moteur.

### Décisions manuelles

`data/manual/` contient les **décisions** prises à la main ; `data/processed/` contient le **résultat** calculé par les notebooks. Le notebook 04 v2 lit ces fichiers et les applique : chaque ligne de `block_extra.csv` devient une ligne de `skill_blocks.csv`. On ne modifie pas directement `data/processed/`, car la prochaine exécution du notebook écraserait la modification ; on modifie `data/manual/`, puis on réexécute le notebook. Les décisions restent aussi lisibles séparément, avec leur raison.

| Fichier | Contenu |
|---|---|
| `block_overrides.csv` | Bloc principal imposé (22 lignes, dont les 3 corrections de la version 1) |
| `block_extra.csv` | Blocs supplémentaires : compétences réseau et infrastructure (en cloud/systèmes **et** en cybersécurité) |
| `block_gold.csv` | 143 compétences sans ambiguïté, pour comparer les méthodes d'attribution des blocs |

## Méthodologie

1. Sélection des 24 métiers par code ESCO et de toutes leurs compétences (essentielles et optionnelles).
2. Nettoyage : doublon, valeurs manquantes, espaces, renommage. Identique à la version 1.
3. **Colonnes ajoutées** : compétence parente et groupes ESCO, intitulé court des métiers, métiers associés à chaque compétence.
4. Normalisation Unicode NFKC et des espaces, sans suppression des accents. Le texte de référence associe le nom et la description de la compétence.
5. Encodage avec le modèle SBERT multilingue [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2), préentraîné, sans entraînement supplémentaire. Les 619 vecteurs de 384 dimensions sont normalisés L2 et sauvegardés. Ils sont identiques à ceux de la version 1.
6. **Attribution des blocs** : bloc principal par phrases prototypes et compétence parente, corrections manuelles, puis blocs supplémentaires (voir ci-dessous).
7. Encodage des réponses positives de l'utilisateur et comparaison à chaque compétence. Pour chaque compétence, on retient la similarité maximale parmi les réponses et le texte correspondant.
8. Calcul des scores par compétence, bloc et métier, puis classement et génération d'explications déterministes.

### Blocs thématiques

Data Analysis et statistiques ; IA et Machine Learning ; Data Engineering et bases de données ; Développement logiciel ; Cloud, systèmes et DevOps ; Cybersécurité et réseaux ; Gestion de projet et analyse métier ; Compétences transversales.

Ces huit blocs sont des choix de conception de l'équipe, pas des catégories officielles ESCO. Leurs noms sont ceux de la version 1 : le questionnaire n'a rien à renommer. Le bloc « Cloud, systèmes et DevOps » couvre aussi les réseaux et l'infrastructure (voir sa description dans le notebook 04 v2).

**Bloc principal (`block`).** Chaque bloc est décrit par une ligne de mots-clés et 6 à 8 phrases prototypes. Le score d'une compétence pour un bloc est la moyenne de ses 3 meilleures similarités avec ces phrases. Pour les outils et langages, le score mélange 70 % du score de l'outil et 30 % du score de sa compétence parente ESCO. Le bloc de plus haut score est retenu, sauf correction dans `block_overrides.csv`.

| Méthode | Accord avec `block_gold.csv` (143 compétences) |
|---|---:|
| Version 1 : une ligne de mots-clés par bloc, 3 corrections | 0,71 |
| Phrases prototypes | 0,87 |
| Prototypes + bonus selon le groupe ESCO | 0,83 à 0,85 |
| **Prototypes + compétence parente (retenue)** | **0,89** |

Le jeu de référence est petit et a été étiqueté par la personne qui a écrit les prototypes : ces chiffres comparent les méthodes, ils ne mesurent pas une précision.

**Blocs supplémentaires (`skill_blocks.csv`, `role = supplémentaire`).** Une seule source : la liste manuelle `block_extra.csv`. Les 36 compétences réseau et infrastructure sont en « Cloud, systèmes et DevOps » **et** en « Cybersécurité et réseaux » (39 blocs ajoutés ; 3 compétences ont un bloc principal ailleurs et sont donc dans 3 blocs). Aucun bloc supplémentaire n'est ajouté automatiquement. Toutes les autres compétences ont un seul bloc.

**Relecture.** Le notebook 04 v2 (section 3.6) liste les compétences dont le bloc v1 n'est pas repris (surtout des erreurs v1, comme *routage de réseau* en Data Analysis) et les prochains candidats réseau.

### Scoring

Inchangé par rapport à la version 1. Pour une compétence i, soit s_i la similarité cosinus maximale avec les réponses. Sa couverture est :

```
c_i = clip((s_i - 0.30) / (0.75 - 0.30), 0, 1)
```

La couverture est nulle à 0,30 ou moins et maximale à 0,75 ou plus. Une compétence essentielle reçoit un poids de 2 et une compétence optionnelle un poids de 1. Pour un bloc d'un métier, puis pour le métier entier, la couverture est la moyenne pondérée des compétences concernées :

```
score = 100 * sum(w_i * c_i) / sum(w_i)
```

Le moteur actuel calcule les scores par bloc avec la colonne `block` (un bloc par compétence) : il ne lit pas `skill_blocks.csv`, donc il ne sait pas encore qu'une compétence a plusieurs blocs (voir le point 2 de la section suivante). Le score métier ne dépend pas des blocs : les recommandations v2 sont donc **identiques** à celles de la version 1, seuls les `block_scores` changent. Les seuils 0,30 et 0,75 sont des réglages empiriques, non calibrés statistiquement.

Pour être recommandé, un métier doit atteindre au moins 5 % de couverture et contenir au moins une compétence de similarité supérieure ou égale à 0,45. Le classement est décroissant, sans renormalisation par le meilleur métier.

## Ce que l'équipe doit adapter

La version 2 ne change que des données. Rien n'est modifié dans le moteur, le backend ou le questionnaire : voici ce qu'il faut adapter pour l'utiliser.

**1. Rien à changer pour brancher le moteur.** Les données v2 sont à l'emplacement que `src/recommender.py` lit déjà : `data/processed/skills_enriched.csv`, `data/processed/reference_final.csv` et `data/embeddings/skills_embeddings.npz`. Le format de sortie de `recommend_jobs` ne change pas.

⚠️ **Ne pas réexécuter les notebooks v1** (`02_…`, `03_…`, `04_NLP_pipeline.ipynb`, sans `_v2`) : ils écrivent dans `data/selected/`, `data/processed/` et `data/embeddings/` et écraseraient les données v2. Pour reconstruire les données, utiliser les notebooks `_v2`.

**2. Faire connaître les blocs multiples au moteur.** Le moteur doit lire `skill_blocks.csv` et le joindre au détail des compétences **seulement pour les scores par bloc**. Le score métier reste calculé sur `detail`, une ligne par couple métier-compétence, pour ne pas compter deux fois une compétence à deux blocs. Dans `compute_scores` :

```python
skill_blocks = pd.read_csv(DATA / "skill_blocks.csv")
# scores par bloc : une compétence compte dans chacun de ses blocs
by_block = (detail.drop(columns="block")
            .merge(skill_blocks[["skill_id", "block"]], on="skill_id")
            .groupby(keys + ["block"], as_index=False)
            .agg(weighted=("weighted", "sum"), weight=("weight", "sum")))
by_block["score"] = by_block.weighted / by_block.weight
# score métier : une ligne par relation, sans duplication
jobs = detail.groupby(keys, as_index=False).agg(weighted=("weighted", "sum"), weight=("weight", "sum"))
```

Les métiers recommandés et leurs scores ne changent pas ; seuls les `block_scores` changent. La section 12 du notebook 04 v2 montre l'effet sur deux profils.

**3. Questionnaire : garder les mêmes noms de domaines.** Le questionnaire n'a rien à changer. Les noms des huit domaines doivent rester identiques dans la colonne `block` des données (`skills_enriched.csv`, `reference_final.csv`, `skill_blocks.csv`) et dans `data/questionnaire.json` ; c'est le cas aujourd'hui.

**4. Lire les descriptions des outils dans le moteur (à ajouter).** `data/questionnaire.json` contient une nouvelle section `toolDescriptions` : une description pour 60 des 77 outils, rédigée avec le vocabulaire des compétences ESCO. Elle sert aux outils qui ne sont pas des compétences ESCO (*Docker*, *Power BI*, *Kubernetes*, *Hugging Face*…) ou dont le nom seul correspond à une mauvaise compétence (*Matplotlib* → *MATLAB*, *OpenCV* → *OpenEdge Database*, *Git* → *GIMP*). Les 17 outils sans description correspondent déjà à la bonne compétence ESCO par leur nom (*Python*, *PostgreSQL*, *Wireshark*…).

Le moteur ne lit pas encore cette section : tant qu'elle n'est pas lue, elle ne change rien aux recommandations. Dans `src/recommender.py`, fonction `evidence_rows`, après la ligne `add(f"J'ai utilisé {name}.", level, source, name)` :

```python
from src.cv_schema import QUESTIONNAIRE  # avec les autres imports de cv_schema
description = QUESTIONNAIRE.get("toolDescriptions", {}).get(tool_id)
if description:
    add(f"J'ai utilisé {name} : {description}.", level, source, name)
```

Effet mesuré (similarité avec les compétences ESCO, phrase « J'ai utilisé … » seule puis avec la description) :

| Outil | Sans description | Avec description |
|---|---|---|
| Power BI | aucune correspondance (0,30) | *logiciel de visualisation des données* 0,59, *analyse de données* 0,58 |
| Docker | aucune (0,33) | *DevOps* 0,56, *automatiser les tâches en nuage* 0,51 |
| Kubernetes | aucune (0,27) | *déployer des ressources en nuage* 0,71 |
| Hugging Face | aucune (0,15) | *utiliser l'apprentissage automatique* 0,60, *construire des modèles prédictifs* 0,56 |
| TensorFlow | aucune (0,39) | *apprentissage profond* 0,80 |
| Jira | aucune (0,36) | *gestion de projets par méthode Agile* 0,71 |

Profils testés avec seulement des outils cochés (niveau 4, sans usage ni exemple), moteur actuel puis moteur avec ces lignes :

| Outils cochés | Moteur actuel | Avec les descriptions |
|---|---|---|
| Power BI, Excel | Aucune recommandation | Ingénieur·e de données 15,8 ; analyste de données 10,3 ; data scientist 7,3 |
| Docker, Kubernetes, Terraform | Aucune recommandation | Architecte cloud 27,9 ; ingénieur·e DevOps cloud 18,6 ; administrateur·rice de systèmes 1,3 |
| PyTorch, Hugging Face, Scikit-learn | Aucune recommandation | Ingénieur·e IA 2,4 ; ingénieur·e de données 1,0 ; data scientist 0,6 |

Limites :
- la description compte dès que l'outil est coché, même si la personne n'en a utilisé qu'une partie (un niveau renseigné réduit ce poids) ;
- quelques correspondances fausses plus faibles restent, surtout à cause du nom de l'outil (*Windows Server* → *SQL Server*, *OpenCV* → *OpenEdge Database*, *Java* → *SPARK*) ;
- ESCO (619 compétences retenues) n'a pas de compétence de traitement du langage naturel : *spaCy* et *NLTK* restent mal reliés.

## Suggestion : réponses hors informatique

> Proposition pour l'équipe, **non appliquée** : elle demande une modification du moteur.

### Problème

Une réponse entièrement hors sujet (pâtisserie, peinture, chantier, musique, vente…) ne produit **aucune recommandation** : ses similarités avec les compétences informatiques restent trop faibles pour atteindre 5 % de couverture. Une réponse hors sujet mêlée à une vraie expérience informatique ne gêne pas non plus : chaque compétence garde sa meilleure correspondance, la réponse hors sujet ne fait qu'ajouter un peu de bruit.

En revanche, un profil **non informatique qui parle de gestion** obtient des métiers informatiques. Exemple testé, 5 phrases : peinture, affiches, vente en boutique, *« Je gère la cuisine d'un restaurant, le budget et le planning de l'équipe »*, *« Je forme les nouveaux employés et je négocie avec les fournisseurs »*. Résultat : gestionnaire de projet informatique 12 %, architecte cloud 7 %, responsable des logiciels 6 %, sans aucune compétence technique. Ces phrases correspondent réellement à des compétences ESCO (*gérer les budgets*, *recruter des employés*, *former le personnel*) que ces métiers demandent.

### Solution proposée : exiger une preuve informatique

Un métier n'est recommandé que si **au moins une** de ses correspondances fortes (similarité ≥ 0,45, le seuil `MIN_EVIDENCE` déjà utilisé) est une **compétence technique**, c'est-à-dire une compétence qui a au moins un bloc hors « Compétences transversales » et « Gestion de projet et analyse métier » dans `skill_blocks.csv` (476 compétences sur 619).

Aucune nouvelle donnée n'est nécessaire. Dans `src/recommender.py` :

```python
NON_TECH_BLOCKS = {"Compétences transversales", "Gestion de projet et analyse métier"}

# dans _load(), une fois :
skill_blocks = pd.read_csv(DATA / "skill_blocks.csv")
tech_skills = set(skill_blocks.loc[~skill_blocks.block.isin(NON_TECH_BLOCKS), "skill_id"])

# dans recommend_jobs(), après le calcul de `d` (compétences du métier) :
evidence = d[d.similarity >= MIN_EVIDENCE]
if not evidence.skill_id.isin(tech_skills).any():
    continue  # aucune preuve informatique : le métier n'est pas recommandé
```

### Résultats du test (données v2)

| Profil | Avant | Après |
|---|---|---|
| Restaurant + peinture + vente (non informatique) | Gestionnaire de projet informatique 12,2 ; architecte cloud 7,0 ; responsable des logiciels 5,7 | **Aucune recommandation** |
| Analyse de données, sécurité, développement web, paraphrase, réseau, IA, DevOps (profils du notebook 04) | | **Identiques** |
| Chef de projet informatique (méthode agile, cahier des charges, coordination de développeurs) | Gestionnaire de projet informatique 34,3 ; architecte cloud 32,3 ; responsable des logiciels 29,4 | **Identique** |
| Pâtisserie + développement web | Développeur web 10,0… | **Identique** |
| Chef de projet sans contenu technique (« je gère des projets, le budget, le planning et l'équipe ») | Gestionnaire de projet informatique 23,2 ; responsable analyse commerciale 21,1 ; responsable des logiciels 16,4 | Responsable des logiciels 16,4 ; consultant informatique 15,7 ; architecte d'entreprise 9,1 |

### Limites

- **La règle dépend de la qualité des blocs.** Dans le dernier cas, certains métiers passent encore parce que des compétences de relation client ont un bloc technique : *répondre aux demandes des clients* et *interagir avec les utilisateurs pour définir leurs exigences* sont en « Data Engineering et bases de données », *recueillir les commentaires des clients sur des applications* en « Data Analysis ». Corriger ces blocs dans `data/manual/block_overrides.csv` rendrait la règle plus stricte.
- **Un vrai profil de gestion de projet** qui ne décrit aucune activité technique n'obtient pas les métiers de gestion de projet informatique. C'est voulu : rien dans ses réponses ne montre de lien avec l'informatique.
- **Une seule correspondance technique suffit.** Une variante plus stricte exigerait une part minimale de couverture technique ; elle demanderait un seuil à calibrer.
- **Les réponses hors sujet ne sont pas signalées à l'utilisateur.** Une alternative plus complète compare chaque phrase à des compétences ESCO non informatiques (environ 13 000 compétences ESCO hors des 619 utilisées) et ignore les phrases plus proches de celles-ci. L'interface peut alors indiquer à l'utilisateur quelle réponse a été ignorée. Elle demande un nouveau fichier de données et un seuil à calibrer.

## Intégration dans l'interface web

```python
from src.recommender import recommend_jobs

responses = [
    'Je nettoie des données avec Python et SQL.',
    'Je réalise des analyses statistiques.'
]
results = recommend_jobs(responses, top_k=3)
```

Le paramètre `responses` accepte une chaîne ou une liste de chaînes. Le résultat est une liste de dictionnaires, limitée à trois métiers par défaut. Format identique à la version 1.

| Clé | Signification |
|---|---|
| `occupation_id` | Identifiant ESCO |
| `job` | Intitulé ESCO du métier (l'intitulé court est `display_name` dans `occupations_clean.csv`) |
| `rank` | Rang |
| `score` | Couverture pondérée en pourcentage |
| `block_scores` | Couverture par bloc pertinent pour le métier |
| `strengths` | Jusqu'à trois correspondances fortes |
| `gaps` | Jusqu'à trois compétences essentielles peu documentées |
| `evidence` | Compétence, similarité brute et réponse correspondante |
| `explanation` | Explication textuelle fondée sur les scores |

L'interface doit contrôler les réponses vides avant l'appel (le moteur lève `ValueError`), et afficher un message adapté si la liste de recommandations est vide. Ne pas présenter `gaps` comme des lacunes certaines.

## Tests et résultats

Le notebook 04 v2 charge `src/recommender.py` sans le modifier, une fois sur les données v1 et une fois sur les données v2. Il reprend les profils et les assertions de la version 1 (analyse de données, cybersécurité, développement web, paraphrase, hors domaine, négation, profil mixte), ajoute trois profils (réseau, IA, DevOps) et des assertions sur les blocs (*Puppet* en cloud, compétences réseau dans les deux blocs, *Nessus* en cybersécurité…). Il vérifie que les classements, scores et correspondances sont identiques entre les deux versions. Tous les tests passent.

Phrase d'exemple ci-dessus (identique en v1 et v2) :

| Rang | Métier | Couverture |
|---|---|---:|
| 1 | Analyste de données | 30,76 % |
| 2 | Ingénieur·e de données | 30,34 % |
| 3 | Data scientist | 23,40 % |

## Limites et validation restante

- La couverture reflète des indices textuels, pas une probabilité d'employabilité ni une certification de compétence.
- Une réponse courte ne documente qu'une partie des compétences requises ; les scores peuvent donc rester faibles.
- Le filtre par expressions régulières ne traite pas toutes les négations et peut exclure des phrases mixtes.
- **Langages de programmation** : ESCO associe la même liste d'environ 40 langages optionnels (ABAP, COBOL, Scratch, Pascal…) à 8 métiers ou plus. Ils pèsent 30 à 53 % du poids de 10 métiers : ne pas connaître COBOL fait baisser le score d'un développeur autant qu'une vraie lacune, et un profil réseau ne place *ingénieur·e réseaux* qu'en 3e position. Les langages restent dans les données (ils sont utiles au choix des compétences dans le questionnaire). Le poids est une question de scoring, non traitée ici.
- **Taille des métiers** : un métier avec peu de compétences (*ingénieur·e de données*, 28) se couvre plus facilement qu'un métier qui en a beaucoup (*ingénieur·e IA*, 89).
- **Compétences éloignées de l'informatique** : ESCO rattache à certains métiers des compétences de recherche académique ou d'autres domaines (surtout *data scientist*). Elles sont gardées, comme en version 1.
- **Profils non informatiques orientés gestion** : ils peuvent obtenir des métiers informatiques sans aucune compétence technique. Voir [Suggestion : réponses hors informatique](#suggestion--réponses-hors-informatique).
- L'attribution des blocs reste approximative (accord 0,89 sur un petit jeu de référence). Les compétences à faible marge sont à relire en priorité (`block_review.csv`).
- **Intitulés alternatifs ESCO** : évalués et non retenus. Ils créent des correspondances fausses sur des réponses courtes (*Git* → *logiciel d'édition graphique*).
- Les tests actuels sont exploratoires et ne mesurent pas la précision statistique du système.

## Références

- [ESCO, Commission européenne](https://esco.ec.europa.eu/)
- [Sentence Transformers](https://www.sbert.net/)
- [Fiche du modèle multilingue](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2)

## Différences avec la version 1

| | Version 1 | Version 2 |
|---|---|---|
| Notebooks | 02, 03, 04 (02 et 03 sur Google Colab / Drive) | Copies `*_v2.ipynb`, exécutables en local ; originaux inchangés |
| Données brutes ESCO | Hors dépôt | Versionnées dans `data/raw/` |
| Emplacement des données | `data/processed/`, `data/embeddings/` | Mêmes dossiers (v2) ; fichiers v1 déplacés dans `data/v1/` |
| Métiers, compétences, relations | 24 / 619 / 1 718 | Identiques |
| Embeddings | 619 × 384 | Identiques |
| Moteur et scoring | `src/recommender.py` | Inchangés, y compris le chemin `DATA` |
| Recommandations (classement, scores) | | Identiques |
| Colonnes | | Toutes conservées ; colonnes ajoutées à la fin (voir [Colonnes par fichier](#colonnes-par-fichier)) |
| Intitulés des métiers | Intitulé ESCO seul | + `display_name` court en écriture inclusive |
| Hiérarchie ESCO | Non utilisée | `esco_parent_skill` (utilisée pour les blocs), `esco_groups` |
| Métiers par compétence | Seulement via les relations | + `n_occupations`, `n_essential`, `n_optional`, `occupations` |
| Description des blocs | Une ligne de mots-clés | Ligne de mots-clés + 6 à 8 phrases prototypes |
| Attribution du bloc principal | Bloc le plus proche du texte | Prototypes + compétence parente ESCO pour les outils |
| Corrections manuelles | 3, dans un dictionnaire du code | 22, dans `data/manual/block_overrides.csv` avec raison |
| Blocs par compétence | Un seul (`block`) | `block` (principal, lu par le moteur) + `skill_blocks.csv` (tous, une ligne par bloc) ; 36 compétences dans plusieurs blocs (réseau) |
| Bloc IA | 11 compétences (dont *Puppet*) | 14 (*Puppet* déplacé en cloud) |
| Accord avec le jeu de référence | 0,71 | 0,89 |
| Relecture | Les 10 marges les plus faibles | Section 3.6, `block_review.csv`, assertions, répartition par métier v1/v2 |
| Tests | 7 profils | Les mêmes + 3 profils (réseau, IA, DevOps) + égalité des recommandations v1/v2 |
