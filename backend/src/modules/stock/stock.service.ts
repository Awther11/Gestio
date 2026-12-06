import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { DB_HANDLES_STOCK_AND_TOTALS } from "../../config/business";
import { CreateEntryInput, ListEntriesQuery } from "./stock.schemas";


export async function createEntry(usuarioId: string, data: CreateEntryInput) {
  return prisma.$transaction(
    async (tx) => {
      const produto = await tx.produtos.findFirst({
        where: { id: data.produto_id, usuario_id: usuarioId },
      });
      if (!produto) throw new AppError("Produto não encontrado", 404);

      const entrada = await tx.entradas_estoque.create({
        data: {
          usuario_id: usuarioId,
          produto_id: data.produto_id,
          quantidade: data.quantidade,
          observacao: data.observacao,
        },
      });

      if (!DB_HANDLES_STOCK_AND_TOTALS) {
        await tx.produtos.update({
          where: { id: produto.id },
          data: { quantidade_estoque: { increment: data.quantidade } },
        });
      }

      const atualizado = await tx.produtos.findUniqueOrThrow({
        where: { id: produto.id },
        select: { id: true, nome: true, quantidade_estoque: true, estoque_minimo: true },
      });

      return { entrada, produto: atualizado };
    },
    { maxWait: 10000, timeout: 20000 }
  );
}

export async function listEntries(usuarioId: string, { page, limit, produto_id }: ListEntriesQuery) {
  const where: Prisma.entradas_estoqueWhereInput = {
    usuario_id: usuarioId,
    ...(produto_id ? { produto_id } : {}),
  };

  const [data, total] = await prisma.$transaction([
    prisma.entradas_estoque.findMany({
      where,
      include: { produtos: { select: { id: true, nome: true } } },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { data_entrada: "desc" },
    }),
    prisma.entradas_estoque.count({ where }),
  ]);

  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

type LowStockRow = {
  id: string;
  nome: string;
  quantidade_estoque: Prisma.Decimal;
  estoque_minimo: Prisma.Decimal;
};


export function listLowStock(usuarioId: string) {
  return prisma.$queryRaw<LowStockRow[]>`
    SELECT id, nome, quantidade_estoque, estoque_minimo
    FROM produtos
    WHERE usuario_id = ${usuarioId}::uuid
      AND ativo = true
      AND quantidade_estoque <= estoque_minimo
    ORDER BY nome`;
}
