/**
 * TESTE PONTA A PONTA (usa o banco do .env de verdade!)
 *
 * Percorre o fluxo da loja inteiro e confere os números:
 * cadastro -> produto -> entrada de estoque -> vendas -> fiado -> pagamento -> painel.
 *
 * Cria usuários de teste com email aleatório e APAGA tudo que criou no final.
 * Rode com:  npm run test:e2e
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { PrismaClient } from "@prisma/client";

process.env.NODE_ENV = "test"; // desliga o rate limit do login durante o teste

let server: Server;
let baseUrl = "";
let prisma: PrismaClient;

const run = Date.now().toString(36);
const emailA = `e2e-a-${run}@teste.com`;
const emailB = `e2e-b-${run}@teste.com`;
const senha = "senha-segura-123";

const ids: { userA?: string; userB?: string } = {};
let tokenA = "";
let tokenB = "";
let produtoId = "";
let clienteId = "";

async function api(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

const num = (v: unknown) => Number(v);

before(async () => {
  const { app } = await import("../../src/app");
  ({ prisma } = await import("../../src/lib/prisma"));
  await new Promise<void>((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  // Limpeza na ordem certa por causa das chaves estrangeiras
  for (const usuario_id of [ids.userA, ids.userB].filter(Boolean) as string[]) {
    await prisma.pagamentos.deleteMany({ where: { usuario_id } });
    await prisma.entradas_estoque.deleteMany({ where: { usuario_id } });
    await prisma.vendas.deleteMany({ where: { usuario_id } }); // itens_venda caem em cascata
    await prisma.produtos.deleteMany({ where: { usuario_id } });
    await prisma.clientes.deleteMany({ where: { usuario_id } });
    await prisma.usuarios_api.deleteMany({ where: { id: usuario_id } });
  }
  await prisma.$disconnect();
  await new Promise((resolve) => server.close(resolve));
});

describe("infra", () => {
  it("GET /health", async () => {
    const r = await api("GET", "/health");
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { status: "ok" });
  });

  it("rota inexistente devolve 404 em JSON", async () => {
    const r = await api("GET", "/nao-existe");
    assert.equal(r.status, 404);
  });

  it("JSON malformado devolve 400 (e não 500)", async () => {
    const res = await fetch(baseUrl + "/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{ isso nao e json",
    });
    assert.equal(res.status, 400);
  });
});

describe("RF01 - cadastro e login", () => {
  it("cadastra usuário e NUNCA devolve a senha/hash", async () => {
    const r = await api("POST", "/auth/register", { nome: "Loja A", email: emailA, senha });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.email, emailA);
    assert.equal("senha" in r.body, false);
    assert.equal("senha_hash" in r.body, false);
    ids.userA = r.body.id;
  });

  it("não deixa cadastrar o mesmo email duas vezes (409)", async () => {
    const r = await api("POST", "/auth/register", { nome: "Loja A", email: emailA, senha });
    assert.equal(r.status, 409);
  });

  it("dados inválidos devolvem 400 com lista de erros", async () => {
    const r = await api("POST", "/auth/register", { nome: "A", email: "x", senha: "1" });
    assert.equal(r.status, 400);
    assert.ok(Array.isArray(r.body.errors) && r.body.errors.length >= 3);
  });

  it("login com senha errada e com email inexistente dão a MESMA resposta (401)", async () => {
    const errada = await api("POST", "/auth/login", { email: emailA, senha: "senha-errada-123" });
    const inexistente = await api("POST", "/auth/login", { email: `nao-${run}@teste.com`, senha });
    assert.equal(errada.status, 401);
    assert.equal(inexistente.status, 401);
    assert.deepEqual(errada.body, inexistente.body);
  });

  it("login correto devolve token", async () => {
    const r = await api("POST", "/auth/login", { email: emailA, senha });
    assert.equal(r.status, 200);
    assert.ok(typeof r.body.token === "string" && r.body.token.split(".").length === 3);
    assert.equal("senha_hash" in r.body.user, false);
    tokenA = r.body.token;
  });

  it("login é case-insensitive no email", async () => {
    const r = await api("POST", "/auth/login", { email: emailA.toUpperCase(), senha });
    assert.equal(r.status, 200);
  });

  it("rota protegida: sem token 401, token falso 401, token válido 200", async () => {
    assert.equal((await api("GET", "/auth/me")).status, 401);
    assert.equal((await api("GET", "/auth/me", undefined, "token.falso.aqui")).status, 401);
    const ok = await api("GET", "/auth/me", undefined, tokenA);
    assert.equal(ok.status, 200);
    assert.equal(ok.body.email, emailA);
  });

  it("cria o usuário B (para testar isolamento entre lojas)", async () => {
    const reg = await api("POST", "/auth/register", { nome: "Loja B", email: emailB, senha });
    assert.equal(reg.status, 201);
    ids.userB = reg.body.id;
    const login = await api("POST", "/auth/login", { email: emailB, senha });
    tokenB = login.body.token;
    assert.ok(tokenB);
  });

  it("usuário só acessa os próprios dados em /users/:id", async () => {
    assert.equal((await api("GET", `/users/${ids.userA}`, undefined, tokenA)).status, 200);
    assert.equal((await api("GET", `/users/${ids.userA}`, undefined, tokenB)).status, 403);
  });
});

describe("RF02 - produtos", () => {
  it("cadastra produto", async () => {
    const r = await api(
      "POST",
      "/products",
      { nome: "Coca 2L", preco_custo: 6, preco_venda: 10, quantidade_estoque: 5, estoque_minimo: 5 },
      tokenA
    );
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(num(r.body.preco_venda), 10);
    assert.equal(num(r.body.quantidade_estoque), 5);
    assert.equal(r.body.ativo, true);
    assert.equal(r.body.usuario_id, ids.userA, "o dono do produto deve ser o usuário do token");
    produtoId = r.body.id;
  });

  it("rejeita produto inválido (400)", async () => {
    const r = await api("POST", "/products", { nome: "X", preco_custo: -1, preco_venda: 0 }, tokenA);
    assert.equal(r.status, 400);
  });

  it("exige login", async () => {
    assert.equal((await api("GET", "/products")).status, 401);
  });

  it("lista e busca por nome", async () => {
    const r = await api("GET", "/products?busca=coca", undefined, tokenA);
    assert.equal(r.status, 200);
    assert.equal(r.body.meta.total, 1);
    const vazio = await api("GET", "/products?busca=zzzz", undefined, tokenA);
    assert.equal(vazio.body.meta.total, 0);
  });

  it("editar o preço NÃO mexe no estoque", async () => {
    const r = await api("PATCH", `/products/${produtoId}`, { preco_venda: 11.5 }, tokenA);
    assert.equal(r.status, 200);
    assert.equal(num(r.body.preco_venda), 11.5);
    assert.equal(num(r.body.quantidade_estoque), 5);
    // volta para 10 para facilitar as contas seguintes
    const volta = await api("PATCH", `/products/${produtoId}`, { preco_venda: 10 }, tokenA);
    assert.equal(num(volta.body.preco_venda), 10);
  });

  it("ISOLAMENTO: outra loja não vê, não edita e não apaga o produto", async () => {
    assert.equal((await api("GET", `/products/${produtoId}`, undefined, tokenB)).status, 404);
    assert.equal((await api("PATCH", `/products/${produtoId}`, { nome: "Hack" }, tokenB)).status, 404);
    assert.equal((await api("DELETE", `/products/${produtoId}`, undefined, tokenB)).status, 404);
    const lista = await api("GET", "/products", undefined, tokenB);
    assert.equal(lista.body.meta.total, 0);
  });
});

describe("RF03 - entrada de mercadoria", () => {
  it("entrada aumenta o estoque (5 + 20 = 25)", async () => {
    const r = await api("POST", "/stock/entries", { produto_id: produtoId, quantidade: 20, observacao: "Reposição" }, tokenA);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(
      num(r.body.produto.quantidade_estoque),
      25,
      "Se ficou 45, o banco já soma sozinho (triggers): mude DB_HANDLES_STOCK_AND_TOTALS para true"
    );
  });

  it("rejeita quantidade zero/negativa e produto de outra loja", async () => {
    assert.equal((await api("POST", "/stock/entries", { produto_id: produtoId, quantidade: 0 }, tokenA)).status, 400);
    assert.equal((await api("POST", "/stock/entries", { produto_id: produtoId, quantidade: 5 }, tokenB)).status, 404);
  });

  it("histórico lista a entrada", async () => {
    const r = await api("GET", `/stock/entries?produto_id=${produtoId}`, undefined, tokenA);
    assert.equal(r.status, 200);
    assert.equal(r.body.meta.total, 1);
  });
});

describe("RF05 - clientes", () => {
  it("cadastra cliente", async () => {
    const r = await api("POST", "/customers", { nome: "Maria", telefone: "88999999999", limite_credito: 100 }, tokenA);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.limite_credito, "100.00");
    assert.equal(r.body.saldo_devedor, "0.00");
    assert.equal(r.body.limite_disponivel, "100.00");
    clienteId = r.body.id;
  });

  it("aceita contato vazio (campo em branco do formulário)", async () => {
    const r = await api("POST", "/customers", { nome: "Sem Contato", telefone: "", limite_credito: 0 }, tokenA);
    assert.equal(r.status, 201, JSON.stringify(r.body));
  });

  it("lista clientes com saldo, limite e resumo da carteira", async () => {
    const r = await api("GET", "/customers?limit=100", undefined, tokenA);
    assert.equal(r.status, 200);
    assert.equal(r.body.resumo.clientes_na_carteira, 2);
    assert.equal(r.body.resumo.total_a_receber, "0.00");
  });

  it("ISOLAMENTO: outra loja não vê o cliente", async () => {
    assert.equal((await api("GET", `/customers/${clienteId}`, undefined, tokenB)).status, 404);
  });
});

describe("RF04 + RF06 - vendas e fiado", () => {
  it("venda À VISTA: total, lucro e baixa de estoque (25 - 2 = 23)", async () => {
    const r = await api(
      "POST",
      "/sales",
      { forma_pagamento: "a_vista", itens: [{ produto_id: produtoId, quantidade: 2 }] },
      tokenA
    );
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(num(r.body.total), 20);
    assert.equal(num(r.body.lucro), 8); // (10 - 6) * 2
    assert.equal(r.body.itens_venda.length, 1);
    assert.equal(num(r.body.itens_venda[0].subtotal), 20);

    const p = await api("GET", `/products/${produtoId}`, undefined, tokenA);
    assert.equal(
      num(p.body.quantidade_estoque),
      23,
      "Se ficou 21, o banco já baixa sozinho (triggers): mude DB_HANDLES_STOCK_AND_TOTALS para true"
    );
  });

  it("venda FIADO exige cliente (400)", async () => {
    const r = await api("POST", "/sales", { forma_pagamento: "fiado", itens: [{ produto_id: produtoId, quantidade: 1 }] }, tokenA);
    assert.equal(r.status, 400);
  });

  it("venda FIADO: baixa estoque (23 - 3 = 20) e cria dívida de 30", async () => {
    const r = await api(
      "POST",
      "/sales",
      { forma_pagamento: "fiado", cliente_id: clienteId, itens: [{ produto_id: produtoId, quantidade: 3 }] },
      tokenA
    );
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(num(r.body.total), 30);
    assert.equal(num(r.body.lucro), 12);

    const p = await api("GET", `/products/${produtoId}`, undefined, tokenA);
    assert.equal(num(p.body.quantidade_estoque), 20);

    const saldo = await api("GET", `/customers/${clienteId}/balance`, undefined, tokenA);
    assert.equal(saldo.body.saldo_devedor, "30.00");
    assert.equal(saldo.body.limite_disponivel, "70.00");

    // o fiado entra no "Total a Receber" da tela de clientes
    const lista = await api("GET", "/customers?limit=100", undefined, tokenA);
    assert.equal(lista.body.resumo.total_a_receber, "30.00");
  });

  it("LIMITE: fiado acima do limite disponível é recusado (409) e não baixa estoque", async () => {
    // disponível = 70; 8 x R$ 10 = 80
    const r = await api(
      "POST",
      "/sales",
      { forma_pagamento: "fiado", cliente_id: clienteId, itens: [{ produto_id: produtoId, quantidade: 8 }] },
      tokenA
    );
    assert.equal(r.status, 409, JSON.stringify(r.body));
    assert.match(r.body.message, /Limite de crédito excedido/);

    const p = await api("GET", `/products/${produtoId}`, undefined, tokenA);
    assert.equal(num(p.body.quantidade_estoque), 20);
  });

  it("LIMITE: cliente com limite 0 não compra fiado", async () => {
    const semLimite = await api("POST", "/customers", { nome: "Zero Limite" }, tokenA);
    assert.equal(semLimite.status, 201, JSON.stringify(semLimite.body));
    const r = await api(
      "POST",
      "/sales",
      { forma_pagamento: "fiado", cliente_id: semLimite.body.id, itens: [{ produto_id: produtoId, quantidade: 1 }] },
      tokenA
    );
    assert.equal(r.status, 409, JSON.stringify(r.body));
  });

  it("SEGURANÇA: preço enviado pelo cliente é ignorado (usa o preço do banco)", async () => {
    const r = await api(
      "POST",
      "/sales",
      { forma_pagamento: "a_vista", itens: [{ produto_id: produtoId, quantidade: 1, preco_unitario: 0.01 }] },
      tokenA
    );
    assert.equal(r.status, 201);
    assert.equal(num(r.body.total), 10);
    // desfaz: devolve 1 unidade ao estoque para manter as contas seguintes
    await api("POST", "/stock/entries", { produto_id: produtoId, quantidade: 1 }, tokenA);
  });

  it("estoque insuficiente: 409, nada é gravado e o estoque não muda (rollback)", async () => {
    const antes = await api("GET", "/sales", undefined, tokenA);
    const r = await api(
      "POST",
      "/sales",
      { forma_pagamento: "a_vista", itens: [{ produto_id: produtoId, quantidade: 999 }] },
      tokenA
    );
    assert.equal(r.status, 409);
    const depois = await api("GET", "/sales", undefined, tokenA);
    assert.equal(depois.body.meta.total, antes.body.meta.total, "nenhuma venda nova pode ter sido criada");
    const p = await api("GET", `/products/${produtoId}`, undefined, tokenA);
    assert.equal(num(p.body.quantidade_estoque), 20);
  });

  it("venda com vários itens: se UM item não tem estoque, a venda inteira falha", async () => {
    const p2 = await api("POST", "/products", { nome: "Guaraná", preco_custo: 4, preco_venda: 8, quantidade_estoque: 1 }, tokenA);
    const r = await api(
      "POST",
      "/sales",
      {
        forma_pagamento: "a_vista",
        itens: [
          { produto_id: produtoId, quantidade: 2 },
          { produto_id: p2.body.id, quantidade: 5 },
        ],
      },
      tokenA
    );
    assert.equal(r.status, 409);
    const p = await api("GET", `/products/${produtoId}`, undefined, tokenA);
    assert.equal(num(p.body.quantidade_estoque), 20, "o item que tinha estoque também não pode ter sido baixado");
  });

  it("vender fracionado (0,5) funciona", async () => {
    const r = await api("POST", "/sales", { forma_pagamento: "a_vista", itens: [{ produto_id: produtoId, quantidade: 0.5 }] }, tokenA);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(num(r.body.total), 5);
    await api("POST", "/stock/entries", { produto_id: produtoId, quantidade: 0.5 }, tokenA); // devolve
  });

  it("ISOLAMENTO: outra loja não vende produto/cliente alheio nem vê as vendas", async () => {
    const r1 = await api("POST", "/sales", { forma_pagamento: "a_vista", itens: [{ produto_id: produtoId, quantidade: 1 }] }, tokenB);
    assert.equal(r1.status, 404);
    const lista = await api("GET", "/sales", undefined, tokenB);
    assert.equal(lista.body.meta.total, 0);
  });

  it("lista vendas com filtro de forma de pagamento e detalhe com itens", async () => {
    const fiados = await api("GET", "/sales?forma_pagamento=fiado", undefined, tokenA);
    assert.equal(fiados.body.meta.total, 1);
    const detalhe = await api("GET", `/sales/${fiados.body.data[0].id}`, undefined, tokenA);
    assert.equal(detalhe.status, 200);
    assert.equal(detalhe.body.clientes.nome, "Maria");
    assert.equal(detalhe.body.itens_venda[0].produtos.nome, "Coca 2L");
  });
});

describe("RF06 - pagamento de fiado e saldo", () => {
  it("pagamento parcial atualiza o saldo (30 - 10 = 20)", async () => {
    const r = await api("POST", "/payments", { cliente_id: clienteId, valor: 10 }, tokenA);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.saldo.saldo_devedor, "20.00");
  });

  it("não aceita pagar mais do que deve (409)", async () => {
    const r = await api("POST", "/payments", { cliente_id: clienteId, valor: 25 }, tokenA);
    assert.equal(r.status, 409);
    const saldo = await api("GET", `/customers/${clienteId}/balance`, undefined, tokenA);
    assert.equal(saldo.body.saldo_devedor, "20.00");
  });

  it("ISOLAMENTO: outra loja não registra pagamento para o cliente", async () => {
    assert.equal((await api("POST", "/payments", { cliente_id: clienteId, valor: 1 }, tokenB)).status, 404);
  });

  it("lista de devedores mostra a Maria com 20.00", async () => {
    const r = await api("GET", "/customers/debtors", undefined, tokenA);
    assert.equal(r.status, 200);
    assert.equal(r.body.length, 1);
    assert.equal(r.body[0].nome, "Maria");
    assert.equal(r.body[0].saldo_devedor, "20.00");
  });

  it("quitar a dívida tira o cliente da lista de devedores", async () => {
    const r = await api("POST", "/payments", { cliente_id: clienteId, valor: 20 }, tokenA);
    assert.equal(r.body.saldo.saldo_devedor, "0.00");
    const devedores = await api("GET", "/customers/debtors", undefined, tokenA);
    assert.equal(devedores.body.length, 0);
  });

  it("cliente com histórico não pode ser excluído (409), nada quebra", async () => {
    const r = await api("DELETE", `/customers/${clienteId}`, undefined, tokenA);
    assert.equal(r.status, 409);
  });
});

describe("RF07 - painel resumo", () => {
  it("vendas do dia: quantidade, total, lucro estimado e fiado a receber", async () => {
    // Estado: vendas de hoje = a_vista 20 + fiado 30 + a_vista 10 + a_vista 5 = 65 (4 vendas)
    // lucro = 8 + 12 + 4 + 2 = 26
    const r = await api("GET", "/dashboard", undefined, tokenA);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.vendas_do_dia.quantidade, 4);
    assert.equal(r.body.vendas_do_dia.total, "65.00");
    assert.equal(r.body.vendas_do_dia.fiado, "30.00");
    assert.equal(r.body.vendas_do_dia.a_vista, "35.00");
    assert.equal(r.body.vendas_do_dia.lucro_estimado, "26.00");
    assert.equal(r.body.fiado.total_a_receber, "0.00"); // Maria quitou tudo
  });

  it("estoque baixo: produto aparece quando o estoque <= mínimo", async () => {
    const antes = await api("GET", "/stock/low", undefined, tokenA);
    assert.equal(antes.body.some((p: any) => p.id === produtoId), false, "20 > 5: ainda não é baixo");

    await api("PATCH", `/products/${produtoId}`, { estoque_minimo: 20 }, tokenA);
    const depois = await api("GET", "/stock/low", undefined, tokenA);
    assert.equal(depois.body.some((p: any) => p.id === produtoId), true, "20 <= 20: deve aparecer");

    const painel = await api("GET", "/dashboard", undefined, tokenA);
    assert.ok(painel.body.estoque_baixo.quantidade >= 1);
  });

  it("painel de um dia sem vendas vem zerado (não dá erro)", async () => {
    const r = await api("GET", "/dashboard?data=2020-01-01", undefined, tokenA);
    assert.equal(r.status, 200);
    assert.equal(r.body.vendas_do_dia.quantidade, 0);
    assert.equal(r.body.vendas_do_dia.total, "0.00");
  });

  it("ISOLAMENTO: o painel da outra loja não mistura dados", async () => {
    const r = await api("GET", "/dashboard", undefined, tokenB);
    assert.equal(r.body.vendas_do_dia.quantidade, 0);
    assert.equal(r.body.estoque_baixo.quantidade, 0);
  });

  it("data inválida no painel devolve 400", async () => {
    assert.equal((await api("GET", "/dashboard?data=ontem", undefined, tokenA)).status, 400);
  });
});

describe("RF02 - excluir (desativar) produto", () => {
  it("DELETE desativa: some da lista padrão, aparece com ativo=false", async () => {
    assert.equal((await api("DELETE", `/products/${produtoId}`, undefined, tokenA)).status, 204);
    const ativos = await api("GET", "/products?busca=coca", undefined, tokenA);
    assert.equal(ativos.body.meta.total, 0);
    const inativos = await api("GET", "/products?ativo=false&busca=coca", undefined, tokenA);
    assert.equal(inativos.body.meta.total, 1);
  });

  it("produto desativado não pode ser vendido (404)", async () => {
    const r = await api("POST", "/sales", { forma_pagamento: "a_vista", itens: [{ produto_id: produtoId, quantidade: 1 }] }, tokenA);
    assert.equal(r.status, 404);
  });

  it("dá para reativar com PATCH ativo=true", async () => {
    const r = await api("PATCH", `/products/${produtoId}`, { ativo: true }, tokenA);
    assert.equal(r.status, 200);
    assert.equal(r.body.ativo, true);
  });
});
