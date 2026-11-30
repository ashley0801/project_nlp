# 1. IMPORTATIONS

from copy import deepcopy

from pydantic import ValidationError

from src.cv_schema import (
    QUESTIONNAIRE,
    TOOL_CATALOG,
    MAX_TOOLS,
    MAX_EXAMPLE_LENGTH,
    MAX_PROJECT_LENGTH,
    get_tool_usages,
    create_empty_profile,
    validate_profile as validate_user_profile
)


# 2. INITIALISATION DES OUTILS DE L'AGENT

class CVTools:

    def __init__(self, cv_text: str):

        if not cv_text.strip():

            raise ValueError(
                "Le texte du CV est vide."
            )

        self.cv_text = cv_text

        self.final_profile = None


    # 3. RECUPERATION DU TEXTE DU CV

    def get_cv_text(self) -> dict:

        return {
            "text": self.cv_text
        }


    # 4. CHARGEMENT DU QUESTIONNAIRE

    def load_questionnaire(self) -> dict:

        questionnaire = deepcopy(QUESTIONNAIRE)

        questionnaire["toolCatalog"] = [

            {
                "id": tool["id"],
                "name": tool["name"],
                "domains": deepcopy(tool["domains"]),
                "uses": deepcopy(
                    get_tool_usages(tool["id"])
                )
            }

            for tool in TOOL_CATALOG.values()
        ]

        questionnaire["constraints"] = {
            "maxTools": MAX_TOOLS,
            "maxExampleLength": MAX_EXAMPLE_LENGTH,
            "maxProjectLength": MAX_PROJECT_LENGTH
        }

        return questionnaire


    # 5. RECUPERATION D'UN PROFIL VIDE

    def get_empty_profile(self) -> dict:

        return create_empty_profile()


    # 6. VALIDATION DU PROFIL

    def validate_profile(self, profile: dict) -> dict:

        try:

            validated_profile = validate_user_profile(
                profile
            )

            return {
                "valid": True,
                "profile": validated_profile,
                "errors": []
            }

        except ValidationError as error:

            errors = []

            for item in error.errors():

                location = ".".join(
                    str(part)
                    for part in item["loc"]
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