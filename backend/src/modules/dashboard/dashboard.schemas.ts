import { z } from "zod";

export const dashboardSchema = z.object({
  query: z.object({

    data: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD")
      .refine((v) => !Number.isNaN(Date.parse(v)), "Data inválida")
      .optional(),
  }),
});

export type DashboardQuery = z.infer<typeof dashboardSchema>["query"];
