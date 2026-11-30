import streamlit as st
from src.nlp_visual import analyse_with_progress, show_recommendations

st.set_page_config(page_title="ESCO | Exploration de profil", page_icon="🔎", layout="centered")
st.title("Votre profil, autrement")
st.caption("Analyse sémantique · SBERT × ESCO")
st.write("Décrivez vos expériences pour découvrir les métiers les plus proches de vos compétences.")
with st.form("profile"):
    text = st.text_area("Votre expérience", value="Je nettoie des données avec Python et SQL. Je réalise des analyses statistiques.", height=130)
    submitted = st.form_submit_button("Analyser mon profil", type="primary")
if submitted:
    st.session_state.pop("nlp_results", None)
    if not text.strip():
        st.warning("Veuillez décrire une expérience.")
    else:
        try:
            st.session_state["nlp_results"] = analyse_with_progress([text])
        except Exception as exc:
            st.error(f"Impossible de terminer l’analyse : {exc}")
if "nlp_results" in st.session_state:
    show_recommendations(st.session_state["nlp_results"])
