import type { ObjectSchema } from '../schema';

export interface AiTool<I = any> {
  name: string;
  description: string;
  /** Changes the project (or plays audio): runs only after the user approved it. */
  mutating: boolean;
  schema: ObjectSchema;
  /** Readable German lines for the approval card. */
  describe(input: I): string[];
  /** Returns a short report for Claude. Throws Error with a German message on bad input. */
  run(input: I): string | Promise<string>;
  /**
   * Changing tools: one short German line for the run summary, e.g. "Channel „Kick“ angelegt".
   * Called right after a successful run, so the project already shows the result.
   */
  summary?(input: I, result: string): string;
}

export const defineTool = <I>(t: AiTool<I>): AiTool<I> => t;
