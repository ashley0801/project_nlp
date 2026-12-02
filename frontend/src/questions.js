// 1. IMPORTATION DU QUESTIONNAIRE

import questionnaire from '../../data/questionnaire.json';

// 2. INFORMATIONS GENERALES

export const general = questionnaire.general;

// 3. ECHELLE DE MAITRISE

export const levels = questionnaire.levels;

// 4. CONTEXTES D'EXPERIENCE

export const experienceContexts = questionnaire.experienceContexts;

// 5. BLOCS DE COMPETENCES

export const blocks = questionnaire.blocks;

// 6. OPTIONS DES QUESTIONS GUIDEES

export const guidedOptions = questionnaire.guidedOptions;

// 7. PREFERENCES PROFESSIONNELLES

export const preferences = questionnaire.preferences;

// 8. CONFIGURATION DE LA PAGE PROJETS

export const projects = questionnaire.projects;

// 9. USAGES SPECIFIQUES DES OUTILS

export const toolUsages = questionnaire.toolUsages;

// 10. USAGES GENERIQUES DES OUTILS

export const defaultToolUsages = questionnaire.defaultToolUsages;

// 11. GENERATION DU CATALOGUE UNIQUE DES OUTILS

export const toolCatalog = Array.from(
    blocks.reduce((catalog, block) => {

        for (const originalName of block.tools) {

            const name = originalName.trim();
            const id = name.toLocaleLowerCase('fr-FR');

            if (!catalog.has(id)) {
                catalog.set(id, {
                    id: id,
                    name: name,
                    domains: []
                });
            }

            if (!catalog.get(id).domains.includes(block.id)) {
                catalog.get(id).domains.push(block.id);
            }
        }

        return catalog;

    }, new Map()).values()
);

// 12. RECUPERATION DES USAGES D'UN OUTIL

export function getToolUsages(tool) {
    return toolUsages[tool.id] || defaultToolUsages;
}