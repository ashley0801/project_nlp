# 1. IMPORTATIONS

from src.cv_tools import CVTools


# 2. SIMULATION D'UN CV

cv_text = """
Étudiant en Data Science et Intelligence Artificielle.

Compétences : Python, SQL, Pandas et Power BI.

Réalisation de tableaux de bord et analyse de données
dans le cadre d'un stage.
"""


# 3. INITIALISATION DES OUTILS

tools = CVTools(cv_text)


# 4. TEST DE RECUPERATION DU CV

print("\nTEST 1 - Texte du CV")

print(tools.get_cv_text())


# 5. TEST DU QUESTIONNAIRE

print("\nTEST 2 - Nombre de domaines")

questionnaire = tools.load_questionnaire()

print(len(questionnaire["blocks"]))


# 6. TEST DU PROFIL VIDE

print("\nTEST 3 - Profil vide")

profile = tools.get_empty_profile()

print(profile)


# 7. TEST D'UN PROFIL VALIDE

print("\nTEST 4 - Validation correcte")

profile["blocks"][0]["tools"] = [
    "Python",
    "Pandas",
    "Power BI"
]

print(tools.validate_profile(profile)["valid"])


# 8. TEST D'UN PROFIL INVALIDE

print("\nTEST 5 - Validation incorrecte")

profile["blocks"][0]["tools"].append("Photoshop")

print(tools.validate_profile(profile))


# 9. TEST DE SOUMISSION DU PROFIL

print("\nTEST 6 - Soumission finale")

profile["blocks"][0]["tools"].remove("Photoshop")

print(tools.submit_profile(profile))


# 10. TEST DES OUTILS DISPONIBLES

print("\nTEST 7 - Outils de l'agent")

for tool in tools.get_tools():

    print(tool.__name__)