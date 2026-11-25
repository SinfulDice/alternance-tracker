import { createCompanySchema } from '../src/modules/companies/application/companies.schemas.js';
import { createCompany } from '../src/modules/companies/domain/company.js';
import { prismaCompanyRepository } from '../src/modules/companies/infrastructure/prisma-company.repository.js';
import { DUPLICATE_EMAIL } from '../src/modules/identity/application/user.repository.js';
import {
  emailSchema,
  passwordSchema,
  registerUser,
  userNameSchema,
} from '../src/modules/identity/domain/user.js';
import { argon2PasswordHasher } from '../src/modules/identity/infrastructure/argon2-password-hasher.js';
import { prismaUserRepository } from '../src/modules/identity/infrastructure/prisma-user.repository.js';
import { disconnectDatabase } from '../src/shared/infrastructure/db/prisma.js';
import { systemClock } from '../src/shared/infrastructure/system-clock.js';
import { uuidGenerator } from '../src/shared/infrastructure/uuid-generator.js';

/**
 * Sample data for development: `pnpm db:seed`.
 * Creates a demo account (SPEC R160) that owns fictional companies.
 * Running the seed twice creates no duplicate: what already exists is skipped (SPEC R92).
 *
 * The entities are built by the domain (so the data follows the same rules as
 * through the API) and saved by the adapters directly: no use case runs, so
 * no event is published and no mail is sent (SPEC R176).
 */
const DEMO_USER = { email: 'demo@example.com', name: 'Demo', password: 'demo-password' };

// Raw data, checked below by the same schema as the API (SPEC R61-R65).
const companies = [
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

const demoEmail = emailSchema.parse(DEMO_USER.email);
let user = await prismaUserRepository.findByEmail(demoEmail);
if (!user) {
  user = registerUser({
    id: uuidGenerator.newId(),
    email: demoEmail,
    name: userNameSchema.parse(DEMO_USER.name),
    passwordHash: await argon2PasswordHasher.hash(passwordSchema.parse(DEMO_USER.password)),
    now: systemClock.now(),
  });
  // Only possible if another process creates the same account during the seed.
  if ((await prismaUserRepository.insert(user)) === DUPLICATE_EMAIL) {
    throw new Error('Demo user created twice, run the seed again');
  }
}

let created = 0;
for (const raw of companies) {
  const fields = createCompanySchema.parse(raw);
  if (await prismaCompanyRepository.findByName(user.id, fields.name)) continue;
  await prismaCompanyRepository.insert(
    createCompany({ id: uuidGenerator.newId(), userId: user.id, fields, now: systemClock.now() }),
  );
  created++;
}

console.log(
  `Seed done for ${DEMO_USER.email} (password: ${DEMO_USER.password}): ` +
    `${created} companies created, ${companies.length - created} already there.`,
);
await disconnectDatabase();
