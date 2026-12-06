import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createProductSchema,
  listProductsSchema,
  productIdSchema,
  updateProductSchema,
} from "../../src/modules/products/products.schemas";
import { errorPaths, run, uuid } from "./helpers";

const valido = { nome: "Coca 2L", preco_custo: 6, preco_venda: 10 };

describe("RF02 - criar produto (schema)", () => {
  it("aceita produto válido e aplica defaults de estoque", () => {
    const r = run(createProductSchema, { body: valido });
    assert.equal(r.success, true);
    if (r.success) {
      assert.equal(r.data.body.quantidade_estoque, 0);
      assert.equal(r.data.body.estoque_minimo, 0);
    }
  });

  it("converte números enviados como texto", () => {
    const r = run(createProductSchema, {
      body: { nome: "Arroz", preco_custo: "4.5", preco_venda: "7.99", quantidade_estoque: "12" },
    });
    assert.equal(r.success, true);
    if (r.success) {
      assert.equal(r.data.body.preco_venda, 7.99);
      assert.equal(r.data.body.quantidade_estoque, 12);
    }
  });

  it("não rejeita preços decimais comuns por erro de ponto flutuante", () => {
    for (const preco of [199.9, 19.99, 0.1, 0.3, 1234.56, 7.05]) {
      const r = run(createProductSchema, { body: { ...valido, preco_venda: preco } });
      assert.equal(r.success, true, `preço ${preco} deveria ser aceito`);
    }
  });

  it("aceita preço de custo zero (brinde), mas não negativo", () => {
    assert.equal(run(createProductSchema, { body: { ...valido, preco_custo: 0 } }).success, true);
    assert.deepEqual(errorPaths(run(createProductSchema, { body: { ...valido, preco_custo: -1 } })), [
      "body.preco_custo",
    ]);
  });

  it("rejeita preço de venda zero ou negativo", () => {
    assert.deepEqual(errorPaths(run(createProductSchema, { body: { ...valido, preco_venda: 0 } })), [
      "body.preco_venda",
    ]);
    assert.deepEqual(errorPaths(run(createProductSchema, { body: { ...valido, preco_venda: -5 } })), [
      "body.preco_venda",
    ]);
  });

  it("rejeita mais de 2 casas decimais no preço", () => {
    const r = run(createProductSchema, { body: { ...valido, preco_venda: 10.999 } });
    assert.deepEqual(errorPaths(r), ["body.preco_venda"]);
  });

  it("rejeita nome ausente, curto demais ou longo demais", () => {
    assert.deepEqual(errorPaths(run(createProductSchema, { body: { preco_custo: 1, preco_venda: 2 } })), [
      "body.nome",
    ]);
    assert.deepEqual(errorPaths(run(createProductSchema, { body: { ...valido, nome: "a" } })), ["body.nome"]);
    assert.deepEqual(errorPaths(run(createProductSchema, { body: { ...valido, nome: "x".repeat(121) } })), [
      "body.nome",
    ]);
  });

  it("rejeita estoque negativo", () => {
    const r = run(createProductSchema, { body: { ...valido, quantidade_estoque: -1 } });
    assert.deepEqual(errorPaths(r), ["body.quantidade_estoque"]);
  });

  it("rejeita texto no lugar de número", () => {
    const r = run(createProductSchema, { body: { ...valido, preco_venda: "abc" } });
    assert.deepEqual(errorPaths(r), ["body.preco_venda"]);
  });
});

describe("RF02 - editar produto (schema)", () => {
  const params = { id: uuid(1) };

  it("rejeita body vazio", () => {
    const r = run(updateProductSchema, { params, body: {} });
    assert.equal(r.success, false);
  });

  it("aceita edição parcial e NÃO injeta defaults (não pode zerar o estoque ao editar o preço!)", () => {
    const r = run(updateProductSchema, { params, body: { preco_venda: 11.5 } });
    assert.equal(r.success, true);
    if (r.success) assert.deepEqual(r.data.body, { preco_venda: 11.5 });
  });

  it("permite reativar um produto (ativo: true)", () => {
    const r = run(updateProductSchema, { params, body: { ativo: true } });
    assert.equal(r.success, true);
    if (r.success) assert.deepEqual(r.data.body, { ativo: true });
  });

  it("rejeita ativo como texto", () => {
    assert.equal(run(updateProductSchema, { params, body: { ativo: "false" } }).success, false);
  });

  it("rejeita id que não é UUID", () => {
    const r = run(updateProductSchema, { params: { id: "123" }, body: { nome: "Novo nome" } });
    assert.deepEqual(errorPaths(r), ["params.id"]);
  });

  it("valida cada campo editado com as mesmas regras do cadastro", () => {
    const r = run(updateProductSchema, { params, body: { preco_venda: 0 } });
    assert.deepEqual(errorPaths(r), ["body.preco_venda"]);
  });

  it("ignora campos que o cliente não deveria mandar (usuario_id)", () => {
    const r = run(updateProductSchema, { params, body: { nome: "Ok", usuario_id: uuid(2) } });
    assert.equal(r.success, true);
    if (r.success) assert.deepEqual(r.data.body, { nome: "Ok" });
  });
});

describe("RF02 - criar produto não aceita usuario_id vindo do cliente", () => {
  it("descarta usuario_id do body (o dono vem sempre do token)", () => {
    const r = run(createProductSchema, { body: { ...valido, usuario_id: uuid(3) } });
    assert.equal(r.success, true);
    if (r.success) assert.equal("usuario_id" in r.data.body, false);
  });
});

describe("listagem e id de produto (schema)", () => {
  it("aplica defaults: página 1, limite 10, só ativos", () => {
    const r = run(listProductsSchema, { query: {} });
    assert.equal(r.success, true);
    if (r.success) assert.deepEqual(r.data.query, { page: 1, limit: 10, ativo: true });
  });

  it("converte query string (tudo chega como texto)", () => {
    const r = run(listProductsSchema, { query: { page: "2", limit: "5", ativo: "false", busca: "  coca " } });
    assert.equal(r.success, true);
    if (r.success) assert.deepEqual(r.data.query, { page: 2, limit: 5, ativo: false, busca: "coca" });
  });

  it("rejeita limite acima de 100, página 0 e ativo inválido", () => {
    assert.equal(run(listProductsSchema, { query: { limit: "101" } }).success, false);
    assert.equal(run(listProductsSchema, { query: { page: "0" } }).success, false);
    assert.equal(run(listProductsSchema, { query: { ativo: "talvez" } }).success, false);
  });

  it("valida o id da rota", () => {
    assert.equal(run(productIdSchema, { params: { id: uuid(1) } }).success, true);
    assert.equal(run(productIdSchema, { params: { id: "abc" } }).success, false);
  });
});
