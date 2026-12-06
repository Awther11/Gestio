import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loginSchema, registerSchema } from "../../src/modules/auth/auth.schemas";
import { updateUserSchema } from "../../src/modules/users/users.schemas";
import { createEntrySchema, listEntriesSchema } from "../../src/modules/stock/stock.schemas";
import { createPaymentSchema } from "../../src/modules/payments/payments.schemas";
import { createCustomerSchema, updateCustomerSchema } from "../../src/modules/customers/customers.schemas";
import { dashboardSchema } from "../../src/modules/dashboard/dashboard.schemas";
import { errorPaths, run, uuid } from "./helpers";

describe("RF01 - cadastro e login (schema)", () => {
  it("aceita cadastro válido e normaliza o email para minúsculas", () => {
    const r = run(registerSchema, { body: { nome: "Ana", email: "ANA@Teste.COM", senha: "12345678" } });
    assert.equal(r.success, true);
    if (r.success) assert.equal(r.data.body.email, "ana@teste.com");
  });

  it("rejeita email inválido", () => {
    for (const email of ["ana", "ana@", "@teste.com", "ana teste@x.com"]) {
      const r = run(registerSchema, { body: { nome: "Ana", email, senha: "12345678" } });
      assert.deepEqual(errorPaths(r), ["body.email"], `${email} deveria ser rejeitado`);
    }
  });

  it("rejeita senha curta (<8) e longa demais (>72, limite do bcrypt)", () => {
    assert.deepEqual(errorPaths(run(registerSchema, { body: { nome: "Ana", email: "a@b.com", senha: "1234567" } })), [
      "body.senha",
    ]);
    assert.deepEqual(
      errorPaths(run(registerSchema, { body: { nome: "Ana", email: "a@b.com", senha: "x".repeat(73) } })),
      ["body.senha"]
    );
  });

  it("rejeita nome curto", () => {
    const r = run(registerSchema, { body: { nome: "A", email: "a@b.com", senha: "12345678" } });
    assert.deepEqual(errorPaths(r), ["body.nome"]);
  });

  it("SEGURANÇA: cadastro público não aceita escolher o próprio id/perfil", () => {
    const r = run(registerSchema, {
      body: { nome: "Ana", email: "a@b.com", senha: "12345678", id: uuid(1), role: "ADMIN" },
    });
    assert.equal(r.success, true);
    if (r.success) assert.deepEqual(Object.keys(r.data.body).sort(), ["email", "nome", "senha"]);
  });

  it("login: exige email válido e senha preenchida", () => {
    assert.equal(run(loginSchema, { body: { email: "a@b.com", senha: "x" } }).success, true);
    assert.equal(run(loginSchema, { body: { email: "a@b.com", senha: "" } }).success, false);
    assert.equal(run(loginSchema, { body: { email: "nope", senha: "x" } }).success, false);
  });

  it("login: não impõe a regra de tamanho (não revela a política de senha)", () => {
    assert.equal(run(loginSchema, { body: { email: "a@b.com", senha: "123" } }).success, true);
  });
});

describe("editar usuário (schema)", () => {
  const params = { id: uuid(1) };

  it("rejeita body vazio e aceita edição parcial", () => {
    assert.equal(run(updateUserSchema, { params, body: {} }).success, false);
    const r = run(updateUserSchema, { params, body: { nome: "Novo Nome" } });
    assert.equal(r.success, true);
    if (r.success) assert.deepEqual(r.data.body, { nome: "Novo Nome" });
  });

  it("valida a nova senha", () => {
    assert.equal(run(updateUserSchema, { params, body: { senha: "curta" } }).success, false);
  });
});

describe("RF03 - entrada de estoque (schema)", () => {
  it("aceita entrada válida", () => {
    const r = run(createEntrySchema, { body: { produto_id: uuid(1), quantidade: 20, observacao: "Reposição" } });
    assert.equal(r.success, true);
  });

  it("rejeita quantidade zero ou negativa (entrada não pode diminuir estoque)", () => {
    for (const q of [0, -5]) {
      assert.deepEqual(errorPaths(run(createEntrySchema, { body: { produto_id: uuid(1), quantidade: q } })), [
        "body.quantidade",
      ]);
    }
  });

  it("rejeita produto_id inválido e observação gigante", () => {
    assert.equal(run(createEntrySchema, { body: { produto_id: "x", quantidade: 1 } }).success, false);
    assert.equal(
      run(createEntrySchema, { body: { produto_id: uuid(1), quantidade: 1, observacao: "x".repeat(256) } }).success,
      false
    );
  });

  it("histórico: filtro opcional por produto e paginação padrão", () => {
    const r = run(listEntriesSchema, { query: {} });
    assert.equal(r.success, true);
    if (r.success) assert.deepEqual(r.data.query, { page: 1, limit: 10 });
  });
});

describe("RF06 - pagamento de fiado (schema)", () => {
  it("aceita pagamento válido (inclusive valor em texto)", () => {
    assert.equal(run(createPaymentSchema, { body: { cliente_id: uuid(1), valor: 10 } }).success, true);
    assert.equal(run(createPaymentSchema, { body: { cliente_id: uuid(1), valor: "25.50" } }).success, true);
  });

  it("rejeita valor zero, negativo e com 3 casas decimais", () => {
    for (const valor of [0, -10, 10.005]) {
      assert.equal(
        run(createPaymentSchema, { body: { cliente_id: uuid(1), valor } }).success,
        false,
        `valor ${valor} deveria ser rejeitado`
      );
    }
  });

  it("exige cliente_id válido", () => {
    assert.deepEqual(errorPaths(run(createPaymentSchema, { body: { valor: 10 } })), ["body.cliente_id"]);
  });
});

describe("RF05 - clientes (schema)", () => {
  it("aceita nome com telefone opcional", () => {
    assert.equal(run(createCustomerSchema, { body: { nome: "Maria" } }).success, true);
    assert.equal(run(createCustomerSchema, { body: { nome: "Maria", telefone: "88999999999" } }).success, true);
  });

  it("rejeita nome curto e telefone curto demais", () => {
    assert.equal(run(createCustomerSchema, { body: { nome: "M" } }).success, false);
    assert.equal(run(createCustomerSchema, { body: { nome: "Maria", telefone: "123" } }).success, false);
  });

  it("edição: rejeita body vazio", () => {
    assert.equal(run(updateCustomerSchema, { params: { id: uuid(1) }, body: {} }).success, false);
  });

  it("limite de crédito: padrão 0, aceita número/texto e rejeita negativo", () => {
    const sem = run(createCustomerSchema, { body: { nome: "Maria" } });
    assert.equal(sem.success, true);
    if (sem.success) assert.equal(sem.data.body.limite_credito, 0);

    const texto = run(createCustomerSchema, { body: { nome: "Maria", limite_credito: "150.50" } });
    assert.equal(texto.success, true);
    if (texto.success) assert.equal(texto.data.body.limite_credito, 150.5);

    assert.equal(run(createCustomerSchema, { body: { nome: "Maria", limite_credito: -1 } }).success, false);
    assert.equal(run(createCustomerSchema, { body: { nome: "Maria", limite_credito: 10.005 } }).success, false);
  });

  it("contato em branco vira 'não informado' (o formulário manda string vazia)", () => {
    const r = run(createCustomerSchema, { body: { nome: "Maria", telefone: "" } });
    assert.equal(r.success, true);
    if (r.success) assert.equal(r.data.body.telefone, undefined);
  });

  it("edição parcial do limite não zera os outros campos", () => {
    const r = run(updateCustomerSchema, { params: { id: uuid(1) }, body: { limite_credito: 200 } });
    assert.equal(r.success, true);
    if (r.success) assert.deepEqual(r.data.body, { limite_credito: 200 });
  });
});

describe("RF07 - painel (schema)", () => {
  it("aceita sem data (usa hoje) e com data válida", () => {
    assert.equal(run(dashboardSchema, { query: {} }).success, true);
    assert.equal(run(dashboardSchema, { query: { data: "2026-11-25" } }).success, true);
  });

  it("rejeita data em formato errado ou inexistente", () => {
    for (const d of ["25/11/2026", "2026-11-5", "hoje", "2026-99-99"]) {
      assert.equal(run(dashboardSchema, { query: { data: d } }).success, false, `${d} deveria ser rejeitada`);
    }
  });
});
