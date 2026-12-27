import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/user.js';
import { createAccessToken, publicUser } from '../utils/auth.js';

export const authRouter = Router();

function validCredentials({ email, password, name }, includeName) {
  if (typeof email !== 'string' || !email.includes('@') || email.length > 254) return false;
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) return false;
  if (includeName && (typeof name !== 'string' || !name.trim() || name.length > 80)) return false;
  return true;
}

authRouter.post('/signup', async (request, response, next) => {
  try {
    const { email, password, name } = request.body ?? {};
    if (!validCredentials({ email, password, name }, true)) {
      return response.status(400).json({ error: 'Provide a valid email, name, and password of at least 8 characters' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.exists({ email: normalizedEmail });
    if (existing) {
      return response.status(409).json({ error: 'An account with this email already exists' });
    }

    const user = await User.create({
      email: normalizedEmail,
      name: name.trim(),
      passwordHash: await bcrypt.hash(password, 12),
      role: 'fan'
    });

    return response.status(201).json({ token: createAccessToken(user), user: publicUser(user) });
  } catch (error) {
    if (error?.code === 11000) {
      return response.status(409).json({ error: 'An account with this email already exists' });
    }
    return next(error);
  }
});

authRouter.post('/login', async (request, response, next) => {
  try {
    const { email, password } = request.body ?? {};
    if (!validCredentials({ email, password }, false)) {
      return response.status(400).json({ error: 'Provide a valid email and password' });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return response.status(401).json({ error: 'Invalid email or password' });
    }

    return response.status(200).json({ token: createAccessToken(user), user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});
