import mongoose, { type Model, Schema, model } from "mongoose";
import { OCCUPATION_KINDS, type OccupationKind } from "@/lib/domain/auth";
import type { DayKey } from "@/lib/domain/calendar";
import { type Settings, WEEK_START_DAYS } from "@/lib/domain/settings";

export interface UserDoc {
  _id: string;
  /** In lowercase. */
  email: string | null;
  name: string | null;
  image: string | null;
  /** Sign-in identities linked to this user (google + its account id, or password + the email). */
  accounts: Array<{ provider: string; providerAccountId: string }>;
  /** This and the next two: only people who signed up with a password have them. */
  passwordHash?: string;
  birthDate?: DayKey;
  /** What they study, or what they do for work. */
  occupation?: { kind: OccupationKind; title: string };
  /** Absent until the user first saves a setting; read through `readSettings`. */
  settings?: Partial<Settings>;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDoc>(
  {
    _id: { type: String, required: true },
    email: { type: String, default: null },
    name: { type: String, default: null },
    image: { type: String, default: null },
    accounts: [
      {
        _id: false,
        provider: { type: String, required: true },
        providerAccountId: { type: String, required: true },
      },
    ],
    passwordHash: { type: String },
    birthDate: { type: String },
    occupation: {
      kind: { type: String, enum: OCCUPATION_KINDS },
      title: { type: String },
    },
    settings: {
      weekStartsOn: { type: Number, enum: WEEK_START_DAYS },
      timeZone: { type: String },
      // Mixed rather than an array path: Mongoose would default an array to [] on insert,
      // which reads as "no default reminders" instead of the built-in default.
      defaultReminders: { type: Schema.Types.Mixed },
      allDayReminderTime: { type: String },
    },
  },
  { timestamps: true, versionKey: false },
);

userSchema.index({ "accounts.provider": 1, "accounts.providerAccountId": 1 }, { unique: true });
userSchema.index({ email: 1 });

export const UserModel: Model<UserDoc> =
  (mongoose.models.User as Model<UserDoc> | undefined) ?? model<UserDoc>("User", userSchema);
