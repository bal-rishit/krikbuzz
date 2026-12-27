import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80
    },
    role: {
      type: String,
      enum: ['fan', 'admin'],
      default: 'fan',
      required: true
    }
  },
  { timestamps: true, versionKey: false }
);

export const User = mongoose.model('User', userSchema);
