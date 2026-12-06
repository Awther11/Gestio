import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createSaleSchema, listSalesSchema } from "../../src/modules/sales/sales.schemas";
import { errorPaths, run, uuid } from "./helpers";

const item = (n = 1, quantidade: unknown = 1) => ({ produto_id: uuid(n), quantidade });

describe("RF04 - criar venda (schema)", () => {
  it("aceita venda à vista com vários produtos, sem cliente", () => {
    const r = run(createSaleSchema, {
      body: { forma_pagamento: "a_vista", itens: [item(1, 2), item(2, 1)] },
    });
    assert.equal(r.success, true);
  });

  it("aceita venda fiado com cliente", () => {
    const r = run(createSaleSchema, {
      body: { forma_pagamento: "fiado", cliente_id: uuid(9), itens: [item(1, 3)] },
    });
    assert.equal(r.success, true);
  });

  it("RF06: rejeita venda fiado SEM cliente", () => {
    const r = run(createSaleSchema, { body: { forma_pagamento: "fiado", itens: [item()] } });
    assert.deepEqual(errorPaths(r), ["body.cliente_id"]);
  });

  it("rejeita venda sem itens", () => {
    const r = run(createSaleSchema, { body: { forma_pagamento: "a_vista", itens: [] } });
    assert.deepEqual(errorPaths(r), ["body.itens"]);
  });

  it("rejeita o mesmo produto repetido nos itens", () => {
    const r = run(createSaleSchema, { body: { forma_pagamento: "a_vista", itens: [item(1), item(1, 2)] } });
    assert.deepEqual(errorPaths(r), ["body.itens"]);
  });

  it("rejeita quantidade zero, negativa ou com mais de 3 casas decimais", () => {
    for (const q of [0, -1, 0.0005]) {
      const r = run(createSaleSchema, { body: { forma_pagamento: "a_vista", itens: [item(1, q)] } });
      assert.equal(r.success, false, `quantidade ${q} deveria ser rejeitada`);
    }
  });

  it("aceita quantidade fracionada (venda por peso, ex.: 0,5 kg) e texto numérico", () => {
    for (const q of [0.5, 1.25, 0.001, "2"]) {
      const r = run(createSaleSchema, { body: { forma_pagamento: "a_vista", itens: [item(1, q)] } });
      assert.equal(r.success, true, `quantidade ${q} deveria ser aceita`);
    }
  });

  it("rejeita forma de pagamento inválida", () => {
    const r = run(createSaleSchema, { body: { forma_pagamento: "pix", itens: [item()] } });
    assert.deepEqual(errorPaths(r), ["body.forma_pagamento"]);
  });

  it("rejeita produto_id que não é UUID", () => {
    const r = run(createSaleSchema, {
      body: { forma_pagamento: "a_vista", itens: [{ produto_id: "x", quantidade: 1 }] },
    });
    assert.deepEqual(errorPaths(r), ["body.itens.0.produto_id"]);
  });

  it("SEGURANÇA: preço enviado pelo cliente é descartado (o preço vem do banco)", () => {
    const r = run(createSaleSchema, {
      body: {
        forma_pagamento: "a_vista",
        total: 0.01,
        itens: [{ produto_id: uuid(1), quantidade: 1, preco_unitario: 0.01 }],
      },
    });
    assert.equal(r.success, true);
    if (r.success) {
      assert.equal("total" in r.data.body, false);
      assert.equal("preco_unitario" in r.data.body.itens[0], false);
    }
  });

  it("rejeita mais de 100 itens", () => {
    const itens = Array.from({ length: 101 }, (_, i) => ({ produto_id: `123e4567-e89b-42d3-a456-${String(i).padStart(12, "0")}`, quantidade: 1 }));
    assert.equal(run(createSaleSchema, { body: { forma_pagamento: "a_vista", itens } }).success, false);
  });
});

describe("listagem de vendas (schema)", () => {
  it("aceita filtros de data no formato AAAA-MM-DD", () => {
    const r = run(listSalesSchema, { query: { de: "2026-11-01", ate: "2026-11-30", forma_pagamento: "fiado" } });
    assert.equal(r.success, true);
  });

  it("rejeita datas em outro formato ou inexistentes", () => {
    for (const d of ["01/11/2026", "2026-1-5", "ontem", "2026-13-45"]) {
      assert.equal(run(listSalesSchema, { query: { de: d } }).success, false, `${d} deveria ser rejeitada`);
    }
  });

  it("defaults de paginação", () => {
    const r = run(listSalesSchema, { query: {} });
    assert.equal(r.success, true);
    if (r.success) assert.deepEqual(r.data.query, { page: 1, limit: 10 });
  });
});
