import mongoose from 'mongoose';

const chatMessageSchema = new mongoose.Schema({
  matchId: { type: String, required: true },
  cycleStart: { type: Number, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'User' },
  name: { type: String, required: true },
  text: { type: String, required: true, maxlength: 500 }
}, { timestamps: true, versionKey: false });

chatMessageSchema.index({ matchId: 1, cycleStart: 1, createdAt: -1 });
export const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);
