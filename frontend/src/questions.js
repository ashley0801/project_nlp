// 1. INFORMATIONS GENERALES

export const general = [
    {
        id: 'education',
        label: 'Quel est votre niveau de formation ?',
        options: [
            'Baccalauréat',
            'Bac +2',
            'Bac +3',
            'Bac +4',
            'Bac +5',
            'Doctorat',
            'Autre'
        ]
    },
    {
        id: 'field',
        label: 'Quel est votre domaine de formation ?',
        options: [
            'Informatique',
            'Data Science et Intelligence Artificielle',
            'Mathématiques et statistiques',
            'Cybersécurité',
            'Réseaux et télécommunications',
            'Management et gestion',
            'Autre'
        ]
    },
    {
        id: 'status',
        label: 'Quelle est votre situation actuelle ?',
        options: [
            'Étudiant',
            'Alternant',
            'Salarié',
            "En recherche d'emploi",
            'En reconversion professionnelle',
            'Autre'
        ]
    },
    {
        id: 'experience',
        label: "Combien d'années d'expérience avez-vous en informatique ?",
        options: [
            'Aucune',
            "Moins d'un an",
            '1 à 3 ans',
            '3 à 5 ans',
            '5 à 10 ans',
            'Plus de 10 ans'
        ]
    }
];


// 2. ECHELLE DE MAITRISE

export const levels = [
    {
        value: 1,
        label: 'Aucune connaissance'
    },
    {
        value: 2,
        label: 'Débutant'
    },
    {
        value: 3,
        label: 'Intermédiaire'
    },
    {
        value: 4,
        label: 'Avancé'
    },
    {
        value: 5,
        label: 'Expert'
    }
];


// 3. CONTEXTES D'EXPERIENCE

export const experienceContexts = [
    'Formation académique',
    'Projet personnel',
    'Stage',
    'Alternance',
    'Expérience professionnelle',
    'Autre'
];


// 4. BLOCS DE COMPETENCES

export const blocks = [

    // 4.1. DATA ANALYSIS ET STATISTIQUES

    {
        id: 'data_analysis',
        name: 'Data Analysis et statistiques',
        icon: 'ChartNoAxesCombined',
        description: 'Analyse, exploration et visualisation des données.',

        tools: [
            'Python',
            'R',
            'SQL',
            'Excel',
            'Pandas',
            'NumPy',
            'Power BI',
            'Tableau',
            'Matplotlib',
            'Seaborn'
        ],

        activities: [
            'Nettoyer et préparer des données',
            'Réaliser des analyses statistiques',
            'Explorer des jeux de données',
            'Créer des tableaux de bord',
            'Visualiser des données',
            'Interpréter des indicateurs de performance',
            'Réaliser des tests statistiques'
        ],

        guidedQuestion:
            'Avez-vous déjà analysé un jeu de données pour répondre à une problématique ?',

        openQuestion:
            'Décrivez vos expériences en analyse de données, les méthodes utilisées et les résultats obtenus.'
    },


    // 4.2. IA ET MACHINE LEARNING

    {
        id: 'machine_learning',
        name: 'IA et Machine Learning',
        icon: 'BrainCircuit',
        description: 'Conception et utilisation de modèles intelligents.',

        tools: [
            'Scikit-learn',
            'TensorFlow',
            'Keras',
            'PyTorch',
            'Hugging Face',
            'NLTK',
            'spaCy',
            'OpenCV',
            'MLflow'
        ],

        activities: [
            'Entraîner des modèles de Machine Learning',
            'Réaliser des tâches de classification',
            'Développer des modèles de régression',
            'Appliquer des méthodes de clustering',
            'Développer des réseaux de neurones',
            'Traiter des données textuelles avec le NLP',
            'Traiter des images avec la vision par ordinateur',
            'Évaluer les performances de modèles',
            'Optimiser les hyperparamètres',
            "Utiliser des modèles d'IA générative"
        ],

        guidedQuestion:
            "Avez-vous déjà développé, entraîné ou évalué un modèle d'intelligence artificielle ?",

        openQuestion:
            'Décrivez vos projets en intelligence artificielle, les modèles, les données et les métriques utilisés.'
    },


    // 4.3. DATA ENGINEERING ET BASES DE DONNEES

    {
        id: 'data_engineering',
        name: 'Data Engineering et bases de données',
        icon: 'Database',
        description: 'Collecte, stockage et traitement des données.',

        tools: [
            'SQL',
            'PostgreSQL',
            'MySQL',
            'MongoDB',
            'Apache Spark',
            'Apache Kafka',
            'Hadoop',
            'Airflow',
            'S3',
            'Hive',
            'dbt'
        ],

        activities: [
            'Concevoir des bases de données',
            'Écrire des requêtes SQL',
            'Construire des pipelines ETL ou ELT',
            'Traiter des données distribuées',
            'Intégrer plusieurs sources de données',
            'Gérer des entrepôts de données',
            'Optimiser des requêtes',
            'Contrôler la qualité des données',
            'Traiter des flux de données en temps réel'
        ],

        guidedQuestion:
            'Avez-vous déjà construit un pipeline de données ou administré une base de données ?',

        openQuestion:
            'Décrivez vos expériences en collecte, stockage, transformation et traitement des données.'
    },


    // 4.4. DEVELOPPEMENT LOGICIEL

    {
        id: 'software_development',
        name: 'Développement logiciel',
        icon: 'Code2',
        description: "Conception et développement d'applications.",

        tools: [
            'Python',
            'Java',
            'JavaScript',
            'TypeScript',
            'C',
            'C++',
            'C#',
            'HTML',
            'CSS',
            'React',
            'Angular',
            'Node.js',
            'Flask',
            'Django',
            'FastAPI',
            'Git'
        ],

        activities: [
            'Développer des applications web',
            'Développer des applications mobiles',
            'Concevoir des API REST',
            'Développer des interfaces utilisateur',
            'Programmer des services backend',
            'Réaliser des tests logiciels',
            'Corriger des erreurs de programmation',
            'Concevoir une architecture logicielle',
            'Maintenir des applications existantes'
        ],

        guidedQuestion:
            'Avez-vous déjà développé une application ou participé à un projet logiciel ?',

        openQuestion:
            'Décrivez les applications que vous avez développées, les langages et les architectures utilisés.'
    },


    // 4.5. CLOUD, SYSTEMES ET DEVOPS

    {
        id: 'cloud_devops',
        name: 'Cloud, systèmes et DevOps',
        icon: 'Cloud',
        description: 'Infrastructure, déploiement et automatisation.',

        tools: [
            'Linux',
            'Windows Server',
            'Docker',
            'Kubernetes',
            'AWS',
            'Azure',
            'Google Cloud',
            'Terraform',
            'Ansible',
            'Jenkins',
            'GitHub Actions',
            'Prometheus',
            'Grafana'
        ],

        activities: [
            'Administrer des systèmes informatiques',
            'Déployer des applications dans le cloud',
            'Conteneuriser des applications',
            'Orchestrer des conteneurs',
            'Automatiser des déploiements',
            'Construire des pipelines CI/CD',
            'Surveiller des infrastructures',
            'Gérer des ressources cloud',
            'Automatiser la configuration des systèmes'
        ],

        guidedQuestion:
            'Avez-vous déjà déployé une application sur une infrastructure cloud ou conteneurisée ?',

        openQuestion:
            'Décrivez vos expériences en administration système, cloud, conteneurisation et automatisation.'
    },


    // 4.6. CYBERSECURITE ET RESEAUX

    {
        id: 'cybersecurity',
        name: 'Cybersécurité et réseaux',
        icon: 'ShieldCheck',
        description: 'Protection des systèmes, données et réseaux.',

        tools: [
            'Wireshark',
            'Nmap',
            'Burp Suite',
            'Kali Linux',
            'Splunk',
            'Wazuh',
            'OpenSSL',
            'Cisco Packet Tracer'
        ],

        activities: [
            'Analyser le trafic réseau',
            'Identifier des vulnérabilités',
            'Réaliser des audits de sécurité',
            'Configurer des réseaux informatiques',
            'Gérer les identités et les accès',
            'Détecter des incidents de sécurité',
            'Sécuriser des applications',
            'Mettre en place des politiques de sécurité',
            'Protéger des données sensibles'
        ],

        guidedQuestion:
            'Avez-vous déjà réalisé une analyse de sécurité ou configuré un réseau informatique ?',

        openQuestion:
            'Décrivez vos expériences en cybersécurité, administration réseau et protection des systèmes.'
    },


    // 4.7. GESTION DE PROJET ET ANALYSE METIER

    {
        id: 'project_management',
        name: 'Gestion de projet et analyse métier',
        icon: 'Workflow',
        description: 'Pilotage de projets et analyse des besoins.',

        tools: [
            'Jira',
            'Trello',
            'Notion',
            'Confluence',
            'Microsoft Project',
            'Excel',
            'Figma',
            'Microsoft Visio'
        ],

        activities: [
            'Analyser les besoins des utilisateurs',
            'Rédiger des spécifications fonctionnelles',
            'Planifier un projet informatique',
            'Coordonner une équipe',
            'Appliquer les méthodes Agile ou Scrum',
            "Gérer les risques d'un projet",
            'Suivre des indicateurs de performance',
            'Modéliser des processus métier',
            'Présenter des solutions à des clients'
        ],

        guidedQuestion:
            "Avez-vous déjà participé au pilotage ou à la conception fonctionnelle d'un projet ?",

        openQuestion:
            "Décrivez vos expériences en gestion de projet, analyse des besoins et coordination d'équipe."
    },


    // 4.8. COMPETENCES TRANSVERSALES

    {
        id: 'soft_skills',
        name: 'Compétences transversales',
        icon: 'Users',
        description: 'Compétences professionnelles non techniques.',

        tools: [
            'Microsoft Teams',
            'Slack',
            'PowerPoint',
            'Google Workspace',
            'Microsoft Office'
        ],

        activities: [
            'Travailler en équipe',
            'Communiquer avec des interlocuteurs techniques',
            'Présenter des résultats',
            'Résoudre des problèmes complexes',
            'Rédiger de la documentation technique',
            'Organiser et prioriser des tâches',
            'Former ou accompagner des collaborateurs',
            'Effectuer une veille technologique',
            "S'adapter à de nouvelles technologies"
        ],

        guidedQuestion:
            'Avez-vous déjà collaboré avec une équipe sur un projet académique ou professionnel ?',

        openQuestion:
            'Décrivez des situations dans lesquelles vous avez mobilisé vos compétences relationnelles, organisationnelles ou de résolution de problèmes.'
    }
];


// 5. OPTIONS DES QUESTIONS GUIDEES

export const guidedOptions = [
    'Oui',
    'Non'
];


// 6. PREFERENCES PROFESSIONNELLES

export const preferences = [
    {
        id: 'interests',
        label: 'Quels domaines vous intéressent le plus ?',
        type: 'multiple',
        options: blocks.map(block => block.name)
    },
    {
        id: 'work_environment',
        label: 'Dans quel environnement souhaitez-vous travailler ?',
        type: 'single',
        options: [
            'Startup',
            'Grande entreprise',
            'Cabinet de conseil',
            'Laboratoire de recherche',
            'Secteur public',
            'Indépendant',
            'Sans préférence'
        ]
    },
    {
        id: 'career_goals',
        label: 'Quels sont vos objectifs professionnels ?',
        type: 'textarea'
    },
    {
        id: 'learning_goals',
        label: 'Quelles compétences souhaitez-vous développer ?',
        type: 'textarea'
    }
];