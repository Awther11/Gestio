import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { getCustomerBalance } from "../customers/customers.service";
import { CreatePaymentInput, ListPaymentsQuery } from "./payments.schemas";

export async function createPayment(usuarioId: string, data: CreatePaymentInput) {

  const { saldo_devedor } = await getCustomerBalance(usuarioId, data.cliente_id);

  if (new Prisma.Decimal(data.valor).gt(saldo_devedor)) {
    throw new AppError(`Pagamento maior que o saldo devedor (R$ ${saldo_devedor})`, 409);
  }

  const pagamento = await prisma.pagamentos.create({
    data: { usuario_id: usuarioId, cliente_id: data.cliente_id, valor: data.valor },
  });

  const saldo = await getCustomerBalance(usuarioId, data.cliente_id);
  return { pagamento, saldo };
}

export async function listPayments(usuarioId: string, { page, limit, cliente_id }: ListPaymentsQuery) {
  const where: Prisma.pagamentosWhereInput = {
    usuario_id: usuarioId,
    ...(cliente_id ? { cliente_id } : {}),
  };

  const [data, total] = await prisma.$transaction([
    prisma.pagamentos.findMany({
      where,
      include: { clientes: { select: { id: true, nome: true } } },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { data_pagamento: "desc" },
    }),
    prisma.pagamentos.count({ where }),
  ]);

  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}
