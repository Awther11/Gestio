import { z } from "zod";

const idParam = z.object({ id: z.string().uuid("ID inválido") });

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD")
  .refine((v) => !Number.isNaN(Date.parse(v)), "Data inválida");

const itemSchema = z.object({
  produto_id: z.string().uuid("ID do produto inválido"),
  quantidade: z.coerce.number().positive("A quantidade deve ser maior que zero").multipleOf(0.001),
});

const saleBody = z
  .object({
    cliente_id: z.string().uuid("ID do cliente inválido").optional(),
    forma_pagamento: z.enum(["a_vista", "fiado"]),
    itens: z.array(itemSchema).min(1, "Informe ao menos um item").max(100),
  })
  .superRefine((d, ctx) => {
    if (d.forma_pagamento === "fiado" && !d.cliente_id) {
      ctx.addIssue({ code: "custom", path: ["cliente_id"], message: "Venda fiado exige cliente_id" });
    }
    const ids = d.itens.map((i) => i.produto_id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: "custom",
        path: ["itens"],
        message: "Produto repetido nos itens: some as quantidades em um único item",
      });
    }
  });

export const createSaleSchema = z.object({ body: saleBody });

export const saleIdSchema = z.object({ params: idParam });

export const listSalesSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    cliente_id: z.string().uuid().optional(),
    forma_pagamento: z.enum(["a_vista", "fiado"]).optional(),
    de: dateString.optional(), 
    ate: dateString.optional(), 
  }),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>["body"];
export type ListSalesQuery = z.infer<typeof listSalesSchema>["query"];
