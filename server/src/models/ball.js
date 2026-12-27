import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, immutable: true },
    seq: { type: Number, required: true, immutable: true },
    innings: { type: Number, required: true, immutable: true },
    over: { type: Number, required: true, immutable: true },
    ballInOver: { type: Number, required: true, immutable: true },
    isLegal: { type: Boolean, required: true, immutable: true },
    batRuns: { type: Number, required: true, min: 0, max: 6, immutable: true },
    extras: { type: Number, default: 0, min: 0, immutable: true },
    extraType: { type: String, enum: ['none', 'wide', 'no-ball', 'bye', 'leg-bye'], default: 'none', immutable: true },
    isWicket: { type: Boolean, default: false, immutable: true },
    wicketType: { type: String, default: null, immutable: true },
    batter: { type: String, required: true, immutable: true },
    bowler: { type: String, required: true, immutable: true },
    commentary: { type: String, default: null }
  },
  { timestamps: true, versionKey: false }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, innings: 1, over: 1, seq: 1 });

export const Ball = mongoose.model('Ball', ballSchema);
