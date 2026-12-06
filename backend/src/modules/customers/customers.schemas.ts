import { z } from "zod";

const idParam = z.object({ id: z.string().uuid("ID inválido") });

// Campo de texto opcional: "" (campo vazio do formulário) vira "não informado"
const telefone = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  z.string().trim().min(8, "Contato muito curto").max(20, "Contato muito longo").optional()
);

const clienteBody = z.object({
  nome: z.string().trim().min(2).max(120),
  telefone,
  limite_credito: z.coerce
    .number({ invalid_type_error: "Limite de crédito inválido" })
    .min(0, "O limite de crédito não pode ser negativo")
    .max(9_999_999_999.99, "Limite de crédito alto demais")
    .multipleOf(0.01, "Use no máximo 2 casas decimais")
    .default(0),
});

export const createCustomerSchema = z.object({ body: clienteBody });

export const updateCustomerSchema = z.object({
  params: idParam,
  body: clienteBody
    .partial()
    .refine((d) => Object.keys(d).length > 0, { message: "Envie ao menos um campo para atualizar" }),
});

export const customerIdSchema = z.object({ params: idParam });

export const listCustomersSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    busca: z.string().trim().min(1).optional(),
  }),
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>["body"];
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>["body"];
export type ListCustomersQuery = z.infer<typeof listCustomersSchema>["query"];
