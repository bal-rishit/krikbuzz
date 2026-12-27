import mongoose from 'mongoose';

const inningsSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true },
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    completed: { type: Boolean, default: false }
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, unique: true, immutable: true },
    teams: {
      type: [{ type: String, required: true }],
      validate: [(teams) => teams.length === 2, 'A match must have two teams']
    },
    status: { type: String, enum: ['scheduled', 'live', 'complete'], default: 'live' },
    currentInnings: { type: Number, default: 1 },
    innings: { type: [inningsSchema], default: [] },
    nextSeq: { type: Number, default: 0 },
    revision: { type: Number, default: 0 },
    maxOvers: { type: Number, default: 20 },
    startSeq: { type: Number, default: 1 },
    endSeq: { type: Number, default: null },
    result: { type: String, default: null },
    completedAt: { type: Date, default: null }
  },
  { timestamps: true, versionKey: false }
);

export const Match = mongoose.model('Match', matchSchema);
