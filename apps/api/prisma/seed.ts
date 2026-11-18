import * as companiesRepository from '../src/modules/companies/companies.repository.js';
import type { CreateCompanyInput } from '../src/modules/companies/companies.schemas.js';
import * as identityRepository from '../src/modules/identity/identity.repository.js';
import { hashPassword } from '../src/modules/identity/identity.service.js';
import { disconnectDatabase } from '../src/shared/db/prisma.js';

/**
 * Sample data for development: `pnpm db:seed`.
 * Creates a demo account (SPEC R160) that owns fictional companies.
 * Running the seed twice creates no duplicate: what already exists is skipped (SPEC R92).
 */
const DEMO_USER = { email: 'demo@example.com', name: 'Demo', password: 'demo-password' };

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

const user =
  (await identityRepository.findUserByEmail(DEMO_USER.email)) ??
  (await identityRepository.createUser({
    email: DEMO_USER.email,
    name: DEMO_USER.name,
    passwordHash: await hashPassword(DEMO_USER.password),
  }));
// Only possible if another process creates the same account during the seed.
if (user === identityRepository.DUPLICATE_EMAIL)
  throw new Error('Demo user created twice, run the seed again');

let created = 0;
for (const company of companies) {
  if (await companiesRepository.findByName(user.id, company.name)) continue;
  await companiesRepository.create(user.id, company);
  created++;
}

console.log(
  `Seed done for ${DEMO_USER.email} (password: ${DEMO_USER.password}): ` +
    `${created} companies created, ${companies.length - created} already there.`,
);
await disconnectDatabase();
