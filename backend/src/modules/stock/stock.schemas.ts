import { z } from "zod";

export const createEntrySchema = z.object({
  body: z.object({
    produto_id: z.string().uuid("ID do produto inválido"),
    quantidade: z.coerce.number().positive("A quantidade deve ser maior que zero").multipleOf(0.001),
    observacao: z.string().trim().max(255).optional(),
  }),
});

export const listEntriesSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    produto_id: z.string().uuid().optional(),
  }),
});

export type CreateEntryInput = z.infer<typeof createEntrySchema>["body"];
export type ListEntriesQuery = z.infer<typeof listEntriesSchema>["query"];
