"""Composant Streamlit réutilisable, sans dépendance au questionnaire."""
import time
import pandas as pd
import streamlit as st
from src.recommender import recommend_jobs

STEPS = ["Préparation du profil", "Chargement du modèle et d’ESCO", "Encodage SBERT", "Similarité cosinus", "Scoring et classement", "Explications"]


def analyse_with_progress(responses, top_k=3):
    """Lance le vrai moteur ; aucun délai artificiel."""
    start = time.perf_counter()
    with st.status("Analyse de votre profil", expanded=True) as status:
        bar = st.progress(0.0, text="Initialisation")
        timeline = st.empty()
        def update(step, message):
            bar.progress(min((step - 1) / 6, 1.0), text=message)
            with timeline.container():
                for i, label in enumerate(STEPS, 1):
                    marker = "✓" if i < step else "◉" if i == step else "○"
                    st.markdown(f"{marker}  {label}")
        try:
            results = recommend_jobs(responses, top_k=top_k, progress=update)
        except Exception:
            status.update(label="Analyse interrompue", state="error", expanded=True)
            raise
        elapsed = time.perf_counter() - start
        status.update(label=f"Analyse terminée · {elapsed:.2f} s", state="complete", expanded=False)
    return results


def show_recommendations(results):
    st.subheader("Vos métiers les plus proches")
    if not results:
        st.info("Aucune correspondance suffisamment documentée. Ajoutez des exemples de compétences ou d’expériences.")
        return
    st.caption("Scores de couverture sémantique, et non probabilités d’aptitude.")
    chart = pd.DataFrame({"Métier": [r['job'] for r in results], "Couverture (%)": [r['score'] for r in results]}).set_index("Métier")
    st.bar_chart(chart)
    for r in results:
        with st.container(border=True):
            st.markdown(f"**{r['rank']}. {r['job']}**")
            st.metric("Couverture sémantique", f"{r['score']:.2f} %")
            st.progress(min(max(r['score']/100, 0), 1))
            left, right = st.columns(2)
            with left:
                st.markdown("**Correspondances principales**")
                for skill in r['strengths']:
                    st.write("✓", skill)
            with right:
                st.markdown("**Compétences à documenter**")
                for skill in r['gaps']:
                    st.write("○", skill)
            with st.expander("Comprendre le résultat"):
                for block, value in sorted(r['block_scores'].items(), key=lambda item: -item[1]):
                    st.caption(f"{block} · {value:.2f} %")
                    st.progress(min(max(value/100, 0), 1))
                for item in r['evidence']:
                    st.write(item['skill_name'], f"(cosinus : {item['similarity']:.3f})")
                    st.caption(item['matched_response'])
