import mongoose, { type Model, Schema, model } from "mongoose";

/**
 * A task's embedding: a vector of what it's about, so the assistant can find the tasks that
 * match a question. Derived from the task, and made again whenever its words change.
 */
export interface TaskEmbeddingDoc {
  /** The task's id. */
  _id: string;
  userId: string;
  /** A hash of the text embedded and the model that did it: a change to either embeds again. */
  key: string;
  vector: number[];
}

const taskEmbeddingSchema = new Schema<TaskEmbeddingDoc>(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true },
    key: { type: String, required: true },
    vector: { type: [Number], required: true },
  },
  { versionKey: false, timestamps: false, collection: "task_embeddings" },
);

taskEmbeddingSchema.index({ userId: 1 });

export const TaskEmbeddingModel: Model<TaskEmbeddingDoc> =
  (mongoose.models.TaskEmbedding as Model<TaskEmbeddingDoc> | undefined) ??
  model<TaskEmbeddingDoc>("TaskEmbedding", taskEmbeddingSchema);
