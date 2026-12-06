import os
import json
from pathlib import Path

from dotenv import load_dotenv

from langchain.agents import create_agent
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from langgraph.errors import GraphRecursionError

from src.cv_tools import CVTools
from src.cv_parser import parse_cv
from src.cv_prompt import SYSTEM_PROMPT


ROOT_DIR = Path(__file__).resolve().parent.parent

load_dotenv(ROOT_DIR / ".env")

MAX_ITERATIONS = 12

MAX_RETRIES = 4


# CONVERSION DU PROFIL JSON

def parse_profile_json(profile_json: str) -> dict:

    profile = json.loads(profile_json)

    if not isinstance(profile, dict):

        raise ValueError(
            "Le profil doit être un objet JSON."
        )

    return profile


# DECLARATION DES OUTILS LANGCHAIN

def create_langchain_tools(cv_tools: CVTools):

    @tool
    def get_cv_text() -> dict:
        """Récupère le texte du CV."""

        return cv_tools.get_cv_text()

    @tool
    def load_questionnaire() -> dict:
        """Récupère les questions, domaines, outils, usages et options autorisées."""

        return cv_tools.load_questionnaire()

    @tool
    def get_empty_profile() -> dict:
        """Récupère la structure du profil utilisateur vide."""

        return cv_tools.get_empty_profile()

    @tool
    def validate_profile(profile_json: str) -> dict:
        """Vérifie le profil utilisateur complet transmis sous forme de chaîne JSON."""

        try:

            profile = parse_profile_json(profile_json)

        except (ValueError, TypeError):

            return {
                "valid": False,
                "errors": [
                    "Le profil JSON est invalide."
                ]
            }

        return cv_tools.validate_profile(profile)

    @tool
    def submit_profile(profile_json: str) -> dict:
        """Soumet le profil utilisateur complet en JSON après validation."""

        try:

            profile = parse_profile_json(profile_json)

        except (ValueError, TypeError):

            return {
                "success": False,
                "errors": [
                    "Le profil JSON est invalide."
                ]
            }

        return cv_tools.submit_profile(profile)

    return [
        get_cv_text,
        load_questionnaire,
        get_empty_profile,
        validate_profile,
        submit_profile
    ]


# INITIALISATION DE L'AGENT

class CVAgent:

    def __init__(self):

        self.model = os.environ["GEMINI_MODEL"]

        self.llm = ChatGoogleGenerativeAI(
            model=self.model,
            google_api_key=os.environ["GEMINI_API_KEY"],
            temperature=0.1,
            max_retries=MAX_RETRIES
        )

    # CREATION DE L'AGENT LANGCHAIN

    def build_agent(self, cv_tools: CVTools):

        tools = create_langchain_tools(cv_tools)

        return create_agent(
            model=self.llm,
            tools=tools,
            system_prompt=SYSTEM_PROMPT
        )

    # ANALYSE DU TEXTE DU CV

    def analyze_text(self, cv_text: str) -> dict:

        cv_tools = CVTools(cv_text)

        agent = self.build_agent(cv_tools)

        # 7.1. INITIALISATION DES MESSAGES

        messages = [

            HumanMessage(
                content=(
                    "Analyse le CV disponible et préremplis "
                    "le questionnaire Career Match. "
                    "Respecte la structure du profil utilisateur "
                    "et renseigne tous les outils autorisés "
                    "identifiés, leurs usages, les niveaux "
                    "explicitement indiqués, les exemples, "
                    "les projets et les aspirations professionnelles. "
                    "Laisse les informations inconnues vides "
                    "ou nulles. "
                    "Termine en appelant submit_profile."
                )
            )
        ]

        # EXECUTION DE L'AGENT

        try:

            for update in agent.stream(
                {"messages": messages},
                config={
                    "recursion_limit": MAX_ITERATIONS * 2 + 5
                },
                stream_mode="updates"
            ):

                for node_name, node_data in update.items():

                    if not isinstance(node_data, dict):

                        continue

                    for message in node_data.get("messages", []):

                        for call in getattr(
                            message,
                            "tool_calls",
                            []
                        ):

                            print(
                                f"Outil appelé : {call['name']}"
                            )

                final_profile = cv_tools.get_final_profile()

                if final_profile is not None:

                    print("Profil final validé.")

                    return final_profile

        except GraphRecursionError as exc:

            raise RuntimeError(
                "L'agent a atteint sa limite d'exécution "
                "sans soumettre de profil valide."
            ) from exc

        # VERIFICATION DU PROFIL FINAL

        final_profile = cv_tools.get_final_profile()

        if final_profile is None:

            raise RuntimeError(
                "L'agent n'a pas soumis de profil valide."
            )

        return final_profile

    #  ANALYSE D'UN FICHIER CV

    def analyze_file(
        self,
        filename: str,
        content: bytes
    ) -> dict:

        parsed_cv = parse_cv(
            filename=filename,
            content=content
        )

        return self.analyze_text(
            parsed_cv["text"]
        )
