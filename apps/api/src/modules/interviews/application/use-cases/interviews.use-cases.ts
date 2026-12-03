import type { InterviewsDeps } from '../interviews.deps.js';
import { makeCreateInterview } from './create-interview.js';
import { makeDeleteInterview } from './delete-interview.js';
import { makeGetInterview } from './get-interview.js';
import { makeListApplicationInterviews } from './list-application-interviews.js';
import { makeListInterviews } from './list-interviews.js';
import { makeUpdateInterview } from './update-interview.js';

/** Every use case of the interviews module, built from the same ports (SPEC R18). */
export function makeInterviewsUseCases(deps: InterviewsDeps) {
  return {
    listInterviews: makeListInterviews(deps),
    listApplicationInterviews: makeListApplicationInterviews(deps),
    getInterview: makeGetInterview(deps),
    createInterview: makeCreateInterview(deps),
    updateInterview: makeUpdateInterview(deps),
    deleteInterview: makeDeleteInterview(deps),
  };
}

export type InterviewsUseCases = ReturnType<typeof makeInterviewsUseCases>;
