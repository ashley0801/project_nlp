# 1. IMPORTATIONS

import os
from pathlib import Path
from dotenv import load_dotenv
from google import genai


# 2. CHARGEMENT DES VARIABLES D'ENVIRONNEMENT

ROOT_DIR = Path(__file__).resolve().parent.parent

load_dotenv(ROOT_DIR / ".env")


# 3. INITIALISATION DU CLIENT GEMINI

def main():

    client = genai.Client(
        api_key=os.environ["GEMINI_API_KEY"]
    )

    # 4. ENVOI D'UNE REQUETE DE TEST

    response = client.models.generate_content(
        model=os.environ["GEMINI_MODEL"],
        contents="Réponds uniquement : Connexion Gemini réussie."
    )

    # 5. AFFICHAGE DE LA REPONSE

    print(response.text)


# 6. EXECUTION DU TEST

if __name__ == "__main__":
    main()