import { verifyAccessToken } from '../utils/auth.js';
import { User } from '../models/user.js';

export function requireAuth(request, response, next) {
  const header = request.get('authorization');
  const [scheme, token] = header?.split(' ') ?? [];

  if (scheme !== 'Bearer' || !token) {
    return response.status(401).json({ error: 'Authentication required' });
  }

  try {
    request.auth = verifyAccessToken(token);
    return next();
  } catch {
    return response.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function requireRole(role) {
  return async (request, response, next) => {
    try {
      const user = await User.findById(request.auth?.sub).select('role').lean();
      if (!user || user.role !== role) return response.status(403).json({ error: 'Insufficient permissions' });
      return next();
    } catch (error) { return next(error); }
  };
}
