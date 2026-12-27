import { verifyAccessToken } from '../utils/auth.js';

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
  return (request, response, next) => {
    if (request.auth?.role !== role) {
      return response.status(403).json({ error: 'Insufficient permissions' });
    }

    return next();
  };
}
