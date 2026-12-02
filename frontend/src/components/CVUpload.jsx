// 1. IMPORTATIONS

import { useRef, useState } from "react";
import { motion } from "framer-motion";

import {
  UploadCloud,
  FileText,
  X,
  Sparkles,
  Loader2,
  AlertCircle,
  ArrowRight,
  ArrowLeft
} from "lucide-react";


// 2. CONFIGURATION

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_EXTENSIONS = [".pdf", ".docx"];


// 3. COMPOSANT D'IMPORTATION DU CV

export default function CVUpload({ onSuccess, onBack }) {

  // 4. ETATS DU COMPOSANT

  const [file, setFile] = useState(null);

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState("");

  const [dragging, setDragging] = useState(false);

  const inputRef = useRef(null);


  // 5. VALIDATION DU FICHIER

  function selectFile(selectedFile) {

    if (!selectedFile || loading) return;

    setError("");

    const extension = selectedFile.name
      .slice(selectedFile.name.lastIndexOf("."))
      .toLowerCase();

    if (!ALLOWED_EXTENSIONS.includes(extension)) {

      setError("Veuillez sélectionner un fichier PDF ou DOCX.");

      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {

      setError("Le fichier ne doit pas dépasser 10 Mo.");

      return;
    }

    if (selectedFile.size === 0) {

      setError("Le fichier sélectionné est vide.");

      return;
    }

    setFile(selectedFile);
  }


  // 6. SELECTION DU FICHIER

  function handleFileChange(event) {

    selectFile(event.target.files?.[0]);

    event.target.value = "";
  }


  // 7. GESTION DU GLISSER-DEPOSER

  function handleDragOver(event) {

    event.preventDefault();

    if (!loading) setDragging(true);
  }

  function handleDragLeave(event) {

    event.preventDefault();

    setDragging(false);
  }

  function handleDrop(event) {

    event.preventDefault();

    setDragging(false);

    selectFile(event.dataTransfer.files?.[0]);
  }


  // 8. SUPPRESSION DU FICHIER

  function removeFile() {

    setFile(null);

    setError("");

    if (inputRef.current) {

      inputRef.current.value = "";
    }
  }


  // 9. ENVOI DU CV A FASTAPI

  async function analyzeCV() {

    if (!file || loading) return;

    setLoading(true);

    setError("");

    try {

      const formData = new FormData();

      formData.append("file", file);

      const response = await fetch("/api/parse-cv", {

        method: "POST",

        body: formData

      });

      const data = await response.json();

      if (!response.ok) {

        throw new Error(
          typeof data.detail === "string"
            ? data.detail
            : "Impossible d'analyser le CV."
        );
      }

      if (!data.success || !data.profile) {

        throw new Error(
          "Aucun profil valide n'a été retourné."
        );
      }

      onSuccess(data.profile);

    } catch (err) {

      setError(
        err.message || "Une erreur est survenue."
      );

    } finally {

      setLoading(false);
    }
  }


  // 10. FORMATAGE DE LA TAILLE DU FICHIER

  function formatFileSize(size) {

    if (size < 1024 * 1024) {

      return `${(size / 1024).toFixed(1)} Ko`;
    }

    return `${(size / (1024 * 1024)).toFixed(2)} Mo`;
  }


  // 11. INTERFACE DU COMPOSANT

  return (

    <motion.div
      className="cv-upload-container"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >

      {/* 12. BOUTON DE RETOUR */}

      <button
        type="button"
        className="cv-back-button"
        onClick={onBack}
        disabled={loading}
      >
        <ArrowLeft size={18} />
        Retour
      </button>


      {/* 13. EN-TETE */}

      <div className="cv-upload-header">

        <div className="cv-upload-icon">
          <Sparkles size={30} />
        </div>

        <span className="cv-ai-label">
          ASSISTANT INTELLIGENT
        </span>

        <h1>Importez votre CV</h1>

        <p>
          Notre intelligence artificielle analyse votre
          parcours et préremplit votre questionnaire
          de compétences.
        </p>

      </div>


      {/* 14. CHAMP DE SELECTION DU FICHIER */}

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx"
        onChange={handleFileChange}
        disabled={loading}
        hidden
      />


      {/* 15. ZONE DE GLISSER-DEPOSER */}

      {!file && (

        <button
          type="button"
          className={`cv-dropzone ${dragging ? "dragging" : ""}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          disabled={loading}
        >

          <UploadCloud size={42} />

          <h3>Glissez-déposez votre CV ici</h3>

          <p>ou cliquez pour parcourir vos fichiers</p>

          <span className="cv-file-formats">
            PDF ou DOCX · Maximum 10 Mo
          </span>

        </button>

      )}


      {/* 16. APERCU DU FICHIER SELECTIONNE */}

      {file && (

        <div className="cv-selected-file">

          <div className="cv-file-icon">
            <FileText size={28} />
          </div>

          <div className="cv-file-info">

            <strong>{file.name}</strong>

            <span>{formatFileSize(file.size)}</span>

          </div>

          <button
            type="button"
            className="cv-remove-file"
            onClick={removeFile}
            disabled={loading}
            aria-label="Supprimer le fichier"
          >
            <X size={20} />
          </button>

        </div>

      )}


      {/* 17. AFFICHAGE DES ERREURS */}

      {error && (

        <div className="cv-error" role="alert">

          <AlertCircle size={20} />

          <span>{error}</span>

        </div>

      )}


      {/* 18. ANIMATION DE CHARGEMENT */}

      {loading && (

        <div className="cv-loading" role="status">

          <Loader2
            size={32}
            className="cv-spinner"
          />

          <h3>Analyse intelligente en cours...</h3>

          <p>
            Notre agent IA identifie vos expériences
            et vos compétences.
          </p>

          <div className="cv-progress-track">

            <div className="cv-progress-animation" />

          </div>

        </div>

      )}


      {/* 19. INFORMATION UTILISATEUR */}

      <div className="cv-information">

        <Sparkles size={20} />

        <p>
          Le texte de votre CV est transmis à Gemini
          pour son analyse. Vous pourrez ensuite vérifier,
          compléter et modifier toutes les informations
          détectées avant de lancer les recommandations.
        </p>

      </div>


      {/* 20. BOUTON D'ANALYSE */}

      <button
        type="button"
        className="cv-analyze-button"
        onClick={analyzeCV}
        disabled={!file || loading}
      >

        {loading ? (

          <>
            <Loader2
              size={20}
              className="cv-spinner"
            />
            Analyse en cours...
          </>

        ) : (

          <>
            <Sparkles size={20} />
            Analyser mon CV
            <ArrowRight size={20} />
          </>

        )}

      </button>

    </motion.div>

  );
}