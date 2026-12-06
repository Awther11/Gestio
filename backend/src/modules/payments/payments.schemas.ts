import { z } from "zod";

export const createPaymentSchema = z.object({
  body: z.object({
    cliente_id: z.string().uuid("ID do cliente inválido"),
    valor: z.coerce.number().positive("O valor deve ser maior que zero").multipleOf(0.01),
  }),
});

export const listPaymentsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    cliente_id: z.string().uuid().optional(),
  }),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>["body"];
export type ListPaymentsQuery = z.infer<typeof listPaymentsSchema>["query"];
