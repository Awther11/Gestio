import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { DB_HANDLES_STOCK_AND_TOTALS } from "../../config/business";
import { DAY_MS, startOfDay } from "../../utils/dates";
import { getBalances } from "../customers/customers.service";
import { CreateSaleInput, ListSalesQuery } from "./sales.schemas";

const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);
const brl = (v: Prisma.Decimal) => `R$ ${v.toFixed(2).replace(".", ",")}`;

const saleInclude = {
  clientes: { select: { id: true, nome: true } },
  itens_venda: { include: { produtos: { select: { id: true, nome: true } } } },
} satisfies Prisma.vendasInclude;

export async function createSale(usuarioId: string, input: CreateSaleInput) {
  const { cliente_id, forma_pagamento, itens } = input;

  return prisma.$transaction(
    async (tx) => {
      // Fiado: trava a linha do cliente até o fim da transação. Assim, duas vendas fiado
      // ao mesmo tempo para o mesmo cliente não passam do limite (a segunda espera a primeira).
      if (cliente_id && forma_pagamento === "fiado") {
        await tx.$queryRaw`SELECT id FROM clientes WHERE id = ${cliente_id}::uuid AND usuario_id = ${usuarioId}::uuid FOR UPDATE`;
      }

      const cliente = cliente_id
        ? await tx.clientes.findFirst({ where: { id: cliente_id, usuario_id: usuarioId } })
        : null;
      if (cliente_id && !cliente) throw new AppError("Cliente não encontrado", 404);

      const ids = itens.map((i) => i.produto_id);
      const produtos = await tx.produtos.findMany({
        where: { id: { in: ids }, usuario_id: usuarioId, ativo: true },
      });
      if (produtos.length !== ids.length) {
        throw new AppError("Um ou mais produtos não existem ou estão inativos", 404);
      }
      const porId = new Map<string, (typeof produtos)[number]>(produtos.map((p) => [p.id, p]));

      let total = D(0);
      let lucro = D(0);
      const linhas = itens.map((item) => {
        const p = porId.get(item.produto_id)!;
        const qtd = D(item.quantidade);

        if (p.quantidade_estoque.lt(qtd)) {
          throw new AppError(`Estoque insuficiente para "${p.nome}"`, 409);
        }

        const receita = p.preco_venda.mul(qtd).toDecimalPlaces(2);
        const custo = p.preco_custo.mul(qtd).toDecimalPlaces(2);
        total = total.plus(receita);
        lucro = lucro.plus(receita.minus(custo));

        return {
          produto_id: p.id,
          quantidade: qtd,
          preco_unitario: p.preco_venda,
          custo_unitario: p.preco_custo,
        };
      });

      // Regra do limite: saldo devedor atual + esta venda não pode passar do limite do cliente
      if (forma_pagamento === "fiado" && cliente) {
        const saldoAtual = (await getBalances(tx, usuarioId, [cliente.id])).get(cliente.id) ?? D(0);
        const disponivel = Prisma.Decimal.max(cliente.limite_credito.minus(saldoAtual), D(0));
        if (total.gt(disponivel)) {
          throw new AppError(
            `Limite de crédito excedido: a venda é de ${brl(total)} e o cliente tem ${brl(disponivel)} disponível ` +
              `(limite ${brl(cliente.limite_credito)}, em aberto ${brl(saldoAtual)})`,
            409
          );
        }
      }

      const venda = await tx.vendas.create({
        data: { usuario_id: usuarioId, cliente_id, forma_pagamento },
      });

      await tx.itens_venda.createMany({
        data: linhas.map((l) => ({ ...l, usuario_id: usuarioId, venda_id: venda.id })),
      });

      if (!DB_HANDLES_STOCK_AND_TOTALS) {
        for (const l of linhas) {
          const r = await tx.produtos.updateMany({
            where: { id: l.produto_id, usuario_id: usuarioId, quantidade_estoque: { gte: l.quantidade } },
            data: { quantidade_estoque: { decrement: l.quantidade } },
          });
          if (r.count === 0) {
            throw new AppError(`Estoque insuficiente para "${porId.get(l.produto_id)!.nome}"`, 409);
          }
        }

        await tx.vendas.update({ where: { id: venda.id }, data: { total, lucro } });
      }

      return tx.vendas.findUniqueOrThrow({ where: { id: venda.id }, include: saleInclude });
    },
    { maxWait: 10000, timeout: 20000 }
  );
}

export async function listSales(usuarioId: string, q: ListSalesQuery) {
  const where: Prisma.vendasWhereInput = {
    usuario_id: usuarioId,
    ...(q.cliente_id ? { cliente_id: q.cliente_id } : {}),
    ...(q.forma_pagamento ? { forma_pagamento: q.forma_pagamento } : {}),
    ...(q.de || q.ate
      ? {
          data_venda: {
            ...(q.de ? { gte: startOfDay(q.de) } : {}),
            ...(q.ate ? { lt: new Date(startOfDay(q.ate).getTime() + DAY_MS) } : {}),
          },
        }
      : {}),
  };

  const [data, total] = await prisma.$transaction([
    prisma.vendas.findMany({
      where,
      include: { clientes: { select: { id: true, nome: true } } },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
      orderBy: { data_venda: "desc" },
    }),
    prisma.vendas.count({ where }),
  ]);

  return { data, meta: { page: q.page, limit: q.limit, total, totalPages: Math.ceil(total / q.limit) } };
}

export async function getSaleById(usuarioId: string, id: string) {
  const venda = await prisma.vendas.findFirst({ where: { id, usuario_id: usuarioId }, include: saleInclude });
  if (!venda) throw new AppError("Venda não encontrada", 404);
  return venda;
}
