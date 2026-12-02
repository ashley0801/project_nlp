# 1. IMPORTATIONS

import json
from pathlib import Path

from src.cv_agent import CVAgent


# 2. CHEMIN DU FICHIER CV

CV_PATH = Path(
    r"C:\Users\ashle\Desktop\CV_test.pdf"
)


# 3. EXECUTION DU TEST

def main():

    if not CV_PATH.is_file():
        raise FileNotFoundError(
            f"CV introuvable : {CV_PATH}"
        )

    # 4. INITIALISATION DE L'AGENT

    agent = CVAgent()

    # 5. ANALYSE DU FICHIER PDF

    print("\nANALYSE DU CV :")
    print(CV_PATH.name)

    profile = agent.analyze_file(
        filename=CV_PATH.name,
        content=CV_PATH.read_bytes()
    )

    # 6. AFFICHAGE DU PROFIL FINAL

    print("\nPROFIL FINAL :\n")

    print(
        json.dumps(
            profile,
            indent=4,
            ensure_ascii=False
        )
    )


# 7. LANCEMENT DU TEST

if __name__ == "__main__":
    main()