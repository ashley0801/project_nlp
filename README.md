# project_nlp

## Installation et lancement de l'application web

### 1. Prérequis

Installer les outils suivants :

- Python 3.11
- Node.js 22 LTS (22.12 minimum)
- npm (fourni avec Node.js)

### 2. Installation des dépendances Python

Depuis la racine du projet `project_nlp` :

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 3. Installation des dépendances React

Depuis la racine du projet :

```bash
cd frontend
npm ci
cd ..
```

### 4. Lancement du backend FastAPI

Dans un premier terminal, depuis la racine du projet `project_nlp` :

```powershell
.\.venv\Scripts\Activate.ps1
python -m uvicorn backend.main:app --reload --port 8000
```

### 5. Lancement du frontend React

Dans un deuxième terminal, depuis la racine du projet `project_nlp` :

```bash
cd frontend
npm run dev
```

### 6. Accès à l'application

Ouvrir dans un navigateur :

http://localhost:5173

Les deux terminaux doivent rester actifs simultanément.

Les étapes d'installation (2 et 3) ne sont nécessaires que lors de la première utilisation.



---

- au lieu de niveau par block --> faire niveau par compétence ??