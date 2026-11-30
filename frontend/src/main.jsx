// 1. IMPORTATIONS

import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { motion, AnimatePresence } from 'framer-motion';
import * as I from 'lucide-react';

import {
    RadarChart,
    Radar,
    PolarGrid,
    PolarAngleAxis,
    PolarRadiusAxis,
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip
} from 'recharts';

import {
    blocks,
    general,
    levels,
    experienceContexts,
    guidedOptions,
    preferences
} from './questions';

import CVUpload from './components/CVUpload';

import './style.css';


// 2. COMPOSANT ICONE

const Icon = ({ name, ...props }) => {
    const Component = I[name] || I.Sparkles;

    return <Component {...props} />;
};


// 3. INITIALISATION DES REPONSES

const initialProfile = () => ({
    general: {},

    blocks: blocks.map(() => ({
        level: null,
        tools: [],
        activities: [],
        contexts: [],
        guidedAnswer: '',
        text: ''
    })),

    preferences: {
        interests: [],
        work_environment: '',
        career_goals: '',
        learning_goals: ''
    }
});


// 4. ETAPES DU QUESTIONNAIRE

const labels = [
    'Informations générales',
    ...blocks.map(block => block.name),
    'Préférences',
    'Récapitulatif',
    'Résultats'
];

const TOTAL_STEPS = labels.length;
const PREFERENCES_STEP = blocks.length + 1;
const SUMMARY_STEP = blocks.length + 2;
const RESULTS_STEP = blocks.length + 3;

const HOME_STEP = -1;
const CV_UPLOAD_STEP = -2;


// 5. COMPOSANT DE SELECTION MULTIPLE

function MultipleSelection({ options, selected, onChange }) {
    return (
        <div className="chips">

            {options.map(option => {
                const isSelected = selected.includes(option);

                return (
                    <button
                        type="button"
                        key={option}
                        aria-pressed={isSelected}
                        className={`chip ${isSelected ? 'chosen' : ''}`}
                        onClick={() =>
                            onChange(
                                isSelected
                                    ? selected.filter(item => item !== option)
                                    : [...selected, option]
                            )
                        }
                    >
                        {isSelected ? (
                            <I.Check size={16} />
                        ) : (
                            <I.Plus size={16} />
                        )}

                        {option}
                    </button>
                );
            })}

        </div>
    );
}


// 6. COMPOSANT DE SELECTION SIMPLE

function SingleSelection({ options, selected, onChange }) {
    return (
        <div className="chips">

            {options.map(option => (
                <button
                    type="button"
                    key={option}
                    aria-pressed={selected === option}
                    className={`chip ${selected === option ? 'chosen' : ''}`}
                    onClick={() =>
                        onChange(selected === option ? '' : option)
                    }
                >
                    {option}
                </button>
            ))}

        </div>
    );
}


// 7. COMPOSANT PRINCIPAL

function App() {

    // 7.1. ETATS DE L'APPLICATION

    const [step, setStep] = useState(HOME_STEP);
    const [profile, setProfile] = useState(initialProfile);
    const [results, setResults] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [selected, setSelected] = useState(0);
    const [cvImported, setCvImported] = useState(false);


    // 7.2. NAVIGATION ENTRE LES ETAPES

    const goToStep = nextStep => {
        setError('');
        setStep(nextStep);

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    };


    // 7.3. RECEPTION DU PROFIL GENERE PAR L'AGENT

    const handleCVSuccess = importedProfile => {

        setProfile(importedProfile);

        setResults([]);

        setSelected(0);

        setError('');

        setCvImported(true);

        goToStep(0);
    };


    // 7.4. MISE A JOUR DES INFORMATIONS GENERALES

    const updateGeneral = (key, value) => {
        setProfile(previousProfile => ({
            ...previousProfile,

            general: {
                ...previousProfile.general,
                [key]: value
            }
        }));
    };


    // 7.5. MISE A JOUR DES BLOCS DE COMPETENCES

    const updateBlock = (index, changes) => {
        setProfile(previousProfile => ({
            ...previousProfile,

            blocks: previousProfile.blocks.map(
                (block, blockIndex) =>
                    blockIndex === index
                        ? { ...block, ...changes }
                        : block
            )
        }));
    };


    // 7.6. MISE A JOUR DES PREFERENCES

    const updatePreference = (key, value) => {
        setProfile(previousProfile => ({
            ...previousProfile,

            preferences: {
                ...previousProfile.preferences,
                [key]: value
            }
        }));
    };


    // 7.7. PREPARATION DES REPONSES POUR LE NLP

    const prepareResponses = () => {
        const responses = [];

        profile.blocks.forEach((block, index) => {
            const domain = blocks[index].name;

            // Experiences decrites en langage naturel

            const description = block.text.trim();

            if (description) {
                responses.push(description);
            }

            // Activites reellement realisees

            block.activities.forEach(activity => {
                responses.push(
                    `J'ai déjà réalisé cette activité : ${activity}.`
                );
            });

            // Outils reellement utilises

            block.tools.forEach(tool => {
                responses.push(
                    `J'ai déjà utilisé ${tool} dans le domaine suivant : ${domain}.`
                );
            });
        });

        return [...new Set(responses)];
    };


    // 7.8. VALIDATION DES REPONSES

    const validateResponses = () => {
        const responses = prepareResponses();

        if (responses.some(text => text.length > 3000)) {
            return (
                'Chaque réponse doit contenir au maximum ' +
                '3000 caractères.'
            );
        }

        const inconsistentBlock = profile.blocks.findIndex(block =>
            block.level === 1 &&
            (
                block.tools.length > 0 ||
                block.activities.length > 0 ||
                block.guidedAnswer === 'Oui'
            )
        );

        if (inconsistentBlock !== -1) {
            return (
                `Vérifiez vos réponses dans le domaine ` +
                `"${blocks[inconsistentBlock].name}" : ` +
                `vous avez déclaré n'avoir aucune connaissance ` +
                `tout en indiquant des compétences ou des expériences.`
            );
        }

        return '';
    };


    // 7.9. COMMUNICATION AVEC L'API FASTAPI

    async function analyzeProfile() {
        const validationError = validateResponses();

        if (validationError) {
            setError(validationError);
            return;
        }

        const responses = prepareResponses();

        setBusy(true);
        setError('');
        setResults([]);

        try {
            const response = await fetch('/api/recommend', {
                method: 'POST',

                headers: {
                    'Content-Type': 'application/json'
                },

                body: JSON.stringify({
                    responses
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    typeof data.detail === 'string'
                        ? data.detail
                        : 'Impossible de traiter les réponses.'
                );
            }

            setResults(data.results);
            setSelected(0);

            goToStep(RESULTS_STEP);

        } catch (error) {
            setError(error.message);

        } finally {
            setBusy(false);
        }
    }


    // 7.10. REINITIALISATION DU QUESTIONNAIRE

    const resetQuestionnaire = () => {
        setProfile(initialProfile());
        setResults([]);
        setSelected(0);
        setError('');
        setCvImported(false);

        goToStep(0);
    };


    // 7.11. METIER ACTUELLEMENT SELECTIONNE

    const job = results[selected];

    const radarData = job
        ? blocks.map((block, index) => ({
            name: `B${index + 1}`,
            domain: block.name,
            value: job.block_scores[block.name] ?? 0
        }))
        : [];


    // 8. INTERFACE UTILISATEUR

    return (
        <>

            {/* 8.1. BARRE DE NAVIGATION */}

            <header>

                <a
                    className="brand"
                    href="#"
                    onClick={event => {
                        event.preventDefault();

                        if (!busy && step !== CV_UPLOAD_STEP) {
                            goToStep(HOME_STEP);
                        }
                    }}
                >
                    <span className="logo">
                        <I.Fingerprint />
                    </span>

                    career<span>match.</span>
                </a>

                <span className="header-note">
                    Orientation professionnelle · IA
                </span>

                <button
                    className="secondary"
                    disabled={busy || step === CV_UPLOAD_STEP}
                    onClick={() =>
                        goToStep(step < 0 ? 0 : SUMMARY_STEP)
                    }
                >
                    {step < 0 ? 'Commencer' : 'Mes réponses'}

                    <I.ArrowUpRight size={16} />
                </button>

            </header>


            {/* 8.2. ECRAN DE CHARGEMENT */}

            {busy ? (

                <main className="loading">

                    <div className="orb" />

                    <span className="eyebrow">
                        ANALYSE SÉMANTIQUE
                    </span>

                    <h1>
                        Votre avenir prend forme.
                    </h1>

                    <p>
                        Le moteur compare vos expériences et vos
                        compétences au référentiel européen ESCO.
                    </p>

                    <div className="indeterminate" />

                    <p>
                        Le premier chargement peut prendre
                        plusieurs minutes.
                    </p>

                </main>


            /* 8.3. PAGE D'IMPORTATION DU CV */

            ) : step === CV_UPLOAD_STEP ? (

                <main className="cv-page">

                    <CVUpload
                        onSuccess={handleCVSuccess}
                        onBack={() => goToStep(HOME_STEP)}
                    />

                </main>


            /* 8.4. PAGE D'ACCUEIL */

            ) : step === HOME_STEP ? (

                <main className="home">

                    <section className="hero">

                        <div>

                            <span className="eyebrow">
                                <I.Sparkles size={16} />

                                L’orientation augmentée par l’IA
                            </span>

                            <h1>
                                Votre talent.

                                <br />

                                <em>Votre avenir.</em>
                            </h1>

                            <p>
                                Découvrez les métiers informatiques
                                qui correspondent à vos compétences
                                et à vos expériences grâce à une
                                analyse sémantique personnalisée.
                            </p>


                            {/* BOUTONS DE SELECTION DU PARCOURS */}

                            <div className="hero-actions">

                                <button
                                    type="button"
                                    className="primary"
                                    onClick={() => goToStep(0)}
                                >
                                    Découvrir mon potentiel

                                    <I.ArrowRight />
                                </button>

                                <button
                                    type="button"
                                    className="cv-import-button"
                                    onClick={() => goToStep(CV_UPLOAD_STEP)}
                                >
                                    <I.UploadCloud size={20} />

                                    Importer mon CV

                                    <I.ArrowRight size={20} />
                                </button>

                            </div>

                            <small>
                                Gratuit · Référentiel européen ESCO
                            </small>

                        </div>

                        <div className="hero-art">

                            <div className="orbit o1" />
                            <div className="orbit o2" />
                            <div className="orbit o3" />

                            <div className="orb" />

                            <div className="glass">

                                <I.BrainCircuit />

                                <div>

                                    <strong>
                                        Semantic intelligence
                                    </strong>

                                    <small>
                                        Vos compétences,
                                        de nouvelles perspectives.
                                    </small>

                                </div>

                            </div>

                        </div>

                    </section>


                    {/* STATISTIQUES DU PROJET */}

                    <section className="stats">

                        {[
                            ['24', 'Métiers informatiques'],
                            ['619', 'Compétences ESCO'],
                            [String(blocks.length), 'Domaines d’expertise']
                        ].map(([number, title]) => (

                            <article key={title}>

                                <strong>{number}</strong>

                                <span>{title}</span>

                            </article>

                        ))}

                    </section>


                    {/* PRESENTATION DU FONCTIONNEMENT */}

                    <h2>
                        Trois étapes pour explorer votre avenir
                    </h2>

                    <section className="stats">

                        {[
                            [
                                'ClipboardList',
                                'Décrivez votre parcours ou importez votre CV'
                            ],
                            [
                                'BrainCircuit',
                                'Analyse sémantique'
                            ],
                            [
                                'Target',
                                'Explorez vos métiers'
                            ]
                        ].map(([icon, title]) => (

                            <article key={title}>

                                <Icon name={icon} />

                                <h3>{title}</h3>

                            </article>

                        ))}

                    </section>

                </main>


            /* 8.5. ESPACE QUESTIONNAIRE */

            ) : (

                <main className="workspace">

                    {/* BARRE LATERALE DE NAVIGATION */}

                    <aside>

                        <span className="eyebrow">
                            VOTRE PARCOURS
                        </span>

                        <div className="progress">

                            <div
                                style={{
                                    width: `${(step + 1) / TOTAL_STEPS * 100}%`
                                }}
                            />

                        </div>

                        <small>
                            Étape {step + 1} sur {TOTAL_STEPS}
                        </small>

                        {labels.map((label, index) => (

                            <button
                                key={label}
                                className={`nav ${index === step ? 'active' : ''}`}
                                disabled={index > step}
                                onClick={() => goToStep(index)}
                            >
                                <span>

                                    {index < step ? (
                                        <I.Check size={15} />
                                    ) : (
                                        String(index + 1).padStart(2, '0')
                                    )}

                                </span>

                                {label}

                            </button>

                        ))}

                    </aside>


                    {/* CONTENU PRINCIPAL */}

                    <section className="content">

                        <AnimatePresence mode="wait">

                            <motion.div
                                key={step}
                                initial={{
                                    opacity: 0,
                                    y: 12
                                }}
                                animate={{
                                    opacity: 1,
                                    y: 0
                                }}
                                exit={{
                                    opacity: 0,
                                    y: -8
                                }}
                                transition={{
                                    duration: 0.2
                                }}
                            >

                                <span className="eyebrow">
                                    ÉTAPE {String(step + 1).padStart(2, '0')}
                                    {' / '}
                                    {TOTAL_STEPS}
                                </span>

                                <h1>{labels[step]}</h1>


                                {/* 8.6. CONFIRMATION DE L'IMPORTATION DU CV */}

                                {cvImported && step === 0 && (

                                    <div className="cv-success-banner">

                                        <I.CheckCircle2 size={24} />

                                        <div>

                                            <strong>
                                                Votre CV a été analysé avec succès !
                                            </strong>

                                            <p>
                                                Votre questionnaire a été
                                                prérempli automatiquement.
                                                Vérifiez et complétez les
                                                informations détectées avant
                                                de lancer votre analyse.
                                            </p>

                                        </div>

                                    </div>

                                )}


                                {/* 8.7. INFORMATIONS GENERALES */}

                                {step === 0 && (

                                    <>

                                        <p>
                                            Parlez-nous de votre parcours
                                            académique et professionnel.
                                        </p>

                                        <div className="form-grid">

                                            {general.map(question => (

                                                <label key={question.id}>

                                                    {question.label}

                                                    <select
                                                        value={
                                                            profile.general[question.id] || ''
                                                        }
                                                        onChange={event =>
                                                            updateGeneral(
                                                                question.id,
                                                                event.target.value
                                                            )
                                                        }
                                                    >

                                                        <option value="">
                                                            Sélectionner
                                                        </option>

                                                        {question.options.map(option => (

                                                            <option
                                                                key={option}
                                                                value={option}
                                                            >
                                                                {option}
                                                            </option>

                                                        ))}

                                                    </select>

                                                </label>

                                            ))}

                                        </div>

                                    </>

                                )}


                                {/* 8.8. BLOCS DE COMPETENCES */}

                                {step >= 1 && step <= blocks.length && (() => {

                                    const index = step - 1;
                                    const block = profile.blocks[index];
                                    const question = blocks[index];

                                    return (

                                        <>

                                            <div className="domain-icon">

                                                <Icon name={question.icon} />

                                            </div>

                                            <p>
                                                {question.description}
                                            </p>

                                            <p>
                                                Renseignez uniquement les
                                                compétences que vous avez
                                                réellement acquises.

                                                Vous pouvez passer ce domaine
                                                si vous ne possédez aucune
                                                expérience.
                                            </p>


                                            {/* NIVEAU DE MAITRISE */}

                                            <h3>
                                                1. Quel est votre niveau de maîtrise ?
                                            </h3>

                                            <div className="chips">

                                                <button
                                                    type="button"
                                                    className={`chip ${block.level === null ? 'chosen' : ''}`}
                                                    aria-pressed={block.level === null}
                                                    onClick={() =>
                                                        updateBlock(index, {
                                                            level: null
                                                        })
                                                    }
                                                >
                                                    Non renseigné
                                                </button>

                                                {levels.map(level => (

                                                    <button
                                                        type="button"
                                                        key={level.value}
                                                        className={`chip ${block.level === level.value ? 'chosen' : ''}`}
                                                        aria-pressed={
                                                            block.level === level.value
                                                        }
                                                        onClick={() =>
                                                            updateBlock(index, {
                                                                level: level.value
                                                            })
                                                        }
                                                    >
                                                        {level.label}
                                                    </button>

                                                ))}

                                            </div>


                                            {/* OUTILS ET TECHNOLOGIES */}

                                            <h3>
                                                2. Quels outils avez-vous déjà utilisés ?
                                            </h3>

                                            <p>
                                                Plusieurs réponses possibles.
                                            </p>

                                            <MultipleSelection
                                                options={question.tools}
                                                selected={block.tools}
                                                onChange={tools =>
                                                    updateBlock(index, {
                                                        tools
                                                    })
                                                }
                                            />


                                            {/* ACTIVITES PROFESSIONNELLES */}

                                            <h3>
                                                3. Quelles activités avez-vous déjà réalisées ?
                                            </h3>

                                            <p>
                                                Sélectionnez les activités
                                                que vous avez effectivement
                                                réalisées.
                                            </p>

                                            <MultipleSelection
                                                options={question.activities}
                                                selected={block.activities}
                                                onChange={activities =>
                                                    updateBlock(index, {
                                                        activities
                                                    })
                                                }
                                            />


                                            {/* CONTEXTES D'EXPERIENCE */}

                                            <h3>
                                                4. Dans quel contexte avez-vous acquis ces compétences ?
                                            </h3>

                                            <MultipleSelection
                                                options={experienceContexts}
                                                selected={block.contexts}
                                                onChange={contexts =>
                                                    updateBlock(index, {
                                                        contexts
                                                    })
                                                }
                                            />


                                            {/* QUESTION GUIDEE */}

                                            <h3>
                                                5. {question.guidedQuestion}
                                            </h3>

                                            <SingleSelection
                                                options={guidedOptions}
                                                selected={block.guidedAnswer}
                                                onChange={guidedAnswer =>
                                                    updateBlock(index, {
                                                        guidedAnswer
                                                    })
                                                }
                                            />


                                            {/* QUESTION OUVERTE */}

                                            <h3>
                                                6. Décrivez votre expérience
                                            </h3>

                                            <label>

                                                {question.openQuestion}

                                                <textarea
                                                    maxLength={3000}
                                                    placeholder={
                                                        'Décrivez vos projets, les méthodes utilisées, ' +
                                                        'les technologies mobilisées et les résultats obtenus...'
                                                    }
                                                    value={block.text}
                                                    onChange={event =>
                                                        updateBlock(index, {
                                                            text: event.target.value
                                                        })
                                                    }
                                                />

                                                <small>
                                                    {block.text.length} / 3000 caractères
                                                </small>

                                            </label>

                                        </>

                                    );

                                })()}


                                {/* 8.9. PREFERENCES PROFESSIONNELLES */}

                                {step === PREFERENCES_STEP && (

                                    <>

                                        <p>
                                            Précisez vos intérêts et vos
                                            aspirations professionnelles.
                                        </p>

                                        <p>
                                            Ces informations complètent vos
                                            réponses mais ne modifient pas
                                            le score NLP actuel.
                                        </p>

                                        {preferences.map(question => (

                                            <div key={question.id}>

                                                <h3>
                                                    {question.label}
                                                </h3>


                                                {/* SELECTION MULTIPLE */}

                                                {question.type === 'multiple' && (

                                                    <MultipleSelection
                                                        options={question.options}
                                                        selected={
                                                            profile.preferences[question.id]
                                                        }
                                                        onChange={value =>
                                                            updatePreference(
                                                                question.id,
                                                                value
                                                            )
                                                        }
                                                    />

                                                )}


                                                {/* SELECTION SIMPLE */}

                                                {question.type === 'single' && (

                                                    <SingleSelection
                                                        options={question.options}
                                                        selected={
                                                            profile.preferences[question.id]
                                                        }
                                                        onChange={value =>
                                                            updatePreference(
                                                                question.id,
                                                                value
                                                            )
                                                        }
                                                    />

                                                )}


                                                {/* REPONSE LIBRE */}

                                                {question.type === 'textarea' && (

                                                    <label>

                                                        <textarea
                                                            aria-label={question.label}
                                                            maxLength={3000}
                                                            placeholder={question.label}
                                                            value={
                                                                profile.preferences[question.id]
                                                            }
                                                            onChange={event =>
                                                                updatePreference(
                                                                    question.id,
                                                                    event.target.value
                                                                )
                                                            }
                                                        />

                                                        <small>
                                                            {
                                                                profile.preferences[question.id].length
                                                            }
                                                            {' / 3000 caractères'}
                                                        </small>

                                                    </label>

                                                )}

                                            </div>

                                        ))}

                                    </>

                                )}


                                {/* 8.10. RECAPITULATIF DES REPONSES */}

                                {step === SUMMARY_STEP && (

                                    <>

                                        <p>
                                            Vérifiez vos réponses avant
                                            de lancer l’analyse sémantique.
                                        </p>


                                        {/* INFORMATIONS GENERALES */}

                                        <h2>
                                            Informations générales
                                        </h2>

                                        <div className="form-grid">

                                            {general.map(question => (

                                                <article
                                                    className="tile"
                                                    key={question.id}
                                                >

                                                    <small>
                                                        {question.label}
                                                    </small>

                                                    <strong>
                                                        {
                                                            profile.general[question.id] ||
                                                            'Non renseigné'
                                                        }
                                                    </strong>

                                                </article>

                                            ))}

                                        </div>

                                        <button
                                            className="secondary"
                                            onClick={() => goToStep(0)}
                                        >
                                            Modifier les informations générales
                                        </button>


                                        {/* RECAPITULATIF DES COMPETENCES */}

                                        <h2>
                                            Compétences et expériences
                                        </h2>

                                        {blocks.map((question, index) => {

                                            const block = profile.blocks[index];

                                            const levelLabel = levels.find(
                                                level => level.value === block.level
                                            )?.label;

                                            return (

                                                <article
                                                    className="tile recap"
                                                    key={question.id}
                                                >

                                                    <div>

                                                        <strong>
                                                            <Icon
                                                                name={question.icon}
                                                                size={18}
                                                            />

                                                            {' '}

                                                            {question.name}
                                                        </strong>

                                                        <p>
                                                            <strong>
                                                                Niveau :
                                                            </strong>

                                                            {' '}

                                                            {
                                                                levelLabel ||
                                                                'Non renseigné'
                                                            }
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Outils :
                                                            </strong>

                                                            {' '}

                                                            {
                                                                block.tools.join(' · ') ||
                                                                'Aucun outil déclaré'
                                                            }
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Activités :
                                                            </strong>

                                                            {' '}

                                                            {
                                                                block.activities.join(' · ') ||
                                                                'Aucune activité déclarée'
                                                            }
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Contextes :
                                                            </strong>

                                                            {' '}

                                                            {
                                                                block.contexts.join(' · ') ||
                                                                'Non renseignés'
                                                            }
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                {question.guidedQuestion}
                                                            </strong>

                                                            {' '}

                                                            {
                                                                block.guidedAnswer ||
                                                                'Non renseigné'
                                                            }
                                                        </p>

                                                        <p>
                                                            <strong>
                                                                Expérience :
                                                            </strong>

                                                            {' '}

                                                            {
                                                                block.text ||
                                                                'Aucune description'
                                                            }
                                                        </p>

                                                    </div>

                                                    <button
                                                        className="secondary"
                                                        onClick={() =>
                                                            goToStep(index + 1)
                                                        }
                                                    >
                                                        Modifier
                                                    </button>

                                                </article>

                                            );

                                        })}


                                        {/* RECAPITULATIF DES PREFERENCES */}

                                        <h2>
                                            Préférences professionnelles
                                        </h2>

                                        <div className="form-grid">

                                            {preferences.map(question => {

                                                const value =
                                                    profile.preferences[question.id];

                                                const displayedValue =
                                                    Array.isArray(value)
                                                        ? value.join(' · ')
                                                        : value;

                                                return (

                                                    <article
                                                        className="tile"
                                                        key={question.id}
                                                    >

                                                        <small>
                                                            {question.label}
                                                        </small>

                                                        <p>
                                                            {
                                                                displayedValue ||
                                                                'Non renseigné'
                                                            }
                                                        </p>

                                                    </article>

                                                );

                                            })}

                                        </div>

                                        <button
                                            className="secondary"
                                            onClick={() =>
                                                goToStep(PREFERENCES_STEP)
                                            }
                                        >
                                            Modifier les préférences
                                        </button>


                                        {/* REPONSES TRANSMISES AU NLP */}

                                        <h2>
                                            Préparation de l'analyse
                                        </h2>

                                        <article className="tile">

                                            <strong>
                                                {prepareResponses().length}
                                                {' réponses textuelles générées'}
                                            </strong>

                                            <p>
                                                Seuls les outils utilisés,
                                                les activités réalisées et
                                                les descriptions d'expériences
                                                sont transmis au moteur NLP.
                                            </p>

                                        </article>

                                        <details>

                                            <summary>
                                                Voir les textes transmis au moteur NLP
                                            </summary>

                                            {prepareResponses().length === 0 ? (

                                                <p>
                                                    Aucune réponse exploitable
                                                    pour le moment.
                                                </p>

                                            ) : (

                                                prepareResponses().map((text, index) => (

                                                    <p key={index}>
                                                        {index + 1}. {text}
                                                    </p>

                                                ))

                                            )}

                                        </details>

                                    </>

                                )}


                                {/* 8.11. RESULTATS NLP */}

                                {step === RESULTS_STEP && (

                                    <>

                                        <p>
                                            Les scores représentent une
                                            couverture sémantique des
                                            compétences ESCO et non une
                                            probabilité d’employabilité.
                                        </p>

                                        {!job ? (

                                            <article className="tile">

                                                <h3>
                                                    {prepareResponses().length === 0
                                                        ? 'Informations insuffisantes'
                                                        : 'Aucune correspondance suffisante'}
                                                </h3>

                                                <p>
                                                    {prepareResponses().length === 0
                                                        ? 'Vous pouvez compléter vos réponses pour obtenir des recommandations personnalisées.'
                                                        : 'Complétez vos expériences afin d’affiner les recommandations.'}
                                                </p>

                                                <button
                                                    className="secondary"
                                                    onClick={() =>
                                                        goToStep(SUMMARY_STEP)
                                                    }
                                                >
                                                    Compléter mes réponses
                                                </button>

                                            </article>

                                        ) : (

                                            <>

                                                {/* CARTES DES METIERS RECOMMANDES */}

                                                <div className="result-grid">

                                                    {results.map((result, index) => (

                                                        <button
                                                            key={result.occupation_id}
                                                            className={`result ${index === selected ? 'selected' : ''}`}
                                                            aria-pressed={
                                                                index === selected
                                                            }
                                                            onClick={() =>
                                                                setSelected(index)
                                                            }
                                                        >

                                                            <small>
                                                                RECOMMANDATION {result.rank}
                                                            </small>

                                                            <strong>
                                                                {result.job}
                                                            </strong>

                                                            <b>
                                                                {result.score.toFixed(2)} %
                                                            </b>

                                                            <div className="progress">

                                                                <div
                                                                    style={{
                                                                        width: `${result.score}%`
                                                                    }}
                                                                />

                                                            </div>

                                                        </button>

                                                    ))}

                                                </div>


                                                {/* GRAPHIQUE COMPARATIF */}

                                                <div className="chart">

                                                    <h3>
                                                        Comparaison des métiers
                                                    </h3>

                                                    <ResponsiveContainer
                                                        width="100%"
                                                        height={230}
                                                    >

                                                        <BarChart
                                                            data={results.map(result => ({
                                                                name: `#${result.rank}`,
                                                                score: result.score
                                                            }))}
                                                        >

                                                            <XAxis dataKey="name" />

                                                            <YAxis domain={[0, 100]} />

                                                            <Tooltip
                                                                formatter={value => `${value}%`}
                                                            />

                                                            <Bar
                                                                dataKey="score"
                                                                fill="#7c3aed"
                                                                radius={[8, 8, 0, 0]}
                                                            />

                                                        </BarChart>

                                                    </ResponsiveContainer>

                                                </div>


                                                {/* GRAPHIQUE RADAR */}

                                                <div className="chart">

                                                    <h3>
                                                        {job.job} — couverture par domaine
                                                    </h3>

                                                    <ResponsiveContainer
                                                        width="100%"
                                                        height={340}
                                                    >

                                                        <RadarChart data={radarData}>

                                                            <PolarGrid />

                                                            <PolarAngleAxis
                                                                dataKey="name"
                                                            />

                                                            <PolarRadiusAxis
                                                                domain={[0, 100]}
                                                            />

                                                            <Radar
                                                                name="Couverture"
                                                                dataKey="value"
                                                                stroke="#7c3aed"
                                                                fill="#8b5cf6"
                                                                fillOpacity={0.3}
                                                            />

                                                            <Tooltip
                                                                formatter={value => `${value}%`}
                                                            />

                                                        </RadarChart>

                                                    </ResponsiveContainer>


                                                    {/* LEGENDE DU GRAPHIQUE RADAR */}

                                                    {radarData.map(item => (

                                                        <div
                                                            className="legend"
                                                            key={item.name}
                                                        >

                                                            <span>
                                                                {item.name} · {item.domain}
                                                            </span>

                                                            <strong>
                                                                {item.value} %
                                                            </strong>

                                                        </div>

                                                    ))}

                                                </div>


                                                {/* COMPETENCES CORRESPONDANTES */}

                                                <div className="form-grid">

                                                    <article className="tile">

                                                        <h3>
                                                            Correspondances principales
                                                        </h3>

                                                        {job.strengths.map(strength => (

                                                            <p key={strength}>

                                                                <I.Check size={16} />

                                                                {' '}

                                                                {strength}

                                                            </p>

                                                        ))}

                                                    </article>


                                                    {/* COMPETENCES A DOCUMENTER */}

                                                    <article className="tile">

                                                        <h3>
                                                            Compétences à documenter
                                                        </h3>

                                                        {job.gaps.map(gap => (

                                                            <p key={gap}>
                                                                {gap}
                                                            </p>

                                                        ))}

                                                        <small>
                                                            Non documenté ne signifie
                                                            pas non maîtrisé.
                                                        </small>

                                                    </article>

                                                </div>


                                                {/* EXPLICABILITE DES RECOMMANDATIONS */}

                                                <details>

                                                    <summary>
                                                        Pourquoi cette recommandation ?
                                                    </summary>

                                                    <p>
                                                        {job.explanation}
                                                    </p>

                                                    {job.evidence.map((evidence, index) => (

                                                        <article
                                                            className="tile"
                                                            key={index}
                                                        >

                                                            <strong>
                                                                {evidence.skill_name}
                                                            </strong>

                                                            <p>
                                                                Similarité cosinus :

                                                                {' '}

                                                                {evidence.similarity.toFixed(3)}
                                                            </p>

                                                            <p>
                                                                {evidence.matched_response}
                                                            </p>

                                                        </article>

                                                    ))}

                                                </details>

                                            </>

                                        )}


                                        {/* REINITIALISATION DU QUESTIONNAIRE */}

                                        <button
                                            className="secondary"
                                            onClick={resetQuestionnaire}
                                        >
                                            Nouvelle analyse
                                        </button>

                                    </>

                                )}


                                {/* 8.12. GESTION DES ERREURS */}

                                {error && (

                                    <p
                                        role="alert"
                                        className="error"
                                    >
                                        {error}
                                    </p>

                                )}


                                {/* 8.13. BOUTONS DE NAVIGATION */}

                                <div className="actions">

                                    <button
                                        className="secondary"
                                        onClick={() => goToStep(step - 1)}
                                    >

                                        <I.ArrowLeft size={17} />

                                        Précédent

                                    </button>

                                    {step < SUMMARY_STEP ? (

                                        <button
                                            className="primary"
                                            onClick={() => goToStep(step + 1)}
                                        >

                                            Suivant

                                            <I.ArrowRight size={17} />

                                        </button>

                                    ) : step === SUMMARY_STEP ? (

                                        <button
                                            className="primary"
                                            onClick={analyzeProfile}
                                        >

                                            <I.Sparkles size={17} />

                                            Lancer l’analyse

                                        </button>

                                    ) : null}

                                </div>

                            </motion.div>

                        </AnimatePresence>

                    </section>

                </main>

            )}


            {/* 8.14. PIED DE PAGE */}

            <footer>
                Career Match · Projet NLP · Référentiel ESCO
            </footer>

        </>
    );
}


// 9. DEMARRAGE DE L'APPLICATION REACT

createRoot(
    document.getElementById('root')
).render(
    <App />
);