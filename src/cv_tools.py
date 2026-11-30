# 1. IMPORTATIONS

from copy import deepcopy

from pydantic import ValidationError

from src.cv_schema import (
    QUESTIONNAIRE,
    create_empty_profile,
    validate_profile as validate_user_profile
)


# 2. INITIALISATION DES OUTILS DE L'AGENT

class CVTools:

    def __init__(self, cv_text: str):

        if not cv_text.strip():
            raise ValueError("Le texte du CV est vide.")

        self.cv_text = cv_text
        self.final_profile = None


    # 3. RECUPERATION DU TEXTE DU CV

    def get_cv_text(self) -> dict:
        """
        Récupère le texte du CV à analyser.

        Utiliser uniquement les informations présentes
        dans ce texte pour compléter le questionnaire.
        """

        return {
            "text": self.cv_text
        }


    # 4. CHARGEMENT DU QUESTIONNAIRE

    def load_questionnaire(self) -> dict:
        """
        Récupère les questions, les domaines de compétences
        et toutes les options de réponses autorisées.
        """

        return deepcopy(QUESTIONNAIRE)


    # 5. RECUPERATION D'UN PROFIL VIDE

    def get_empty_profile(self) -> dict:
        """
        Récupère la structure exacte du profil utilisateur.

        Les informations non présentes dans le CV doivent
        rester vides ou nulles.
        """

        return create_empty_profile()


    # 6. VALIDATION DU PROFIL

    def validate_profile(self, profile: dict) -> dict:
        """
        Vérifie la structure et les valeurs du profil proposé.

        Retourne les erreurs à corriger si le profil
        ne respecte pas le questionnaire.

        Args:
            profile: Profil utilisateur proposé par l'agent.
        """

        try:

            validated_profile = validate_user_profile(profile)

            return {
                "valid": True,
                "profile": validated_profile,
                "errors": []
            }

        except ValidationError as error:

            errors = []

            for item in error.errors():

                location = ".".join(
                    str(part) for part in item["loc"]
                )

                errors.append({
                    "field": location or "profile",
                    "message": item["msg"]
                })

            return {
                "valid": False,
                "errors": errors
            }


    # 7. SOUMISSION DU PROFIL FINAL

    def submit_profile(self, profile: dict) -> dict:
        """
        Soumet le profil final après validation technique.

        Le profil sera ensuite présenté à l'utilisateur
        pour vérification avant toute recommandation.

        Args:
            profile: Profil utilisateur final proposé.
        """

        validation = self.validate_profile(profile)

        if not validation["valid"]:

            return {
                "success": False,
                "errors": validation["errors"]
            }

        self.final_profile = validation["profile"]

        return {
            "success": True,
            "message": "Profil validé et prêt à être vérifié."
        }


    # 8. RECUPERATION DU PROFIL FINAL

    def get_final_profile(self) -> dict | None:

        return deepcopy(self.final_profile)


    # 9. OUTILS ACCESSIBLES AU LLM

    def get_tools(self) -> list:

        return [
            self.get_cv_text,
            self.load_questionnaire,
            self.get_empty_profile,
            self.validate_profile,
            self.submit_profile
        ]