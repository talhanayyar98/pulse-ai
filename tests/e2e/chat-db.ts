import mongoose from "mongoose";
import { E2E_MONGODB_URI } from "./env";

/** The dev user's chat is saved on the server: each chat test starts from an empty one. */
export async function clearChats(): Promise<void> {
  const connection = await mongoose
    .createConnection(E2E_MONGODB_URI, { serverSelectionTimeoutMS: 5_000 })
    .asPromise();
  await connection.collection("chat_messages").deleteMany({});
  await connection.close();
}
