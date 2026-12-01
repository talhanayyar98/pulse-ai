import { connectDb } from "@/lib/db/connect";
import { type ChatMessageDoc, ChatMessageModel } from "@/lib/db/models/chat-message";
import type { ChatMessage } from "@/lib/domain/chat";
import { isDuplicateKeyError } from "@/lib/server/errors";

/** How much of the conversation a chat opens with, and the assistant reads. */
export const HISTORY_LIMIT = 50;

function toMessage(doc: ChatMessageDoc): ChatMessage {
  return {
    id: doc._id,
    role: doc.role,
    text: doc.text,
    status: doc.status,
    replyTo: doc.replyTo,
    createdAt: doc.createdAt.toISOString(),
  };
}

function toDoc(userId: string, message: ChatMessage): ChatMessageDoc {
  const { id, createdAt, ...fields } = message;
  return { ...fields, _id: id, userId, createdAt: new Date(createdAt) };
}

/** The person's latest messages, oldest first. */
export async function recentMessages(
  userId: string,
  limit = HISTORY_LIMIT,
): Promise<ChatMessage[]> {
  await connectDb();
  const docs = await ChatMessageModel.find({ userId }).sort({ createdAt: -1 }).limit(limit).lean();
  return docs.reverse().map(toMessage);
}

export type SavedMessage = { message: ChatMessage; created: boolean };

/**
 * Saves a message the person sent. Saving the same id again changes nothing and returns the
 * saved copy (`created: false`); null when the id belongs to someone else's message.
 */
export async function saveUserMessage(
  userId: string,
  message: ChatMessage,
): Promise<SavedMessage | null> {
  await connectDb();
  try {
    await ChatMessageModel.create(toDoc(userId, message));
    return { message, created: true };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const saved = await ChatMessageModel.findById(message.id).lean();
    return saved?.userId === userId ? { message: toMessage(saved), created: false } : null;
  }
}

export async function saveReply(userId: string, message: ChatMessage): Promise<void> {
  await connectDb();
  await ChatMessageModel.create(toDoc(userId, message));
}

/** New chat: forgets every message. */
export async function clearMessages(userId: string): Promise<void> {
  await connectDb();
  await ChatMessageModel.deleteMany({ userId });
}
