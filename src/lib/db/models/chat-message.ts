import mongoose, { type Model, Schema, model } from "mongoose";
import { type ChatMessageStatus, type ChatRole, chatMessageStatusSchema } from "@/lib/domain/chat";

/** One message of a person's chat with the assistant: theirs, or a reply. */
export interface ChatMessageDoc {
  /** Chosen by the browser for the person's messages, so a resend is never saved twice. */
  _id: string;
  userId: string;
  role: ChatRole;
  /** Can be empty: a reply stopped before its first word. */
  text: string;
  status: ChatMessageStatus;
  replyTo: string | null;
  createdAt: Date;
}

const chatMessageSchema = new Schema<ChatMessageDoc>(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    // `required` would refuse an empty string.
    text: { type: String, default: "" },
    status: { type: String, enum: chatMessageStatusSchema.options, required: true },
    replyTo: { type: String, default: null },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false, timestamps: false, collection: "chat_messages" },
);

chatMessageSchema.index({ userId: 1, createdAt: -1 });

export const ChatMessageModel: Model<ChatMessageDoc> =
  (mongoose.models.ChatMessage as Model<ChatMessageDoc> | undefined) ??
  model<ChatMessageDoc>("ChatMessage", chatMessageSchema);
