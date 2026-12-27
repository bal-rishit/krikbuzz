import mongoose from 'mongoose';

const predictionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true, ref: 'User' },
    matchId: { type: String, required: true, immutable: true },
    cycleStart: { type: Number, default: 1, required: true },
    innings: { type: Number, required: true, immutable: true },
    over: { type: Number, required: true, immutable: true },
    bucket: { type: String, required: true, enum: ['0-5', '6-10', '11+'], immutable: true },
    actualBucket: { type: String, default: null },
    points: { type: Number, default: null },
    resolvedAt: { type: Date, default: null }
  },
  { timestamps: true, versionKey: false }
);

predictionSchema.index({ userId: 1, matchId: 1, cycleStart: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, innings: 1, over: 1 });

export const Prediction = mongoose.model('Prediction', predictionSchema);
