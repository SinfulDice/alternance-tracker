import { definePermissions } from '../../../shared/domain/permissions.js';

/**
 * The permissions of the identity context (SPEC R300): managing the accounts.
 * The bit numbers come from the registry of R300 and NEVER change. Bit 2 is
 * reserved for the future documents module, so identity starts at bit 3.
 */
export const IDENTITY_PERMISSIONS = definePermissions({
  USERS_READ: 3,
  USERS_MANAGE: 4,
});
