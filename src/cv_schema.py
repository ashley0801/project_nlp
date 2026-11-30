# 1. IMPORTATIONS

import json
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, ConfigDict, model_validator


# 2. CHARGEMENT DU QUESTIONNAIRE

ROOT_DIR = Path(__file__).resolve().parent.parent

QUESTIONNAIRE_PATH = ROOT_DIR / "data" / "questionnaire.json"

with QUESTIONNAIRE_PATH.open(encoding="utf-8") as file:
    QUESTIONNAIRE = json.load(file)


# 3. CONFIGURATION DES MODELES

class StrictModel(BaseModel):

    model_config = ConfigDict(
        extra="forbid",
        strict=True
    )


# 4. INFORMATIONS GENERALES

class GeneralProfile(StrictModel):

    education: str = ""
    field: str = ""
    status: str = ""
    experience: str = ""


# 5. BLOC DE COMPETENCES

class CompetencyBlock(StrictModel):

    level: Literal[1, 2, 3, 4, 5] | None = None

    tools: list[str] = Field(default_factory=list)

    activities: list[str] = Field(default_factory=list)

    contexts: list[str] = Field(default_factory=list)

    guidedAnswer: Literal["Oui", "Non", ""] = ""

    text: str = Field(default="", max_length=3000)


# 6. PREFERENCES PROFESSIONNELLES

class ProfessionalPreferences(StrictModel):

    interests: list[str] = Field(default_factory=list)

    work_environment: str = ""

    career_goals: str = Field(default="", max_length=3000)

    learning_goals: str = Field(default="", max_length=3000)


# 7. VALIDATION DES OPTIONS

def validate_option(value, options, field_name):

    if value != "" and value not in options:
        raise ValueError(
            f"{field_name} : valeur non autorisée : {value}"
        )


def validate_options(values, options, field_name):

    for value in values:
        validate_option(value, options, field_name)

        if value == "":
            raise ValueError(
                f"{field_name} : valeur vide interdite."
            )

    if len(values) != len(set(values)):
        raise ValueError(
            f"{field_name} : réponses dupliquées."
        )


# 8. PROFIL UTILISATEUR COMPLET

class UserProfile(StrictModel):

    general: GeneralProfile = Field(
        default_factory=GeneralProfile
    )

    blocks: list[CompetencyBlock] = Field(
        default_factory=lambda: [
            CompetencyBlock()
            for _ in QUESTIONNAIRE["blocks"]
        ],
        min_length=len(QUESTIONNAIRE["blocks"]),
        max_length=len(QUESTIONNAIRE["blocks"])
    )

    preferences: ProfessionalPreferences = Field(
        default_factory=ProfessionalPreferences
    )

    # 8.1. VALIDATION DES INFORMATIONS GENERALES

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

    # 8.2. VALIDATION DES BLOCS DE COMPETENCES

    @model_validator(mode="after")
    def validate_blocks(self):

        for block, question in zip(
            self.blocks,
            QUESTIONNAIRE["blocks"]
        ):

            validate_options(
                block.tools,
                question["tools"],
                f'{question["id"]}.tools'
            )

            validate_options(
                block.activities,
                question["activities"],
                f'{question["id"]}.activities'
            )

            validate_options(
                block.contexts,
                QUESTIONNAIRE["experienceContexts"],
                f'{question["id"]}.contexts'
            )

            validate_option(
                block.guidedAnswer,
                QUESTIONNAIRE["guidedOptions"],
                f'{question["id"]}.guidedAnswer'
            )

            if block.level == 1 and (
                block.tools
                or block.activities
                or block.guidedAnswer == "Oui"
                or block.text.strip()
            ):
                raise ValueError(
                    f'{question["name"]} : '
                    "niveau incompatible avec les "
                    "compétences déclarées."
                )

        return self

    # 8.3. VALIDATION DES PREFERENCES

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
                    question["id"]
                )

            elif question["type"] == "single":

                validate_option(
                    value,
                    question["options"],
                    question["id"]
                )

        return self


# 9. INITIALISATION D'UN PROFIL VIDE

def create_empty_profile() -> dict:

    return UserProfile().model_dump()


# 10. VALIDATION D'UN PROFIL GENERE

def validate_profile(profile: dict) -> dict:

    validated_profile = UserProfile.model_validate(profile)

    return validated_profile.model_dump()