import type { CookieSerializeOptions } from '@fastify/cookie';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { currentActor } from '../../../../shared/interface/http/auth.js';
import { sendData, sendPage } from '../../../../shared/interface/http/responses.js';
import type { SignedIn } from '../../application/identity.deps.js';
import type { IdentityUseCases } from '../../application/use-cases/identity.use-cases.js';
import { REFRESH_COOKIE } from './identity.cookies.js';
import {
  toAuthResponse,
  toRefreshResponse,
  toUserListResponse,
  toUserResponse,
} from './identity.presenter.js';

/**
 * Controller: HTTP only (SPEC R14).
 * Here HTTP includes how the identity travels: signing the access token
 * (`reply.jwtSign`) and writing the refresh cookie (`reply.setCookie`).
 * The raw body goes to the use case, which validates it (SPEC R38).
 */
export function makeIdentityController(
  useCases: IdentityUseCases,
  cookieOptions: CookieSerializeOptions,
) {
  /**
   * Register and login answer the same way (SPEC R120, R123): the user and a
   * fresh access token in `data`, the refresh token in the cookie.
   * `jwtSign` puts `sub` in the token and adds `iat` (issued at) and `exp`.
   */
  async function sendSignedIn(reply: FastifyReply, signedIn: SignedIn, statusCode: 200 | 201) {
    const accessToken = await reply.jwtSign({ sub: signedIn.user.id });
    reply.setCookie(REFRESH_COOKIE, signedIn.refreshToken, cookieOptions);
    return sendData(reply, toAuthResponse(signedIn.user, accessToken), statusCode);
  }

  return {
    async register(request: FastifyRequest, reply: FastifyReply) {
      return sendSignedIn(reply, await useCases.register(request.body), 201);
    },

    async login(request: FastifyRequest, reply: FastifyReply) {
      return sendSignedIn(reply, await useCases.login(request.body), 200);
    },

    async refresh(request: FastifyRequest, reply: FastifyReply) {
      const signedIn = await useCases.refreshSession(request.cookies[REFRESH_COOKIE]);
      const accessToken = await reply.jwtSign({ sub: signedIn.user.id });
      reply.setCookie(REFRESH_COOKIE, signedIn.refreshToken, cookieOptions);
      return sendData(reply, toRefreshResponse(accessToken));
    },

    async logout(request: FastifyRequest, reply: FastifyReply) {
      await useCases.logout(request.cookies[REFRESH_COOKIE]);
      // To delete a cookie, the browser needs the same path as when it was set.
      reply.clearCookie(REFRESH_COOKIE, { path: cookieOptions.path });
      return sendData(reply, null); // SPEC R29, R133: { data: null, meta }
    },

    async getMe(request: FastifyRequest, reply: FastifyReply) {
      const user = await useCases.getMe(currentActor(request));
      return sendData(reply, toUserResponse(user));
    },

    async updateMe(request: FastifyRequest, reply: FastifyReply) {
      const user = await useCases.updateMe(currentActor(request), request.body);
      return sendData(reply, toUserResponse(user));
    },

    // --- administration (SPEC R311, R312): the use cases check the permissions ---

    async listUsers(request: FastifyRequest, reply: FastifyReply) {
      const page = await useCases.listUsers(currentActor(request), request.query);
      return sendPage(reply, toUserListResponse(page));
    },

    async changeUserRole(request: FastifyRequest, reply: FastifyReply) {
      const user = await useCases.changeUserRole(
        currentActor(request),
        request.params,
        request.body,
      );
      return sendData(reply, toUserResponse(user));
    },
  };
}

export type IdentityController = ReturnType<typeof makeIdentityController>;
