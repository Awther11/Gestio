import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DAY_MS, startOfDay, todayInTz } from "../../src/utils/dates";

describe("RF07 - 'vendas do dia' no fuso da loja (UTC-3)", () => {
  it("meia-noite de Fortaleza = 03:00 UTC", () => {
    assert.equal(startOfDay("2026-11-26").toISOString(), "2026-11-26T03:00:00.000Z");
  });

  it("uma venda às 22h (horário local) ainda conta no MESMO dia", () => {
    // 22:00 em Fortaleza = 01:00 UTC do dia seguinte
    const venda = new Date("2026-11-27T01:00:00.000Z");
    const inicio = startOfDay("2026-11-26");
    const fim = new Date(inicio.getTime() + DAY_MS);
    assert.ok(venda >= inicio && venda < fim, "venda das 22h deve cair no dia 26");
  });

  it("virada do dia: 23:59 local ainda é hoje, 00:00 local já é amanhã", () => {
    assert.equal(todayInTz(new Date("2026-11-27T02:59:59.000Z")), "2026-11-26");
    assert.equal(todayInTz(new Date("2026-11-27T03:00:00.000Z")), "2026-11-27");
  });

  it("todayInTz devolve o formato AAAA-MM-DD", () => {
    assert.match(todayInTz(), /^\d{4}-\d{2}-\d{2}$/);
  });

  it("intervalos de dias consecutivos não têm buraco nem sobreposição", () => {
    const fim26 = startOfDay("2026-11-26").getTime() + DAY_MS;
    assert.equal(fim26, startOfDay("2026-11-27").getTime());
  });

  it("filtro 'ate' é inclusivo: o dia final inteiro entra no intervalo", () => {
    const ate = startOfDay("2026-11-30");
    const limiteExclusivo = new Date(ate.getTime() + DAY_MS);
    const ultimaVendaDoDia = new Date("2026-12-01T02:59:59.000Z"); // 23:59:59 local do dia 30
    assert.ok(ultimaVendaDoDia < limiteExclusivo);
  });
});
