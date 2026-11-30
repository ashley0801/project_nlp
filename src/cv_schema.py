# 1. IMPORTATIONS

import json
from pathlib import Path

from pydantic import BaseModel, Field, ConfigDict, model_validator


# 2. CHARGEMENT DU QUESTIONNAIRE

ROOT_DIR = Path(__file__).resolve().parent.parent

QUESTIONNAIRE_PATH = ROOT_DIR / "data" / "questionnaire.json"

with QUESTIONNAIRE_PATH.open(encoding="utf-8") as file:
    QUESTIONNAIRE = json.load(file)


# 3. CONFIGURATION DU QUESTIONNAIRE

MAX_TOOLS = 6

MAX_EXAMPLE_LENGTH = 1700

MAX_PROJECT_LENGTH = QUESTIONNAIRE["projects"]["maxLength"]

DOMAIN_NAMES = {
    block["id"]: block["name"]
    for block in QUESTIONNAIRE["blocks"]
}

TOOL_USAGES = QUESTIONNAIRE["toolUsages"]

DEFAULT_TOOL_USAGES = QUESTIONNAIRE["defaultToolUsages"]


# 4. GENERATION DU CATALOGUE UNIQUE DES OUTILS

TOOL_CATALOG = {}

for block in QUESTIONNAIRE["blocks"]:

    for original_name in block["tools"]:

        name = original_name.strip()
        tool_id = name.lower()

        if tool_id not in TOOL_CATALOG:

            TOOL_CATALOG[tool_id] = {
                "id": tool_id,
                "name": name,
                "domains": []
            }

        if block["id"] not in TOOL_CATALOG[tool_id]["domains"]:

            TOOL_CATALOG[tool_id]["domains"].append(
                block["id"]
            )


# 5. RECUPERATION DES USAGES D'UN OUTIL

def get_tool_usages(tool_id: str) -> list[str]:

    return TOOL_USAGES.get(
        tool_id,
        DEFAULT_TOOL_USAGES
    )


# 6. CONFIGURATION DES MODELES

class StrictModel(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        strict=True
    )


# 7. INFORMATIONS GENERALES

class GeneralProfile(StrictModel):

    education: str = ""

    field: str = ""

    status: str = ""

    experience: str = ""


# 8. DETAILS D'UN OUTIL

class ToolDetails(StrictModel):

    uses: list[str] = Field(
        default_factory=list
    )

    level: int | None = Field(
        default=None,
        ge=1,
        le=5
    )

    example: str = Field(
        default="",
        max_length=MAX_EXAMPLE_LENGTH
    )


# 9. PREFERENCES PROFESSIONNELLES

class ProfessionalPreferences(StrictModel):

    interests: list[str] = Field(
        default_factory=list
    )

    work_environment: str = ""

    career_goals: str = Field(
        default="",
        max_length=3000
    )

    learning_goals: str = Field(
        default="",
        max_length=3000
    )


# 10. VALIDATION DES OPTIONS

def validate_option(value, options, field_name):

    if value != "" and value not in options:

        raise ValueError(
            f"{field_name} : valeur non autorisée : {value}"
        )


def validate_options(values, options, field_name):

    for value in values:

        if value == "":

            raise ValueError(
                f"{field_name} : valeur vide interdite."
            )

        validate_option(
            value,
            options,
            field_name
        )

    if len(values) != len(set(values)):

        raise ValueError(
            f"{field_name} : réponses dupliquées."
        )


# 11. PROFIL UTILISATEUR COMPLET

class UserProfile(StrictModel):

    general: GeneralProfile = Field(
        default_factory=GeneralProfile
    )

    interests: list[str] = Field(
        default_factory=list
    )

    selectedToolIds: list[str] = Field(
        default_factory=list,
        max_length=MAX_TOOLS
    )

    toolDetails: dict[str, ToolDetails] = Field(
        default_factory=dict,
        max_length=MAX_TOOLS
    )

    projects: str = Field(
        default="",
        max_length=MAX_PROJECT_LENGTH
    )

    preferences: ProfessionalPreferences = Field(
        default_factory=ProfessionalPreferences
    )

    # 11.1. VALIDATION DES INFORMATIONS GENERALES

    @model_validator(mode="after")
    def validate_general(self):

        for question in QUESTIONNAIRE["general"]:

            value = getattr(
                self.general,
                question["id"]
            )

            validate_option(
                value,
                question["options"],
                question["id"]
            )

        return self

    # 11.2. VALIDATION DES DOMAINES D'INTERET

    @model_validator(mode="after")
    def validate_interests(self):

        validate_options(
            self.interests,
            DOMAIN_NAMES.keys(),
            "interests"
        )

        return self

    # 11.3. VALIDATION DES OUTILS SELECTIONNES

    @model_validator(mode="after")
    def validate_selected_tools(self):

        validate_options(
            self.selectedToolIds,
            TOOL_CATALOG.keys(),
            "selectedToolIds"
        )

        return self

    # 11.4. VALIDATION DES DETAILS DES OUTILS

    @model_validator(mode="after")
    def validate_tool_details(self):

        for tool_id, details in self.toolDetails.items():

            if tool_id not in TOOL_CATALOG:

                raise ValueError(
                    f"toolDetails : outil inconnu : {tool_id}"
                )

            if tool_id not in self.selectedToolIds:

                raise ValueError(
                    f"toolDetails : outil non sélectionné : {tool_id}"
                )

            allowed_usages = get_tool_usages(tool_id)

            validate_options(
                details.uses,
                allowed_usages,
                f"toolDetails.{tool_id}.uses"
            )

        return self

    # 11.5. VALIDATION DES PREFERENCES PROFESSIONNELLES

    @model_validator(mode="after")
    def validate_preferences(self):

        for question in QUESTIONNAIRE["preferences"]:

            value = getattr(
                self.preferences,
                question["id"]
            )

            if question["type"] == "multiple":

                validate_options(
                    value,
                    question["options"],
                    f'preferences.{question["id"]}'
                )

            elif question["type"] == "single":

                validate_option(
                    value,
                    question["options"],
                    f'preferences.{question["id"]}'
                )

        return self

    # 11.6. VALIDATION DE LA COHERENCE DES INTERETS

    @model_validator(mode="after")
    def validate_interests_consistency(self):

        expected_interests = {
            DOMAIN_NAMES[domain_id]
            for domain_id in self.interests
        }

        actual_interests = set(
            self.preferences.interests
        )

        if expected_interests != actual_interests:

            raise ValueError(
                "Les domaines d'intérêt doivent être cohérents "
                "avec preferences.interests."
            )

        return self


# 12. INITIALISATION D'UN PROFIL VIDE

def create_empty_profile() -> dict:

    return UserProfile().model_dump()


# 13. VALIDATION D'UN PROFIL GENERE

def validate_profile(profile: dict) -> dict:

    validated_profile = UserProfile.model_validate(profile)

    return validated_profile.model_dump()