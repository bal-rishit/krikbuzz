import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../src/models/user.js';

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !email.includes('@')) {
  console.error('Usage: npm run make-admin --workspace server -- <existing-user-email>');
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI must be configured.');
  process.exit(1);
}
try {
  await mongoose.connect(process.env.MONGODB_URI);
  const result = await User.updateOne({ email }, { $set: { role: 'admin' } });
  if (!result.matchedCount) {
    console.error('No account found for that email; sign up first.');
    process.exitCode = 1;
  } else console.log('Account granted admin role. Log in again to get an updated token.');
} finally {
  await mongoose.disconnect();
}
