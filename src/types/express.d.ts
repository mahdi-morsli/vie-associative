import type { UserDocument } from '../models/User';

declare global {
  namespace Express {
    interface Request {
      user?: UserDocument | null;
    }
  }
}

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    csrfToken?: string;
    flash?: { type: 'success' | 'error' | 'info'; message: string }[];
  }
}

export {};
