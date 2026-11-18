import type { FastifyReply, FastifyRequest } from 'fastify';
import { currentUserId } from '../../shared/http/auth.js';
import { REFRESH_COOKIE, refreshCookieOptions } from './identity.cookies.js';
import { toAuthResponse, toRefreshResponse, toUserResponse } from './identity.presenter.js';
import type { LoginInput, RegisterInput, UpdateMeInput, UserResponse } from './identity.schemas.js';
import * as identityService from './identity.service.js';
import type { Session } from './identity.service.js';

/**
 * Controller: HTTP only (SPEC R14).
 * Here HTTP includes how the identity travels: signing the access token
 * (`reply.jwtSign`) and writing the refresh cookie (`reply.setCookie`).
 */

export async function register(
  request: FastifyRequest<{ Body: RegisterInput }>,
  reply: FastifyReply,
) {
  const session = await identityService.register(request.body);
  return sendSession(reply.status(201), session);
}

export async function login(request: FastifyRequest<{ Body: LoginInput }>, reply: FastifyReply) {
  const session = await identityService.login(request.body);
  return sendSession(reply, session);
}

export async function refresh(request: FastifyRequest, reply: FastifyReply) {
  const session = await identityService.refresh(request.cookies[REFRESH_COOKIE]);
  const accessToken = await reply.jwtSign({ sub: session.user.id });
  reply.setCookie(REFRESH_COOKIE, session.refreshToken, refreshCookieOptions());
  return reply.send(toRefreshResponse(accessToken));
}

export async function logout(request: FastifyRequest, reply: FastifyReply) {
  await identityService.logout(request.cookies[REFRESH_COOKIE]);
  // To delete a cookie, the browser needs the same path as when it was set.
  reply.clearCookie(REFRESH_COOKIE, { path: refreshCookieOptions().path });
  return reply.status(204).send();
}

export async function getMe(request: FastifyRequest): Promise<UserResponse> {
  const user = await identityService.getUser(currentUserId(request));
  return toUserResponse(user);
}

export async function updateMe(
  request: FastifyRequest<{ Body: UpdateMeInput }>,
): Promise<UserResponse> {
  const user = await identityService.updateMe(currentUserId(request), request.body);
  return toUserResponse(user);
}

/**
 * Register and login answer the same way (SPEC R120, R123): the user and a
 * fresh access token in the body, the refresh token in the cookie.
 * `jwtSign` puts `sub` in the token and adds `iat` (issued at) and `exp`.
 */
async function sendSession(reply: FastifyReply, session: Session) {
  const accessToken = await reply.jwtSign({ sub: session.user.id });
  reply.setCookie(REFRESH_COOKIE, session.refreshToken, refreshCookieOptions());
  return reply.send(toAuthResponse(session.user, accessToken));
}
