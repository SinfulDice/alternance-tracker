import * as companiesRepository from '../src/modules/companies/companies.repository.js';
import type { CreateCompanyInput } from '../src/modules/companies/companies.schemas.js';
import { disconnectDatabase } from '../src/shared/db/prisma.js';

/**
 * Sample data for development: `pnpm db:seed`.
 * All these companies are fictional. Running the seed twice creates no
 * duplicate: a company whose name already exists is skipped (SPEC R92).
 */
const companies: CreateCompanyInput[] = [
  {
    name: 'Garonne Digital',
    sector: 'Agence web',
    city: 'Bordeaux',
    website: 'https://garonne-digital.example',
    size: 'PME',
    notes: 'Stack Node.js / React. Recrute des alternants chaque année.',
  },
  {
    name: 'Chartrons Studio',
    sector: 'Jeu vidéo',
    city: 'Bordeaux',
    website: 'https://chartrons-studio.example',
    size: 'TPE',
  },
  {
    name: 'Atelier Darwin',
    sector: 'Design produit',
    city: 'Bordeaux',
    size: 'TPE',
    notes: 'Petite équipe, plutôt profils fullstack.',
  },
  {
    name: 'Aquitaine Systèmes',
    sector: 'ESN',
    city: 'Mérignac',
    website: 'https://aquitaine-systemes.example',
    size: 'ETI',
    notes: 'Missions chez des clients aéronautiques.',
  },
  {
    name: 'Mériadeck Assurances',
    sector: 'Assurance',
    city: 'Bordeaux',
    website: 'https://meriadeck-assurances.example',
    size: 'GE',
  },
  {
    name: 'Pessac Robotics',
    sector: 'Robotique',
    city: 'Pessac',
    website: 'https://pessac-robotics.example',
    size: 'PME',
  },
  {
    name: 'Talence Data Lab',
    sector: 'Data / IA',
    city: 'Talence',
    size: 'PME',
    notes: 'Proche du campus, beaucoup de Python.',
  },
  {
    name: 'Bassin Logistique',
    sector: 'Logistique',
    city: 'Bègles',
    size: 'ETI',
  },
];

let created = 0;
for (const company of companies) {
  if (await companiesRepository.findByName(company.name)) continue;
  await companiesRepository.create(company);
  created++;
}

console.log(`Seed done: ${created} created, ${companies.length - created} already there.`);
await disconnectDatabase();
