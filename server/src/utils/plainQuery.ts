// server/src/utils/plainQuery.ts
// Every /api route reads its query parameters as text, but Express can hand over an array or an
// object. Anything but plain text is refused here, once, before a route sees it.

import type { Request, Response, NextFunction } from 'express';

export const plainQuery = (req: Request, res: Response, next: NextFunction) => {
  if (Object.values(req.query).every((value) => typeof value === 'string')) return next();
  return res.status(400).json({ error: 'Each query parameter can be given only once' });
};
