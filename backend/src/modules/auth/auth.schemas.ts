import { z } from "zod";
import { senhaRule } from "../users/users.schemas";

const nomeRule = z
  .string()
  .trim()
  .min(2, "O nome deve ter no mínimo 2 caracteres")
  .max(100, "O nome deve ter no máximo 100 caracteres");

const emailRule = z
  .string()
  .trim()
  .email("E-mail inválido")
  .toLowerCase();

export const registerSchema = z.object({
  body: z.object({
    nome: nomeRule,
    email: emailRule,
    senha: senhaRule,
  }),
});

export const updateMeSchema = z.object({
  body: z.object({
    nome: nomeRule,
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: emailRule,
    senha: z.string().min(1, "Senha obrigatória"),
  }),
});