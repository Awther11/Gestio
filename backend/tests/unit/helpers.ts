import { ZodTypeAny } from "zod";

const UUID = "123e4567-e89b-42d3-a456-426614174000";
export const uuid = (n = 0) => UUID.replace(/0$/, String(n % 10));

// Roda o schema do mesmo jeito que o middleware validate() faz
export function run(schema: ZodTypeAny, input: { body?: unknown; query?: unknown; params?: unknown }) {
  return schema.safeParse(input);
}

// Lista os campos com erro, ex.: ["body.preco_venda"]
export function errorPaths(result: ReturnType<typeof run>): string[] {
  if (result.success) return [];
  return result.error.issues.map((i) => i.path.join("."));
}
