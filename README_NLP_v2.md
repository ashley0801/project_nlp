# Moteur NLP de recommandation de métiers (version 2)

> Copie de [README_NLP.md](README_NLP.md) mise à jour pour la version 2 du référentiel. La version 1 (notebooks, données et `src/recommender.py`) n'est pas modifiée. Les différences sont résumées dans la dernière section : [Différences avec la version 1](#différences-avec-la-version-1).

## Objectif

Recommander des métiers informatiques en comparant les expériences déclarées en français aux compétences du référentiel [ESCO](https://esco.ec.europa.eu/). Le moteur couvre les étapes 4, 6, 7, 8 et 9 du projet. Les tests exploratoires sont intégrés au notebook.

## Installation et exécution

Depuis la racine du dépôt, avec Python 3.12 (version utilisée lors du développement) :

```bash
python -m pip install -r requirements.txt
```

Le premier chargement du modèle nécessite une connexion Internet. Les exécutions suivantes peuvent réutiliser le modèle en cache.

Pour reconstruire les artefacts, exécuter dans l'ordre, depuis le dossier `notebooks/` :

1. `02_Sélection_des_métiers_et_compétences_v2.ipynb` : lit les CSV ESCO bruts dans `data/raw/`, écrit `data/v2/selected/` ;
2. `03_Nettoyage_Preparation_ESCO_v2.ipynb` : nettoie, enrichit et catégorise, écrit `data/v2/processed/` ;
3. `04_NLP_pipeline_v2.ipynb` : embeddings, blocs, tests ; écrit `data/v2/processed/` et `data/v2/embeddings/`.

Les trois notebooks s'exécutent en local, sans Google Colab ni Google Drive. Si les artefacts sont déjà présents, il n'est pas nécessaire de réexécuter les notebooks pour utiliser le moteur.

```bash
python -c "from src.recommender_v2 import recommend_jobs; print(recommend_jobs(['Je nettoie des données avec Python et SQL. Je réalise des analyses statistiques.']))"
```

## Données et artefacts

Source : ESCO v1.2.1, CSV en français, versionnés dans `data/raw/` (fichiers d'origine, noms inchangés).

Le sous-ensemble ESCO comprend 24 métiers, 619 compétences et 1 718 relations. Après exclusion des compétences hors sujet, le scoring utilise **585 compétences** et **1 678 relations** (579 essentielles, 1 099 optionnelles).

| Fichier | Rôle |
|---|---|
| `data/raw/*.csv` | Export ESCO v1.2.1 brut (métiers, compétences, relations, hiérarchie, collections) |
| `data/v2/selected/*.csv` | Sélection des 24 métiers (notebook 02 v2) |
| `data/v2/processed/occupations_clean.csv` | Métiers nettoyés, avec intitulé court `display_name` |
| `data/v2/processed/skills_clean.csv` | Compétences nettoyées, enrichies par la hiérarchie ESCO, catégorisées |
| `data/v2/processed/relations_clean.csv` | Toutes les relations métiers-compétences |
| `data/v2/processed/skill_categories_review.csv` | Catégorie automatique et finale de chaque compétence |
| `data/v2/processed/skills_enriched.csv` | Textes, bloc principal, tous les blocs, marge et source de chaque compétence |
| `data/v2/processed/skill_blocks.csv` | Appartenance compétence → bloc (une ligne par bloc) |
| `data/v2/processed/reference_final.csv` | Relations utilisées pour le scoring (sans les compétences exclues) |
| `data/v2/embeddings/skills_embeddings.npz` | Vecteurs, identifiants, nom du modèle, vecteurs des intitulés alternatifs |
| `data/v2/review/block_review.csv` | Tableau de relecture des blocs (toutes les compétences) |
| `data/manual/*.csv` | Décisions manuelles (voir ci-dessous) |
| `src/recommender_v2.py` | Moteur importable par l'interface |

Le notebook 02 v2 vérifie que la sélection est identique à celle de la version 1, et le notebook 03 v2 que le nettoyage donne les mêmes intitulés et descriptions. Le module vérifie l'alignement des identifiants et des embeddings au chargement.

### Décisions manuelles

Toutes les décisions prises à la main sont dans `data/manual/`, une ligne par compétence, avec une raison et une source. Les lignes actuelles sont des **propositions à valider par l'équipe**.

| Fichier | Contenu | Utilisé par |
|---|---|---|
| `skill_categories.csv` | Catégorie imposée (`core`, `language_or_tool`, `off_topic`), remplace la règle automatique | notebook 03 v2 |
| `block_overrides.csv` | Bloc principal imposé (dont les 3 corrections de la version 1) | notebook 04 v2 |
| `block_extra.csv` | Blocs supplémentaires (compétences réseau, compétences de données utilisées en IA) | notebook 04 v2 |
| `block_gold.csv` | 143 compétences sans ambiguïté, pour évaluer les méthodes d'attribution des blocs | notebook 04 v2 |

## Méthodologie

1. Sélection des 24 métiers par code ESCO et de toutes leurs compétences (essentielles et optionnelles).
2. Nettoyage : doublon, valeurs manquantes, espaces, renommage.
3. **Enrichissement par la hiérarchie ESCO** : compétence parente (ex. *Nessus* → *outil de test d'intrusion*), groupes de compétences les plus proches, appartenance aux collections *recherche* et *numérique*.
4. **Catégorisation** de chaque compétence (voir ci-dessous) et exclusion des compétences hors sujet.
5. Normalisation Unicode NFKC et des espaces, sans suppression des accents. Le texte de référence associe le nom et la description de la compétence.
6. Encodage avec le modèle SBERT multilingue [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2), préentraîné, sans entraînement supplémentaire. Les 619 vecteurs de 384 dimensions sont normalisés L2 et sauvegardés, ainsi que 1 028 vecteurs d'intitulés alternatifs (203 compétences).
7. **Attribution des blocs** par phrases prototypes et compétence parente, puis corrections manuelles et blocs supplémentaires (voir ci-dessous).
8. Encodage des réponses positives de l'utilisateur et comparaison à chaque compétence. Pour chaque compétence, on retient la similarité maximale parmi les réponses et le texte correspondant.
9. Calcul des scores par compétence, bloc et métier, puis classement et génération d'explications déterministes.

### Catégories de compétences

| Catégorie | Sens | Nombre | Effet |
|---|---|---:|---|
| `core` | compétence du métier | 475 | utilisée |
| `language_or_tool` | langage, logiciel ou produit nommé (ex. *COBOL*, *Nessus*) | 110 | utilisée |
| `off_topic` | hors du domaine informatique visé (recherche académique, achats publics, énergie, santé...) | 34 | **exclue du scoring** |

Règles automatiques, dans l'ordre : collection ESCO *recherche* → `off_topic` ; groupe ESCO hors informatique → `off_topic` ; intitulé qui est un nom de produit → `language_or_tool` ; sinon `core`. Le fichier `skill_categories.csv` remplace ou confirme la règle pour 27 compétences : 14 marquées `off_topic` (achats publics, énergie, santé, dessin industriel, recherche académique hors collection...) et 13 marquées `core` (11 compétences de la collection recherche utiles en entreprise, plus *RGPD* et *DevOps*, qui ne sont pas des outils).

L'exclusion retire 40 relations. Elle touche surtout *data scientist* (28 % du poids retiré, 19 compétences essentielles de recherche académique) ; les autres métiers perdent 0 à 6 %.

### Blocs thématiques

Data Analysis et statistiques ; IA et Machine Learning ; Data Engineering et bases de données ; Développement logiciel ; **Cloud, systèmes et réseaux** ; Cybersécurité et réseaux ; Gestion de projet et analyse métier ; Compétences transversales.

Ces huit blocs sont des choix de conception de l'équipe, pas des catégories officielles ESCO.

**Attribution du bloc principal.** Chaque bloc est décrit par une ligne de mots-clés et 6 à 8 phrases prototypes. Le score d'une compétence pour un bloc est la moyenne de ses 3 meilleures similarités avec ces phrases. Pour les outils et langages, dont la description ESCO est souvent générique, le score mélange 70 % du score de l'outil et 30 % du score de sa compétence parente ESCO. Le bloc de plus haut score est retenu, sauf correction dans `block_overrides.csv` (21 corrections).

| Méthode | Accord avec `block_gold.csv` (143 compétences) |
|---|---:|
| Version 1 : une ligne de mots-clés par bloc, 3 corrections | 0,71 |
| Phrases prototypes | 0,87 |
| Prototypes + bonus selon le groupe ESCO | 0,83 à 0,85 |
| **Prototypes + compétence parente (retenue)** | **0,89** |

Le jeu de référence est petit et a été étiqueté par la personne qui a écrit les prototypes : ces chiffres comparent les méthodes, ils ne mesurent pas une précision. Les groupes ESCO n'aident pas parce qu'ils sont trop larges (*software and applications development and analysis* contient des langages, des outils de sécurité et des outils DevOps).

**Blocs multiples.** Une compétence a un bloc principal et peut avoir des blocs supplémentaires (`block_extra.csv`). 51 compétences sont dans plusieurs blocs :

- 22 compétences **réseau** comptent à la fois en « Cloud, systèmes et réseaux » et en « Cybersécurité et réseaux » ;
- 31 compétences de **traitement de données, modélisation et calcul scientifique** comptent aussi en « IA et Machine Learning » (*exploration de données*, *extraction de l'information*, *nettoyage de données*, *Python*, *R*, *MATLAB*...). ESCO ne les classe pas comme IA. Le bloc IA passe de 14 à 43 compétences.

Les listes sont choisies à la main : un seuil de similarité ne sépare pas bien les cas. Le notebook affiche les candidats les mieux classés hors liste pour les relire.

**Relecture.** Le notebook 04 v2 (section 3.6) liste les 71 attributions incertaines (marge < 0,02 entre les deux meilleurs blocs, non corrigées) et les 128 compétences qui changent de bloc principal par rapport à la version 1. Le fichier `data/v2/review/block_review.csv` contient toutes les compétences avec les informations utiles à la décision.

### Scoring

Inchangé par rapport à la version 1. Pour une compétence i, soit s_i la similarité cosinus maximale avec les réponses. Sa couverture est :

```
c_i = clip((s_i - 0.30) / (0.75 - 0.30), 0, 1)
```

La couverture est nulle à 0,30 ou moins et maximale à 0,75 ou plus. Une compétence essentielle reçoit un poids de 2 et une compétence optionnelle un poids de 1. La couverture d'un métier est la moyenne pondérée des compétences requises :

```
score = 100 * sum(w_i * c_i) / sum(w_i)
```

Le score métier compte chaque relation métier-compétence une seule fois. Le score d'un bloc pour un métier est la même moyenne pondérée, restreinte aux compétences du métier qui appartiennent à ce bloc (principal ou supplémentaire). Une compétence dans deux blocs compte donc dans les deux scores de bloc, mais une seule fois dans le score métier. Les seuils 0,30 et 0,75 sont des réglages empiriques, non calibrés statistiquement.

Pour être recommandé, un métier doit atteindre au moins 5 % de couverture et contenir au moins une compétence de similarité supérieure ou égale à 0,45. Le classement est décroissant, sans renormalisation par le meilleur métier.

**Intitulés alternatifs (option désactivée).** `recommend_jobs(..., use_alt_labels=True)` compare aussi les réponses aux intitulés alternatifs ESCO. Les scores augmentent, mais des réponses courtes produisent des correspondances fausses (*Git* → *logiciel d'édition graphique*, *Docker* → *gestion des appareils mobiles*). L'option reste désactivée par défaut (`USE_ALT_LABELS = False`).

## Intégration dans l'interface web

```python
from src.recommender_v2 import recommend_jobs

responses = [
    'Je nettoie des données avec Python et SQL.',
    'Je réalise des analyses statistiques.'
]
results = recommend_jobs(responses, top_k=3)
```

Pour que l'application utilise la version 2, remplacer dans `backend/main.py` `from src.recommender import recommend_jobs` par `from src.recommender_v2 import recommend_jobs`. Le frontend lit `block_scores` par nom de bloc : le bloc « Cloud, systèmes et DevOps » s'appelle maintenant « Cloud, systèmes et réseaux ».

Le paramètre `responses` accepte une chaîne ou une liste de chaînes. Le résultat est une liste de dictionnaires, limitée à trois métiers par défaut.

| Clé | Signification |
|---|---|
| `occupation_id` | Identifiant ESCO |
| `job` | Intitulé ESCO du métier |
| `display_name` | Intitulé court pour l'interface (nouveau) |
| `rank` | Rang |
| `score` | Couverture pondérée en pourcentage |
| `block_scores` | Couverture par bloc pertinent pour le métier (blocs multiples) |
| `strengths` | Jusqu'à trois correspondances fortes |
| `gaps` | Jusqu'à trois compétences essentielles peu documentées |
| `evidence` | Compétence, similarité brute et réponse correspondante |
| `explanation` | Explication textuelle fondée sur les scores |

L'interface doit contrôler les réponses vides avant l'appel (le moteur lève `ValueError`), et afficher un message adapté si la liste de recommandations est vide. Recueillir séparément les expériences positives, les aspirations et les compétences non maîtrisées. Ne pas présenter `gaps` comme des lacunes certaines. Les préférences numériques du questionnaire ne sont pas directement exploitées par ce module.

## Tests et résultats

Le notebook 04 v2 reprend les profils et les assertions de la version 1 (analyse de données, cybersécurité, développement web, paraphrase, hors domaine, négation, profil mixte). Il ajoute trois profils (réseau, IA, DevOps) et des assertions sur l'attribution des blocs (*Puppet* en cloud, compétences réseau dans les deux blocs, *Nessus* en cybersécurité...). Tous les tests passent. Il compare enfin les recommandations des deux versions sur les mêmes profils.

Phrase d'exemple ci-dessus :

| Rang | Métier | Couverture v1 | Couverture v2 |
|---|---|---:|---:|
| 1 | Analyste de données | 30,76 % | 30,34 % |
| 2 | Ingénieur·e de données | 30,34 % | 30,22 % |
| 3 | Data scientist | 23,40 % | 26,98 % |

Les valeurs v1 sont identiques à celles du README de la version 1. Le classement ne change pas ; *data scientist* gagne 3,6 points car ses compétences de recherche académique ne comptent plus.

## Limites et validation restante

- La couverture reflète des indices textuels, pas une probabilité d'employabilité ni une certification de compétence.
- Une réponse courte ne documente qu'une partie des compétences requises ; les scores peuvent donc rester faibles.
- Le filtre par expressions régulières ne traite pas toutes les négations et peut exclure des phrases mixtes. Le questionnaire doit privilégier des descriptions d'expériences distinctes.
- **Langages et outils** : ESCO associe la même liste d'environ 40 langages optionnels (ABAP, COBOL, Scratch, Pascal...) à une dizaine de métiers. Ils pèsent 30 à 53 % du poids de 10 métiers. Ne pas connaître COBOL fait donc baisser le score d'un développeur autant qu'une vraie lacune, et un profil réseau ne place *ingénieur·e réseaux* qu'en 3e position. Non traité dans cette version : piste possible, regrouper ces langages en une compétence « au moins un langage » ou réduire leur poids.
- **Taille des métiers** : un métier avec peu de compétences (*ingénieur·e de données*, 28) se couvre plus facilement qu'un métier qui en a beaucoup (*ingénieur·e IA*, 89). Un profil IA fait ressortir *ingénieur·e de données* en premier.
- L'attribution des blocs reste approximative (accord 0,89 sur un petit jeu de référence) et les décisions manuelles sont à valider par l'équipe. Les seuils et poids sont des hypothèses à valider sur de nouveaux profils annotés.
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
| Sorties | `data/processed/`, `data/embeddings/` | `data/v2/...` ; fichiers v1 inchangés |
| Moteur | `src/recommender.py` | `src/recommender_v2.py` (même API, + `display_name`, + option `use_alt_labels`) |
| Hiérarchie ESCO | Non utilisée | Compétence parente, groupes, collections recherche et numérique |
| Compétences hors sujet | Toutes les 619 compétences comptent | 34 compétences `off_topic` exclues : 585 compétences, 1 678 relations |
| Catégories de compétences | Aucune | `core`, `language_or_tool`, `off_topic` |
| Intitulés des métiers | Intitulé ESCO seul | + `display_name` court en écriture inclusive |
| Noms des blocs | « Cloud, systèmes et DevOps » | « Cloud, systèmes et réseaux » |
| Description des blocs | Une ligne de mots-clés | Ligne de mots-clés + 6 à 8 phrases prototypes |
| Attribution du bloc | Bloc le plus proche du texte | Prototypes + compétence parente ESCO pour les outils |
| Corrections manuelles | 3, dans un dictionnaire du code | 21, dans `data/manual/block_overrides.csv` avec raison |
| Blocs par compétence | Un seul | Un principal + supplémentaires (51 compétences) |
| Bloc IA | 11 compétences (dont *Puppet*) | 14 en bloc principal, 43 avec les blocs supplémentaires |
| Accord avec le jeu de référence | 0,71 | 0,89 |
| Scores par bloc | Un bloc par compétence | Appartenance multiple ; le score métier compte chaque relation une fois |
| Formule de score, seuils, négations | | Inchangés |
| Intitulés alternatifs ESCO | Non utilisés | Encodés, option désactivée par défaut |
| Relecture | Les 10 marges les plus faibles | Section de relecture, `block_review.csv`, assertions, répartition par métier v1/v2 |
| Tests | 7 profils | Les mêmes + 3 profils (réseau, IA, DevOps) + comparaison v1/v2 |
