import type { CookieOptions, Response } from 'express';

const OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'none',
};

export function setSessionCookie(
  res: Response,
  token: string,
  maxAgeSeconds: number,
): void {
  res.cookie('token', token, { ...OPTIONS, maxAge: maxAgeSeconds * 1000 });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie('token', OPTIONS);
}
