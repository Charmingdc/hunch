export interface FreeAiEnv {
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
}
export declare function handleFreeAi(request: Request, env?: FreeAiEnv): Promise<Response | null>;
export declare const FREE_LIMITS: { agentMessages: number; aiSummaries: number };
