import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { CreateCustomerInput, ListCustomersQuery, UpdateCustomerInput } from "./customers.schemas";

const ZERO = new Prisma.Decimal(0);

// Aceita o prisma normal ou o "tx" de dentro de uma transação
type Db = Prisma.TransactionClient;

/**
 * Saldo devedor de cada cliente = soma das vendas fiado - soma dos pagamentos.
 * Sem `clienteIds`, calcula para todos os clientes da loja.
 * Esse é o ÚNICO lugar que calcula saldo: Clientes, Dashboard e a venda fiado usam a mesma conta.
 */
export async function getBalances(
  db: Db,
  usuarioId: string,
  clienteIds?: string[]
): Promise<Map<string, Prisma.Decimal>> {
  const [fiado, pagos] = await Promise.all([
    db.vendas.groupBy({
      by: ["cliente_id"],
      where: {
        usuario_id: usuarioId,
        forma_pagamento: "fiado",
        cliente_id: clienteIds ? { in: clienteIds } : { not: null },
      },
      _sum: { total: true },
    }),
    db.pagamentos.groupBy({
      by: ["cliente_id"],
      where: { usuario_id: usuarioId, ...(clienteIds ? { cliente_id: { in: clienteIds } } : {}) },
      _sum: { valor: true },
    }),
  ]);

  const pagoPorCliente = new Map<string, Prisma.Decimal>(pagos.map((p) => [p.cliente_id, p._sum.valor ?? ZERO]));
  const saldos = new Map<string, Prisma.Decimal>();
  for (const f of fiado) {
    const id = f.cliente_id as string;
    saldos.set(id, (f._sum.total ?? ZERO).minus(pagoPorCliente.get(id) ?? ZERO));
  }
  return saldos;
}

type ClienteRow = { id: string; nome: string; telefone: string | null; limite_credito: Prisma.Decimal; criado_em: Date };

// Formato único que o frontend recebe para um cliente
function toResponse(c: ClienteRow, saldo: Prisma.Decimal) {
  const disponivel = Prisma.Decimal.max(c.limite_credito.minus(saldo), ZERO);
  return {
    id: c.id,
    nome: c.nome,
    telefone: c.telefone,
    criado_em: c.criado_em,
    limite_credito: c.limite_credito.toFixed(2),
    saldo_devedor: saldo.toFixed(2),
    limite_disponivel: disponivel.toFixed(2),
  };
}

export async function createCustomer(usuarioId: string, data: CreateCustomerInput) {
  const cliente = await prisma.clientes.create({
    data: { nome: data.nome, telefone: data.telefone, limite_credito: data.limite_credito, usuario_id: usuarioId },
  });
  return toResponse(cliente, ZERO);
}

export async function listCustomers(usuarioId: string, { page, limit, busca }: ListCustomersQuery) {
  const where: Prisma.clientesWhereInput = {
    usuario_id: usuarioId,
    ...(busca ? { nome: { contains: busca, mode: "insensitive" } } : {}),
  };

  const [clientes, total, totalCarteira] = await prisma.$transaction([
    prisma.clientes.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: { nome: "asc" } }),
    prisma.clientes.count({ where }),
    prisma.clientes.count({ where: { usuario_id: usuarioId } }),
  ]);

  const [saldosPagina, saldosTodos] = await Promise.all([
    getBalances(prisma, usuarioId, clientes.map((c) => c.id)),
    getBalances(prisma, usuarioId),
  ]);

  let totalAReceber = ZERO;
  for (const saldo of saldosTodos.values()) {
    if (saldo.gt(0)) totalAReceber = totalAReceber.plus(saldo);
  }

  return {
    data: clientes.map((c) => toResponse(c, saldosPagina.get(c.id) ?? ZERO)),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    // Cards da tela de clientes: sempre da loja inteira, mesmo com busca/paginação
    resumo: { total_a_receber: totalAReceber.toFixed(2), clientes_na_carteira: totalCarteira },
  };
}

async function findCustomer(usuarioId: string, id: string) {
  const cliente = await prisma.clientes.findFirst({ where: { id, usuario_id: usuarioId } });
  if (!cliente) throw new AppError("Cliente não encontrado", 404);
  return cliente;
}

export async function getCustomerById(usuarioId: string, id: string) {
  const cliente = await findCustomer(usuarioId, id);
  const saldos = await getBalances(prisma, usuarioId, [id]);
  return toResponse(cliente, saldos.get(id) ?? ZERO);
}

export async function updateCustomer(usuarioId: string, id: string, data: UpdateCustomerInput) {
  await findCustomer(usuarioId, id);
  const cliente = await prisma.clientes.update({ where: { id }, data });
  const saldos = await getBalances(prisma, usuarioId, [id]);
  return toResponse(cliente, saldos.get(id) ?? ZERO);
}

// Cliente com vendas ou pagamentos não pode ser apagado (o errorHandler devolve 409 via P2003)
export async function deleteCustomer(usuarioId: string, id: string) {
  await findCustomer(usuarioId, id);
  await prisma.clientes.delete({ where: { id } });
}

export async function getCustomerBalance(usuarioId: string, id: string) {
  const cliente = await findCustomer(usuarioId, id);

  const [fiado, pago] = await Promise.all([
    prisma.vendas.aggregate({
      where: { usuario_id: usuarioId, cliente_id: id, forma_pagamento: "fiado" },
      _sum: { total: true },
    }),
    prisma.pagamentos.aggregate({
      where: { usuario_id: usuarioId, cliente_id: id },
      _sum: { valor: true },
    }),
  ]);

  const totalFiado = fiado._sum.total ?? ZERO;
  const totalPago = pago._sum.valor ?? ZERO;
  const saldo = totalFiado.minus(totalPago);

  return {
    cliente_id: cliente.id,
    nome: cliente.nome,
    total_fiado: totalFiado.toFixed(2),
    total_pago: totalPago.toFixed(2),
    saldo_devedor: saldo.toFixed(2),
    limite_credito: cliente.limite_credito.toFixed(2),
    limite_disponivel: Prisma.Decimal.max(cliente.limite_credito.minus(saldo), ZERO).toFixed(2),
  };
}

type Debtor = { cliente_id: string; nome: string; telefone: string | null; saldo: Prisma.Decimal };

export async function getDebtors(usuarioId: string): Promise<Debtor[]> {
  const saldos = [...(await getBalances(prisma, usuarioId)).entries()]
    .map(([cliente_id, saldo]) => ({ cliente_id, saldo }))
    .filter((s) => s.saldo.gt(0));

  if (saldos.length === 0) return [];

  const clientes = await prisma.clientes.findMany({
    where: { usuario_id: usuarioId, id: { in: saldos.map((s) => s.cliente_id) } },
    select: { id: true, nome: true, telefone: true },
  });
  const porId = new Map<string, (typeof clientes)[number]>(clientes.map((c) => [c.id, c]));

  return saldos
    .filter((s) => porId.has(s.cliente_id))
    .map((s) => {
      const c = porId.get(s.cliente_id)!;
      return { cliente_id: c.id, nome: c.nome, telefone: c.telefone, saldo: s.saldo };
    })
    .sort((a, b) => b.saldo.comparedTo(a.saldo));
}

export async function listDebtors(usuarioId: string) {
  const devedores = await getDebtors(usuarioId);
  return devedores.map((d) => ({
    cliente_id: d.cliente_id,
    nome: d.nome,
    telefone: d.telefone,
    saldo_devedor: d.saldo.toFixed(2),
  }));
}
