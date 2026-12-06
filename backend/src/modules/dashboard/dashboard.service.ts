import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { DAY_MS, startOfDay, todayInTz } from "../../utils/dates";
import { listLowStock } from "../stock/stock.service";
import { getDebtors } from "../customers/customers.service";

export async function getDashboard(usuarioId: string, data?: string) {
  const dia = data ?? todayInTz();
  const inicio = startOfDay(dia);
  const fim = new Date(inicio.getTime() + DAY_MS);

  const [porForma, estoqueBaixo, devedores] = await Promise.all([
    prisma.vendas.groupBy({
      by: ["forma_pagamento"],
      where: { usuario_id: usuarioId, data_venda: { gte: inicio, lt: fim } },
      _sum: { total: true, lucro: true },
      _count: { _all: true },
    }),
    listLowStock(usuarioId),
    getDebtors(usuarioId),
  ]);

  const zero = new Prisma.Decimal(0);
  let quantidade = 0;
  let total = zero;
  let lucro = zero;
  let aVista = zero;
  let fiado = zero;

  for (const g of porForma) {
    const t = g._sum.total ?? zero;
    quantidade += g._count._all;
    total = total.plus(t);
    lucro = lucro.plus(g._sum.lucro ?? zero);
    if (g.forma_pagamento === "fiado") fiado = fiado.plus(t);
    else aVista = aVista.plus(t);
  }

  const totalAReceber = devedores.reduce((acc, d) => acc.plus(d.saldo), zero);

  return {
    data: dia,
    vendas_do_dia: {
      quantidade,
      total: total.toFixed(2),
      a_vista: aVista.toFixed(2),
      fiado: fiado.toFixed(2),
      lucro_estimado: lucro.toFixed(2),
    },
    estoque_baixo: {
      quantidade: estoqueBaixo.length,
      produtos: estoqueBaixo.slice(0, 10),
    },
    fiado: {
      total_a_receber: totalAReceber.toFixed(2),
      clientes_devedores: devedores.length,
      maiores_devedores: devedores.slice(0, 5).map((d) => ({
        cliente_id: d.cliente_id,
        nome: d.nome,
        telefone: d.telefone,
        saldo_devedor: d.saldo.toFixed(2),
      })),
    },
  };
}
