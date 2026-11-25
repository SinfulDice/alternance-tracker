import { z } from 'zod';
import { createCompanySchema } from '../src/modules/companies/application/companies.schemas.js';
import { createCompany } from '../src/modules/companies/domain/company.js';
import { prismaCompanyRepository } from '../src/modules/companies/infrastructure/prisma-company.repository.js';
import { DUPLICATE_EMAIL } from '../src/modules/identity/application/user.repository.js';
import { ROLES } from '../src/modules/identity/domain/role.js';
import {
  changeRole,
  emailSchema,
  passwordSchema,
  registerUser,
  userNameSchema,
  type User,
} from '../src/modules/identity/domain/user.js';
import { argon2PasswordHasher } from '../src/modules/identity/infrastructure/argon2-password-hasher.js';
import { prismaUserRepository } from '../src/modules/identity/infrastructure/prisma-user.repository.js';
import { disconnectDatabase } from '../src/shared/infrastructure/db/prisma.js';
import { systemClock } from '../src/shared/infrastructure/system-clock.js';
import { uuidGenerator } from '../src/shared/infrastructure/uuid-generator.js';

/**
 * Sample data for development: `pnpm db:seed`.
 * Creates a READ-ONLY demo account (SPEC R160, R316) that owns fictional
 * companies, and an admin if ADMIN_EMAIL and ADMIN_PASSWORD are set (SPEC R317).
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

/**
 * SPEC R317: read by the seed only, never by the API. Both optional: without
 * them, no admin is created. An empty value counts as absent.
 */
const adminEnv = z
  .object({
    ADMIN_EMAIL: emailSchema.optional(),
    ADMIN_PASSWORD: passwordSchema.optional(),
  })
  .parse({
    ADMIN_EMAIL: process.env.ADMIN_EMAIL || undefined,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || undefined,
  });

/**
 * Finds the account, or creates it with this password. Then gives it the
 * `role`, without touching its password (SPEC R317).
 */
async function ensureAccount(
  rawEmail: string,
  name: string,
  password: string,
  role: 'demo' | 'admin',
): Promise<User> {
  const email = emailSchema.parse(rawEmail);
  let user = await prismaUserRepository.findByEmail(email);
  if (!user) {
    user = registerUser({
      id: uuidGenerator.newId(),
      email,
      name: userNameSchema.parse(name),
      passwordHash: await argon2PasswordHasher.hash(passwordSchema.parse(password)),
      now: systemClock.now(),
    });
    // Only possible if another process creates the same account during the seed.
    if ((await prismaUserRepository.insert(user)) === DUPLICATE_EMAIL) {
      throw new Error(`${rawEmail} created twice, run the seed again`);
    }
  }
  if (user.permissions !== ROLES[role]) {
    user = changeRole(user, role, systemClock.now());
    await prismaUserRepository.update(user);
  }
  return user;
}

// SPEC R316: the demo account is read only, so a demonstration cannot break its data.
const user = await ensureAccount(DEMO_USER.email, DEMO_USER.name, DEMO_USER.password, 'demo');

let adminLine = 'no admin (set ADMIN_EMAIL and ADMIN_PASSWORD to create one)';
if (adminEnv.ADMIN_EMAIL && adminEnv.ADMIN_PASSWORD) {
  await ensureAccount(adminEnv.ADMIN_EMAIL, 'Admin', adminEnv.ADMIN_PASSWORD, 'admin');
  adminLine = `admin: ${adminEnv.ADMIN_EMAIL}`;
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
  `Seed done for ${DEMO_USER.email} (password: ${DEMO_USER.password}, read only): ` +
    `${created} companies created, ${companies.length - created} already there; ${adminLine}.`,
);
await disconnectDatabase();
