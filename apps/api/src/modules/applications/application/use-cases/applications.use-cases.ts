import type { ApplicationsDeps } from '../applications.deps.js';
import { makeChangeStatus } from './change-status.js';
import { makeCreateApplication } from './create-application.js';
import { makeDeleteApplication } from './delete-application.js';
import { makeGetApplication } from './get-application.js';
import { makeGetHistory } from './get-history.js';
import { makeListApplications } from './list-applications.js';
import { makeUndoStatus } from './undo-status.js';
import { makeUpdateApplication } from './update-application.js';

/** Every use case of the applications module, built from the same ports (SPEC R18). */
export function makeApplicationsUseCases(deps: ApplicationsDeps) {
  return {
    listApplications: makeListApplications(deps),
    getApplication: makeGetApplication(deps),
    createApplication: makeCreateApplication(deps),
    updateApplication: makeUpdateApplication(deps),
    deleteApplication: makeDeleteApplication(deps),
    changeStatus: makeChangeStatus(deps),
    undoStatus: makeUndoStatus(deps),
    getHistory: makeGetHistory(deps),
  };
}

export type ApplicationsUseCases = ReturnType<typeof makeApplicationsUseCases>;
