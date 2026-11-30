// 1. IMPORTATIONS

import React, { useMemo, useState } from 'react';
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
    preferences,
    projects,
    toolCatalog,
    getToolUsages
} from './questions';

import CVUpload from './components/CVUpload';

import './style.css';


// 2. COMPOSANT ICONE

const Icon = ({ name, ...props }) => {

    const Component = I[name] || I.Sparkles;

    return <Component {...props} />;
};


// 3. CONFIGURATION DU QUESTIONNAIRE

const MAX_TOOLS = 6;

const MAX_EXAMPLE_LENGTH = 1700;

const MIN_EXAMPLE_LENGTH = 15;

const MAX_PROJECT_LENGTH = projects.maxLength || 3000;

const HOME_STEP = -1;

const CV_UPLOAD_STEP = -2;

const GENERAL_STEP = 0;

const SKILLS_STEP = 1;

const EXPERIENCE_STEP = 2;

const PROJECTS_STEP = 3;

const PREFERENCES_STEP = 4;

const SUMMARY_STEP = 5;

const RESULTS_STEP = 6;

const labels = [
    'Informations générales',
    'Vos compétences',
    'Vos expériences',
    'Vos projets',
    'Vos aspirations',
    'Récapitulatif',
    'Résultats'
];

const TOTAL_STEPS = labels.length;


// 4. INDEXATION DES DOMAINES ET DES OUTILS

const domainById = Object.fromEntries(
    blocks.map(block => [
        block.id,
        block
    ])
);

const toolById = Object.fromEntries(
    toolCatalog.map(tool => [
        tool.id,
        tool
    ])
);


// 5. INITIALISATION DU PROFIL UTILISATEUR

const initialProfile = () => ({

    general: {},

    interests: [],

    selectedToolIds: [],

    toolDetails: {},

    projects: '',

    preferences: {
        interests: [],
        work_environment: '',
        career_goals: '',
        learning_goals: ''
    }
});


// 6. INITIALISATION DES DETAILS D'UN OUTIL

const initialToolDetails = () => ({

    uses: [],

    level: null,

    example: ''
});


// 7. NORMALISATION DES TEXTES

const normalize = value =>

    String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();


// 8. COMPOSANT DE SELECTION MULTIPLE

function MultipleSelection({
    options,
    selected,
    onChange
}) {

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
                                    ? selected.filter(
                                        item => item !== option
                                    )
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


// 9. COMPOSANT DE SELECTION SIMPLE

function SingleSelection({
    options,
    selected,
    onChange
}) {

    return (

        <div className="chips">

            {options.map(option => (

                <button
                    type="button"
                    key={option}
                    aria-pressed={selected === option}
                    className={`chip ${selected === option ? 'chosen' : ''}`}
                    onClick={() =>
                        onChange(
                            selected === option ? '' : option
                        )
                    }
                >

                    {option}

                </button>

            ))}

        </div>

    );
}


// 10. COMPOSANT DE SELECTION DES DOMAINES D'INTERET

function InterestSelection({
    selected,
    onToggle
}) {

    return (

        <div className="v3-interest-row">

            {blocks.map(block => {

                const isSelected = selected.includes(block.id);

                return (

                    <button
                        type="button"
                        key={block.id}
                        aria-pressed={isSelected}
                        className={`v3-interest ${isSelected ? 'chosen' : ''}`}
                        onClick={() => onToggle(block.id)}
                    >

                        <Icon
                            name={block.icon}
                            size={18}
                        />

                        <span>
                            {block.name}
                        </span>

                        {isSelected && (
                            <I.Check size={16} />
                        )}

                    </button>

                );

            })}

        </div>

    );
}


// 11. COMPOSANT PRINCIPAL

function App() {

    // 11.1. ETATS DE L'APPLICATION

    const [step, setStep] = useState(HOME_STEP);

    const [furthest, setFurthest] = useState(GENERAL_STEP);

    const [profile, setProfile] = useState(initialProfile);

    const [results, setResults] = useState([]);

    const [busy, setBusy] = useState(false);

    const [error, setError] = useState('');

    const [selected, setSelected] = useState(0);

    const [cvImported, setCvImported] = useState(false);

    const [query, setQuery] = useState('');

    const [openDomains, setOpenDomains] = useState([]);


    // 11.2. OUTILS SELECTIONNES

    const chosenTools = useMemo(() =>

        profile.selectedToolIds
            .map(id => toolById[id])
            .filter(Boolean),

        [profile.selectedToolIds]

    );


    // 11.3. PRIORISATION DES DOMAINES

    const prioritizedDomains = useMemo(() => {

        return [...blocks].sort((a, b) => {

            const aPriority = profile.interests.includes(a.id);

            const bPriority = profile.interests.includes(b.id);

            return Number(bPriority) - Number(aPriority);

        });

    }, [profile.interests]);


    // 11.4. REPARTITION UNIQUE DES OUTILS PAR DOMAINE

    const assignedTools = useMemo(() => {

        return toolCatalog.map(tool => {

            const visibleDomain = prioritizedDomains.find(
                domain => tool.domains.includes(domain.id)
            );

            return {
                ...tool,
                visibleDomain: visibleDomain?.id
            };

        });

    }, [prioritizedDomains]);


    // 11.5. PRIORISATION DES OUTILS SELECTIONNES

    const prioritizedTools = useMemo(() => {

        return [...chosenTools].sort((a, b) => {

            const aPriority = a.domains.some(
                domain => profile.interests.includes(domain)
            );

            const bPriority = b.domains.some(
                domain => profile.interests.includes(domain)
            );

            return Number(bPriority) - Number(aPriority);

        });

    }, [chosenTools, profile.interests]);


    // 11.6. RECHERCHE DES OUTILS

    const filteredTools = useMemo(() => {

        const search = normalize(query);

        if (!search) {

            return assignedTools;
        }

        return assignedTools.filter(tool => {

            const searchableText = [
                tool.name,

                ...tool.domains.map(
                    id => domainById[id]?.name || ''
                )

            ].join(' ');

            return normalize(searchableText).includes(search);

        });

    }, [assignedTools, query]);


    // 12. NAVIGATION ENTRE LES ETAPES

    const goToStep = nextStep => {

        setError('');

        setStep(nextStep);

        if (
            nextStep >= GENERAL_STEP &&
            nextStep <= SUMMARY_STEP
        ) {

            setFurthest(previous =>
                Math.max(previous, nextStep)
            );
        }

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });

    };


    // 13. RECEPTION DU PROFIL GENERE PAR L'AGENT

    const handleCVSuccess = importedProfile => {

        const emptyProfile = initialProfile();

        const importedToolIds = (
            importedProfile.selectedToolIds || []
        ).filter(id => toolById[id]);

        const importedDetails = Object.fromEntries(

            importedToolIds.map(id => [

                id,

                {
                    ...initialToolDetails(),
                    ...importedProfile.toolDetails?.[id]
                }

            ])

        );

        const importedInterests = (
            importedProfile.interests || []
        ).filter(id => domainById[id]);

        setProfile({

            ...emptyProfile,

            general: {
                ...emptyProfile.general,
                ...importedProfile.general
            },

            interests: importedInterests,

            selectedToolIds: importedToolIds,

            toolDetails: importedDetails,

            projects: importedProfile.projects || '',

            preferences: {
                ...emptyProfile.preferences,
                ...importedProfile.preferences,

                interests: importedInterests.map(
                    id => domainById[id].name
                )
            }

        });

        setOpenDomains(importedInterests);

        setQuery('');

        setResults([]);

        setSelected(0);

        setError('');

        setFurthest(GENERAL_STEP);

        setCvImported(true);

        goToStep(GENERAL_STEP);

    };


    // 14. MISE A JOUR DU PROFIL

    // 14.1. INFORMATIONS GENERALES

    const updateGeneral = (key, value) => {

        setError('');

        setProfile(previousProfile => ({

            ...previousProfile,

            general: {
                ...previousProfile.general,
                [key]: value
            }

        }));

    };


    // 14.2. PREFERENCES PROFESSIONNELLES

    const updatePreference = (key, value) => {

        setError('');

        setProfile(previousProfile => ({

            ...previousProfile,

            preferences: {
                ...previousProfile.preferences,
                [key]: value
            }

        }));

    };


    // 14.3. DOMAINES D'INTERET

    const toggleInterest = domainId => {

        setError('');

        setProfile(previousProfile => {

            const alreadySelected =
                previousProfile.interests.includes(domainId);

            const interests = alreadySelected

                ? previousProfile.interests.filter(
                    id => id !== domainId
                )

                : [
                    ...previousProfile.interests,
                    domainId
                ];

            return {

                ...previousProfile,

                interests,

                preferences: {

                    ...previousProfile.preferences,

                    interests: interests.map(
                        id => domainById[id].name
                    )

                }

            };

        });

        setOpenDomains(previous =>

            previous.includes(domainId)

                ? previous

                : [...previous, domainId]

        );

    };


    // 14.4. OUVERTURE DES DOMAINES

    const toggleDomain = domainId => {

        setOpenDomains(previous =>

            previous.includes(domainId)

                ? previous.filter(id => id !== domainId)

                : [...previous, domainId]

        );

    };


    // 14.5. SELECTION DES OUTILS

    const toggleTool = toolId => {

        setError('');

        const alreadySelected =
            profile.selectedToolIds.includes(toolId);

        if (
            !alreadySelected &&
            profile.selectedToolIds.length >= MAX_TOOLS
        ) {

            setError(
                `Vous pouvez sélectionner au maximum ${MAX_TOOLS} outils.`
            );

            return;
        }

        setProfile(previousProfile => {

            const selected =
                previousProfile.selectedToolIds.includes(toolId);

            const toolDetails = {
                ...previousProfile.toolDetails
            };

            if (selected) {

                delete toolDetails[toolId];

                return {

                    ...previousProfile,

                    selectedToolIds:
                        previousProfile.selectedToolIds.filter(
                            id => id !== toolId
                        ),

                    toolDetails

                };
            }

            return {

                ...previousProfile,

                selectedToolIds: [
                    ...previousProfile.selectedToolIds,
                    toolId
                ],

                toolDetails: {

                    ...toolDetails,

                    [toolId]: initialToolDetails()

                }

            };

        });

    };


    // 14.6. DETAILS DES OUTILS

    const updateToolDetails = (toolId, changes) => {

        setError('');

        setProfile(previousProfile => ({

            ...previousProfile,

            toolDetails: {

                ...previousProfile.toolDetails,

                [toolId]: {

                    ...initialToolDetails(),

                    ...previousProfile.toolDetails[toolId],

                    ...changes

                }

            }

        }));

    };


    // 14.7. PROJETS ET EXPERIENCES REELLES

    const updateProjects = value => {

        setError('');

        setProfile(previousProfile => ({

            ...previousProfile,

            projects: value

        }));

    };


    // 15. VALIDATION DU QUESTIONNAIRE

    const validateStep = currentStep => {

        // 15.1. INFORMATIONS GENERALES

        if (currentStep === GENERAL_STEP) {

            const missingQuestion = general.find(
                question => !profile.general[question.id]
            );

            if (missingQuestion) {

                return (
                    'Veuillez renseigner toutes les ' +
                    'informations générales.'
                );
            }

        }


        // 15.2. COMPETENCES

        if (currentStep === SKILLS_STEP) {

            if (profile.selectedToolIds.length === 0) {

                return (
                    'Veuillez sélectionner au moins un outil.'
                );
            }

            if (profile.selectedToolIds.length > MAX_TOOLS) {

                return (
                    `Vous pouvez sélectionner au maximum ${MAX_TOOLS} outils.`
                );
            }

        }


        // 15.3. EXPERIENCES PAR OUTIL

        if (currentStep === EXPERIENCE_STEP) {

            for (const tool of chosenTools) {

                const details =
                    profile.toolDetails[tool.id] ||
                    initialToolDetails();

                if (details.uses.length === 0) {

                    return (
                        `Veuillez préciser au moins un usage pour ${tool.name}.`
                    );
                }

                if (
                    details.level === null ||
                    details.level === undefined
                ) {

                    return (
                        `Veuillez renseigner votre niveau pour ${tool.name}.`
                    );
                }

                if (
                    details.example.trim().length <
                    MIN_EXAMPLE_LENGTH
                ) {

                    return (
                        `Veuillez fournir un exemple concret d'au moins ` +
                        `${MIN_EXAMPLE_LENGTH} caractères pour ${tool.name}.`
                    );
                }

                if (
                    details.example.length >
                    MAX_EXAMPLE_LENGTH
                ) {

                    return (
                        `L'exemple pour ${tool.name} ne doit pas dépasser ` +
                        `${MAX_EXAMPLE_LENGTH} caractères.`
                    );
                }

            }

        }


        // 15.4. PROJETS

        if (currentStep === PROJECTS_STEP) {

            if (profile.projects.length > MAX_PROJECT_LENGTH) {

                return (
                    `La description de vos projets ne doit pas dépasser ` +
                    `${MAX_PROJECT_LENGTH} caractères.`
                );
            }

        }


        // 15.5. ASPIRATIONS

        if (currentStep === PREFERENCES_STEP) {

            if (
                profile.preferences.career_goals.length > 3000 ||
                profile.preferences.learning_goals.length > 3000
            ) {

                return (
                    'Chaque aspiration doit contenir au maximum ' +
                    '3000 caractères.'
                );
            }

        }

        return '';

    };


    // 16. VALIDATION ET NAVIGATION

    const nextStep = () => {

        const validationError = validateStep(step);

        if (validationError) {

            setError(validationError);

            return;
        }

        goToStep(step + 1);

    };


    // 17. VALIDATION DU PROFIL COMPLET

    const validateProfile = () => {

        for (
            let currentStep = GENERAL_STEP;
            currentStep <= PREFERENCES_STEP;
            currentStep++
        ) {

            const validationError = validateStep(currentStep);

            if (validationError) {

                return {

                    valid: false,

                    step: currentStep,

                    message: validationError

                };
            }

        }

        return {

            valid: true,

            step: SUMMARY_STEP,

            message: ''

        };

    };


    // 18. COMMUNICATION AVEC L'API FASTAPI

    async function analyzeProfile() {

        if (busy) {

            return;
        }

        const validation = validateProfile();

        if (!validation.valid) {

            goToStep(validation.step);

            setError(validation.message);

            return;
        }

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
                    profile
                })

            });

            const data = await response.json();

            if (!response.ok) {

                const message =

                    typeof data.detail === 'string'

                        ? data.detail

                        : Array.isArray(data.detail)

                            ? data.detail.map(item =>
                                `${item.loc?.join('.') || 'Profil'} : ${item.msg}`
                            ).join(' | ')

                            : 'Impossible de traiter le profil.';

                throw new Error(message);

            }

            if (!Array.isArray(data.results)) {

                throw new Error(
                    'Le moteur NLP a retourné une réponse invalide.'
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


    // 19. REINITIALISATION DU QUESTIONNAIRE

    const resetQuestionnaire = () => {

        setProfile(initialProfile());

        setResults([]);

        setSelected(0);

        setError('');

        setCvImported(false);

        setQuery('');

        setOpenDomains([]);

        setFurthest(GENERAL_STEP);

        goToStep(GENERAL_STEP);

    };


    // 20. METIER ACTUELLEMENT SELECTIONNE

    const job = results[selected];

    const radarData = job

        ? blocks.map((block, index) => ({

            name: `B${index + 1}`,

            domain: block.name,

            value: job.block_scores[block.name] ?? 0

        }))

        : [];


    // 21. INTERFACE UTILISATEUR

    return (

        <>

            {/* 21.1. BARRE DE NAVIGATION */}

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

                        goToStep(

                            step < 0

                                ? GENERAL_STEP

                                : Math.min(furthest, SUMMARY_STEP)

                        )

                    }
                >

                    {step < 0 ? 'Commencer' : 'Mes réponses'}

                    <I.ArrowUpRight size={16} />

                </button>

            </header>


            {/* 21.2. ECRAN DE CHARGEMENT */}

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


            /* 21.3. PAGE D'IMPORTATION DU CV */

            ) : step === CV_UPLOAD_STEP ? (

                <main className="cv-page">

                    <CVUpload
                        onSuccess={handleCVSuccess}
                        onBack={() => goToStep(HOME_STEP)}
                    />

                </main>


            /* 21.4. PAGE D'ACCUEIL */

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
                                    onClick={() => goToStep(GENERAL_STEP)}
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

                            [
                                String(blocks.length),
                                'Domaines d’expertise'
                            ]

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


            /* 21.5. ESPACE QUESTIONNAIRE */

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
                                disabled={
                                    index === RESULTS_STEP

                                        ? step !== RESULTS_STEP

                                        : index > furthest
                                }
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


                                {/* 21.6. CONFIRMATION DE L'IMPORTATION DU CV */}

                                {cvImported && step === GENERAL_STEP && (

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


                                {/* 21.7. INFORMATIONS GENERALES */}

                                {step === GENERAL_STEP && (

                                    <>

                                        <p>

                                            Parlez-nous de votre parcours
                                            académique et professionnel.

                                        </p>

                                        <div className="form-grid">

                                            {general.map(question => (

                                                <label key={question.id}>

                                                    {question.label}

                                                    <span className="v3-required">

                                                        {' *'}

                                                    </span>

                                                    <select
                                                        required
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


                                {/* 21.8. VOS COMPETENCES */}

                                {step === SKILLS_STEP && (

                                    <>

                                        <p>

                                            Sélectionnez les outils et technologies
                                            que vous avez réellement utilisés.

                                        </p>

                                        <div className="v3-selected">

                                            <div>

                                                <strong>

                                                    Vos outils sélectionnés

                                                </strong>

                                                <span>

                                                    {chosenTools.length} / {MAX_TOOLS}

                                                </span>

                                            </div>

                                            <div className="v3-tags">

                                                {chosenTools.length === 0 ? (

                                                    <p className="v3-help">

                                                        Aucun outil sélectionné.

                                                    </p>

                                                ) : (

                                                    chosenTools.map(tool => (

                                                        <button
                                                            type="button"
                                                            className="v3-static-tag"
                                                            key={tool.id}
                                                            onClick={() =>
                                                                toggleTool(tool.id)
                                                            }
                                                            aria-label={`Retirer ${tool.name}`}
                                                        >

                                                            {tool.name}

                                                            <I.X size={14} />

                                                        </button>

                                                    ))

                                                )}

                                            </div>

                                            <small className="v3-help">

                                                Choisissez jusqu'à {MAX_TOOLS} outils
                                                représentatifs de vos expériences.

                                            </small>

                                        </div>


                                        {/* DOMAINES D'INTERET */}

                                        <h3>

                                            Quels domaines vous intéressent ?

                                        </h3>

                                        <p>

                                            Vos intérêts permettent de mettre
                                            en avant les domaines qui vous attirent.

                                        </p>

                                        <InterestSelection
                                            selected={profile.interests}
                                            onToggle={toggleInterest}
                                        />


                                        {/* RECHERCHE DES OUTILS */}

                                        <h3>

                                            Quels outils avez-vous déjà utilisés ?

                                            <span className="v3-required">

                                                {' *'}

                                            </span>

                                        </h3>

                                        <div className="v3-search">

                                            <I.Search size={20} />

                                            <input
                                                type="search"
                                                aria-label="Rechercher un outil"
                                                placeholder="Rechercher Python, SQL, Docker..."
                                                value={query}
                                                onChange={event =>
                                                    setQuery(event.target.value)
                                                }
                                            />

                                            {query && (

                                                <button
                                                    type="button"
                                                    aria-label="Effacer la recherche"
                                                    onClick={() => setQuery('')}
                                                >

                                                    <I.X size={18} />

                                                </button>

                                            )}

                                        </div>


                                        {/* CATALOGUE DES OUTILS PAR DOMAINE */}

                                        <div className="v3-domains">

                                            {prioritizedDomains.map(domain => {

                                                const tools = filteredTools.filter(

                                                    tool =>
                                                        tool.visibleDomain === domain.id

                                                );

                                                const isOpen =

                                                    openDomains.includes(domain.id) ||
                                                    Boolean(query.trim());

                                                const isInterest =
                                                    profile.interests.includes(domain.id);

                                                if (tools.length === 0) {

                                                    return null;
                                                }

                                                return (

                                                    <article
                                                        className="v3-domain"
                                                        key={domain.id}
                                                    >

                                                        <button
                                                            type="button"
                                                            className="v3-domain-title"
                                                            aria-expanded={isOpen}
                                                            onClick={() =>
                                                                toggleDomain(domain.id)
                                                            }
                                                        >

                                                            <span className="v3-domain-icon">

                                                                <Icon
                                                                    name={domain.icon}
                                                                    size={22}
                                                                />

                                                            </span>

                                                            <span>

                                                                <strong>

                                                                    {domain.name}

                                                                </strong>

                                                                <small>

                                                                    {tools.length} outils

                                                                </small>

                                                            </span>

                                                            {isInterest && (

                                                                <span className="v3-domain-interest">

                                                                    Domaine d'intérêt

                                                                </span>

                                                            )}

                                                            {isOpen ? (

                                                                <I.ChevronUp size={18} />

                                                            ) : (

                                                                <I.ChevronDown size={18} />

                                                            )}

                                                        </button>

                                                        {isOpen && (

                                                            <div className="v3-toolgrid">

                                                                {tools.map(tool => {

                                                                    const isSelected =
                                                                        profile.selectedToolIds.includes(
                                                                            tool.id
                                                                        );

                                                                    return (

                                                                        <button
                                                                            type="button"
                                                                            key={tool.id}
                                                                            aria-pressed={isSelected}
                                                                            className={`v3-tool-chip ${isSelected ? 'chosen' : ''}`}
                                                                            onClick={() =>
                                                                                toggleTool(tool.id)
                                                                            }
                                                                        >

                                                                            {isSelected ? (

                                                                                <I.Check size={15} />

                                                                            ) : (

                                                                                <I.Plus size={15} />

                                                                            )}

                                                                            <span>

                                                                                {tool.name}

                                                                            </span>

                                                                            {tool.domains.length > 1 && (

                                                                                <small
                                                                                    title={tool.domains.map(
                                                                                        id => domainById[id]?.name
                                                                                    ).join(' · ')}
                                                                                >

                                                                                    +{tool.domains.length - 1}

                                                                                </small>

                                                                            )}

                                                                        </button>

                                                                    );

                                                                })}

                                                            </div>

                                                        )}

                                                    </article>

                                                );

                                            })}

                                            {filteredTools.length === 0 && (

                                                <article className="tile">

                                                    <p>

                                                        Aucun outil ne correspond
                                                        à votre recherche.

                                                    </p>

                                                </article>

                                            )}

                                        </div>

                                    </>

                                )}


                                {/* 21.9. VOS EXPERIENCES */}

                                {step === EXPERIENCE_STEP && (

                                    <>

                                        <p>

                                            Précisez comment vous avez utilisé
                                            chacun des outils sélectionnés,
                                            votre niveau de maîtrise et vos
                                            expériences concrètes.

                                        </p>

                                        {prioritizedTools.length === 0 && (

                                            <article className="tile">

                                                <p>

                                                    Vous n'avez sélectionné aucun outil.

                                                </p>

                                                <button
                                                    type="button"
                                                    className="secondary"
                                                    onClick={() =>
                                                        goToStep(SKILLS_STEP)
                                                    }
                                                >

                                                    Sélectionner mes outils

                                                </button>

                                            </article>

                                        )}

                                        {prioritizedTools.map((tool, index) => {

                                            const details =

                                                profile.toolDetails[tool.id] ||

                                                initialToolDetails();

                                            return (

                                                <article
                                                    className="v3-detail"
                                                    key={tool.id}
                                                >

                                                    <div className="v3-detail-head">

                                                        <span className="v3-index">

                                                            {String(index + 1).padStart(2, '0')}

                                                        </span>

                                                        <div>

                                                            <h2>{tool.name}</h2>

                                                            <div className="v3-tags">

                                                                {tool.domains.map(domainId => (

                                                                    <span
                                                                        className="v3-static-tag"
                                                                        key={domainId}
                                                                    >

                                                                        {domainById[domainId]?.name}

                                                                    </span>

                                                                ))}

                                                            </div>

                                                        </div>

                                                    </div>


                                                    {/* USAGES DE L'OUTIL */}

                                                    <h3>

                                                        Comment avez-vous utilisé cet outil ?

                                                        <span className="v3-required">

                                                            {' *'}

                                                        </span>

                                                    </h3>

                                                    <MultipleSelection
                                                        options={getToolUsages(tool)}
                                                        selected={details.uses}
                                                        onChange={uses =>

                                                            updateToolDetails(
                                                                tool.id,
                                                                { uses }
                                                            )

                                                        }
                                                    />


                                                    {/* NIVEAU DE MAITRISE */}

                                                    <h3>

                                                        Quel est votre niveau de maîtrise ?

                                                        <span className="v3-required">

                                                            {' *'}

                                                        </span>

                                                    </h3>

                                                    <div className="v3-levels">

                                                        {levels.map(level => (

                                                            <button
                                                                type="button"
                                                                key={level.value}
                                                                aria-pressed={
                                                                    details.level === level.value
                                                                }
                                                                className={`chip ${details.level === level.value ? 'chosen' : ''}`}
                                                                onClick={() =>

                                                                    updateToolDetails(
                                                                        tool.id,
                                                                        {
                                                                            level: level.value
                                                                        }
                                                                    )

                                                                }
                                                            >

                                                                <strong>

                                                                    {level.value}

                                                                </strong>

                                                                <span>

                                                                    {level.label}

                                                                </span>

                                                            </button>

                                                        ))}

                                                    </div>


                                                    {/* EXEMPLE CONCRET D'UTILISATION */}

                                                    <h3>

                                                        Donnez un exemple concret d'utilisation

                                                        <span className="v3-required">

                                                            {' *'}

                                                        </span>

                                                    </h3>

                                                    <label className="v3-example">

                                                        <textarea
                                                            aria-label={`Exemple d'utilisation de ${tool.name}`}
                                                            maxLength={MAX_EXAMPLE_LENGTH}
                                                            placeholder={
                                                                `Décrivez une situation réelle dans laquelle ` +
                                                                `vous avez utilisé ${tool.name}, les tâches ` +
                                                                `réalisées et les résultats obtenus...`
                                                            }
                                                            value={details.example}
                                                            onChange={event =>

                                                                updateToolDetails(
                                                                    tool.id,
                                                                    {
                                                                        example: event.target.value
                                                                    }
                                                                )

                                                            }
                                                        />

                                                        <small>

                                                            {details.example.length}

                                                            {' / '}

                                                            {MAX_EXAMPLE_LENGTH}

                                                            {' caractères'}

                                                        </small>

                                                    </label>

                                                    <small className="v3-help">

                                                        Minimum {MIN_EXAMPLE_LENGTH} caractères.

                                                    </small>

                                                </article>

                                            );

                                        })}

                                        <button
                                            type="button"
                                            className="secondary"
                                            onClick={() => goToStep(SKILLS_STEP)}
                                        >

                                            <I.Pencil size={16} />

                                            Modifier mes outils

                                        </button>

                                    </>

                                )}


                                {/* 21.10. VOS PROJETS */}

                                {step === PROJECTS_STEP && (

                                    <>

                                        <p>

                                            {projects.description}

                                        </p>

                                        <article className="v3-detail">

                                            <div className="v3-detail-head">

                                                <span className="v3-domain-icon">

                                                    <I.FolderKanban size={24} />

                                                </span>

                                                <div>

                                                    <h2>

                                                        Projets et réalisations

                                                    </h2>

                                                    <small>

                                                        Réponse facultative

                                                    </small>

                                                </div>

                                            </div>

                                            <h3>

                                                {projects.label}

                                            </h3>

                                            <label className="v3-example">

                                                <textarea
                                                    aria-label={projects.label}
                                                    maxLength={MAX_PROJECT_LENGTH}
                                                    placeholder={projects.placeholder}
                                                    value={profile.projects}
                                                    rows={10}
                                                    onChange={event =>
                                                        updateProjects(
                                                            event.target.value
                                                        )
                                                    }
                                                />

                                                <small>

                                                    {profile.projects.length}

                                                    {' / '}

                                                    {MAX_PROJECT_LENGTH}

                                                    {' caractères'}

                                                </small>

                                            </label>

                                        </article>

                                        <div className="v3-note">

                                            <I.Lightbulb size={22} />

                                            <div>

                                                <strong>

                                                    Comment présenter votre projet ?

                                                </strong>

                                                <p>

                                                    Décrivez le contexte, votre rôle,
                                                    les objectifs, les tâches réalisées,
                                                    les technologies utilisées et les
                                                    résultats obtenus.

                                                </p>

                                                <p>

                                                    Vous pouvez également mentionner
                                                    des compétences qui ne figurent
                                                    pas dans les outils sélectionnés.

                                                </p>

                                            </div>

                                        </div>

                                    </>

                                )}


                                {/* 21.11. VOS ASPIRATIONS */}

                                {step === PREFERENCES_STEP && (

                                    <>

                                        <p>

                                            Précisez vos intérêts et vos
                                            aspirations professionnelles.

                                        </p>

                                        <div className="v3-aspiration">

                                            <h3>

                                                Quels domaines vous intéressent ?

                                            </h3>

                                            <InterestSelection
                                                selected={profile.interests}
                                                onToggle={toggleInterest}
                                            />

                                        </div>

                                        {preferences.filter(
                                            question => question.id !== 'interests'
                                        ).map(question => (

                                            <div
                                                className="v3-aspiration"
                                                key={question.id}
                                            >

                                                <h3>

                                                    {question.label}

                                                </h3>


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


                                                {/* SELECTION MULTIPLE */}

                                                {question.type === 'multiple' && (

                                                    <MultipleSelection
                                                        options={question.options}
                                                        selected={
                                                            profile.preferences[question.id] || []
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

                                        <div className="v3-note">

                                            <I.Info size={20} />

                                            <p>

                                                Vos aspirations complètent votre profil.
                                                Les domaines d'intérêt et les objectifs
                                                professionnels contribuent au score
                                                d'affinité, distinct du score de
                                                couverture des compétences.

                                            </p>

                                        </div>

                                    </>

                                )}


                                {/* 21.12. RECAPITULATIF DES REPONSES */}

                                {step === SUMMARY_STEP && (

                                    <>

                                        <p>

                                            Vérifiez vos réponses avant
                                            de lancer l’analyse sémantique.

                                        </p>


                                        {/* INFORMATIONS GENERALES */}

                                        <div className="v3-summary-box">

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
                                                onClick={() => goToStep(GENERAL_STEP)}
                                            >

                                                <I.Pencil size={16} />

                                                Modifier

                                            </button>

                                        </div>


                                        {/* RECAPITULATIF DES COMPETENCES */}

                                        <div className="v3-summary-box">

                                            <h2>

                                                Vos compétences

                                            </h2>

                                            <p>

                                                {chosenTools.length} outil(s) sélectionné(s)

                                            </p>

                                            <div className="v3-tags">

                                                {chosenTools.map(tool => (

                                                    <span
                                                        className="v3-static-tag"
                                                        key={tool.id}
                                                    >

                                                        {tool.name}

                                                    </span>

                                                ))}

                                            </div>

                                            <h3>

                                                Domaines d'intérêt

                                            </h3>

                                            <div className="v3-tags">

                                                {profile.interests.length === 0 ? (

                                                    <p>

                                                        Aucun domaine renseigné.

                                                    </p>

                                                ) : (

                                                    profile.interests.map(id => (

                                                        <span
                                                            className="v3-static-tag"
                                                            key={id}
                                                        >

                                                            {domainById[id]?.name}

                                                        </span>

                                                    ))

                                                )}

                                            </div>

                                            <button
                                                className="secondary"
                                                onClick={() => goToStep(SKILLS_STEP)}
                                            >

                                                <I.Pencil size={16} />

                                                Modifier

                                            </button>

                                        </div>


                                        {/* RECAPITULATIF DES EXPERIENCES */}

                                        <div className="v3-summary-box">

                                            <h2>

                                                Vos expériences

                                            </h2>

                                            {prioritizedTools.map(tool => {

                                                const details =

                                                    profile.toolDetails[tool.id] ||

                                                    initialToolDetails();

                                                const levelLabel = levels.find(

                                                    level =>
                                                        level.value === details.level

                                                )?.label;

                                                return (

                                                    <article
                                                        className="tile recap"
                                                        key={tool.id}
                                                    >

                                                        <div>

                                                            <strong>

                                                                {tool.name}

                                                            </strong>

                                                            <p>

                                                                <strong>

                                                                    Usages :

                                                                </strong>

                                                                {' '}

                                                                {
                                                                    details.uses.join(' · ') ||
                                                                    'Non renseignés'
                                                                }

                                                            </p>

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

                                                                    Exemple :

                                                                </strong>

                                                                {' '}

                                                                {
                                                                    details.example ||
                                                                    'Aucun exemple renseigné'
                                                                }

                                                            </p>

                                                        </div>

                                                    </article>

                                                );

                                            })}

                                            <button
                                                className="secondary"
                                                onClick={() =>
                                                    goToStep(EXPERIENCE_STEP)
                                                }
                                            >

                                                <I.Pencil size={16} />

                                                Modifier

                                            </button>

                                        </div>


                                        {/* RECAPITULATIF DES PROJETS */}

                                        <div className="v3-summary-box">

                                            <h2>

                                                Vos projets

                                            </h2>

                                            <article className="tile">

                                                <p
                                                    style={{
                                                        whiteSpace: 'pre-wrap'
                                                    }}
                                                >

                                                    {
                                                        profile.projects ||
                                                        'Aucun projet renseigné.'
                                                    }

                                                </p>

                                            </article>

                                            <button
                                                className="secondary"
                                                onClick={() =>
                                                    goToStep(PROJECTS_STEP)
                                                }
                                            >

                                                <I.Pencil size={16} />

                                                Modifier

                                            </button>

                                        </div>


                                        {/* RECAPITULATIF DES ASPIRATIONS */}

                                        <div className="v3-summary-box">

                                            <h2>

                                                Vos aspirations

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

                                                <I.Pencil size={16} />

                                                Modifier

                                            </button>

                                        </div>


                                        {/* PROFIL TRANSMIS AU NLP */}

                                        <h2>

                                            Préparation de l'analyse

                                        </h2>

                                        <article className="tile">

                                            <strong>

                                                Votre profil est prêt à être analysé.

                                            </strong>

                                            <p>

                                                L'intégralité de votre profil sera
                                                transmise au moteur NLP : informations
                                                générales, compétences, usages,
                                                niveaux de maîtrise, expériences,
                                                projets et aspirations.

                                            </p>

                                            <p>

                                                Le moteur identifiera les informations
                                                utiles au calcul des recommandations.

                                            </p>

                                        </article>

                                        <details>

                                            <summary>

                                                Voir le profil transmis au moteur NLP

                                            </summary>

                                            <pre
                                                style={{
                                                    whiteSpace: 'pre-wrap',
                                                    overflowWrap: 'anywhere'
                                                }}
                                            >

                                                {
                                                    JSON.stringify(
                                                        { profile },
                                                        null,
                                                        4
                                                    )
                                                }

                                            </pre>

                                        </details>

                                    </>

                                )}


                                {/* 21.13. RESULTATS NLP */}

                                {step === RESULTS_STEP && (

                                    <>

                                        <h2>

                                            Recommandation des métiers par le NLP

                                        </h2>

                                        <p>

                                            Les scores représentent une
                                            couverture sémantique des
                                            compétences ESCO et non une
                                            probabilité d’employabilité.

                                        </p>

                                        {!job ? (

                                            <article className="tile">

                                                <h3>

                                                    Aucune correspondance suffisante

                                                </h3>

                                                <p>

                                                    Complétez vos expériences et
                                                    vos projets afin d’affiner
                                                    les recommandations.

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


                                {/* 21.14. GESTION DES ERREURS */}

                                {error && (

                                    <p
                                        role="alert"
                                        className="error v3-error"
                                    >

                                        {error}

                                    </p>

                                )}


                                {/* 21.15. BOUTONS DE NAVIGATION */}

                                <div className="actions v3-actions">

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
                                            onClick={nextStep}
                                        >

                                            Suivant

                                            <I.ArrowRight size={17} />

                                        </button>

                                    ) : step === SUMMARY_STEP ? (

                                        <button
                                            className="primary"
                                            onClick={analyzeProfile}
                                            disabled={busy}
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


            {/* 21.16. PIED DE PAGE */}

            <footer>

                Career Match · Projet NLP · Référentiel ESCO

            </footer>

        </>

    );
}


// 22. DEMARRAGE DE L'APPLICATION REACT

createRoot(
    document.getElementById('root')
).render(
    <App />
);