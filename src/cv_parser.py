# 1. IMPORTATIONS

import re
import unicodedata
from io import BytesIO
from pathlib import Path

import pymupdf
from docx import Document


# 2. CONFIGURATION

SUPPORTED_EXTENSIONS = {".pdf", ".docx"}

MAX_FILE_SIZE = 10 * 1024 * 1024

MAX_PAGES = 30


# 3. VALIDATION DU FICHIER

def validate_file(filename: str, content: bytes) -> str:

    extension = Path(filename).suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            "Format non pris en charge. Importez un CV PDF ou DOCX."
        )

    if not content:
        raise ValueError("Le fichier est vide.")

    if len(content) > MAX_FILE_SIZE:
        raise ValueError(
            "Le fichier ne doit pas dépasser 10 Mo."
        )

    return extension


# 4. EXTRACTION DU TEXTE PDF

def extract_pdf_text(content: bytes) -> str:

    pages = []

    with pymupdf.open(
        stream=content,
        filetype="pdf"
    ) as document:

        if document.needs_pass:
            raise ValueError(
                "Le fichier PDF est protégé par un mot de passe."
            )

        if len(document) > MAX_PAGES:
            raise ValueError(
                "Le fichier PDF ne doit pas dépasser 30 pages."
            )

        for page in document:

            text = page.get_text(
                "text",
                sort=True
            )

            if text.strip():
                pages.append(text)

    return "\n\n".join(pages)


# 5. EXTRACTION DU TEXTE DOCX

def extract_docx_text(content: bytes) -> str:

    document = Document(BytesIO(content))

    elements = []

    for paragraph in document.paragraphs:

        text = paragraph.text.strip()

        if text:
            elements.append(text)

    for table in document.tables:

        for row in table.rows:

            cells = [
                cell.text.strip()
                for cell in row.cells
                if cell.text.strip()
            ]

            if cells:
                elements.append(" | ".join(cells))

    return "\n".join(elements)


# 6. NETTOYAGE DU TEXTE

def clean_text(text: str) -> str:

    text = unicodedata.normalize("NFKC", text)

    text = text.replace("\r\n", "\n")
    text = text.replace("\r", "\n")
    text = text.replace("\u00a0", " ")
    text = text.replace("\u200b", "")
    text = text.replace("\u00ad", "")

    text = re.sub(r"[ \t]+", " ", text)

    text = re.sub(r" *\n *", "\n", text)

    text = re.sub(r"\n{3,}", "\n\n", text)

    return text.strip()


# 7. ANALYSE DU FICHIER CV

def parse_cv(filename: str, content: bytes) -> dict:

    extension = validate_file(filename, content)

    try:

        if extension == ".pdf":
            raw_text = extract_pdf_text(content)

        else:
            raw_text = extract_docx_text(content)

    except ValueError:
        raise

    except Exception as exc:
        raise ValueError(
            "Impossible de lire le fichier CV."
        ) from exc

    text = clean_text(raw_text)

    if not text:
        raise ValueError(
            "Aucun texte détecté. Le CV est peut-être un document scanné."
        )

    return {
        "filename": filename,
        "format": extension[1:],
        "text": text,
        "character_count": len(text),
        "word_count": len(text.split()),
        "line_count": len(text.splitlines())
    }


# 8. LECTURE D'UN CV LOCAL POUR LES TESTS

def parse_cv_file(file_path: str) -> dict:

    path = Path(file_path)

    if not path.is_file():
        raise FileNotFoundError(
            f"Fichier introuvable : {file_path}"
        )

    if path.stat().st_size > MAX_FILE_SIZE:
        raise ValueError(
            "Le fichier ne doit pas dépasser 10 Mo."
        )

    return parse_cv(
        filename=path.name,
        content=path.read_bytes()
    )