/** Orchestrateur de développement : helpers exposés pour les tests. */
export declare function prepareEnv(target?: string, example?: string): Record<string, string>;
export declare function portFree(port: number): Promise<boolean>;
export declare function pickPort(preferred: number, attempts?: number): Promise<number>;
export declare function main(): Promise<void>;
