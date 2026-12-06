import { useEffect, useState } from "react";
import { PackagePlus, Pencil, Trash2 } from "lucide-react";
import Barra from "./Barra";
import { api } from "./api";
import { listarTodosProdutos, resumoEstoque } from "./produtos.js";
import "./css/Produtos.css";

const formVazio = {
  nome: "",
  preco_custo: "",
  preco_venda: "",
  quantidade_estoque: "",
  estoque_minimo: "",
};

function numero(valor) {
  const n = Number(valor);
  return (Number.isFinite(n) ? n : 0).toLocaleString("pt-BR");
}

function moeda(valor) {
  const n = Number(valor);
  return (Number.isFinite(n) ? n : 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function estoqueBaixo(produto) {
  return Number(produto.quantidade_estoque) <= Number(produto.estoque_minimo);
}

function formDoProduto(produto) {
  return {
    nome: produto.nome,
    preco_custo: Number(produto.preco_custo).toFixed(2),
    preco_venda: Number(produto.preco_venda).toFixed(2),
    quantidade_estoque: String(Number(produto.quantidade_estoque)),
    estoque_minimo: String(Number(produto.estoque_minimo)),
  };
}

function Produtos({ irPara }) {
  const [produtos, setProdutos] = useState([]);
  const [versao, setVersao] = useState(0);

  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(formVazio);

  const [excluindo, setExcluindo] = useState(null);

  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let ativo = true;

    async function carregar() {
      try {
        const lista = await listarTodosProdutos();
        if (ativo) setProdutos(lista);
      } catch {
        if (ativo) setProdutos([]);
      }
    }

    carregar();
    return () => {
      ativo = false;
    };
  }, [versao]);

  const resumo = resumoEstoque(produtos);

  function abrirNovo() {
    setEditando(null);
    setForm(formVazio);
    setErro("");
    setModalAberto(true);
  }

  function abrirEdicao(produto) {
    setEditando(produto);
    setForm(formDoProduto(produto));
    setErro("");
    setModalAberto(true);
  }

  function abrirExclusao(produto) {
    setExcluindo(produto);
    setErro("");
  }

  function alterar(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  function mensagemDeErro(err, padrao) {
    return err.status
      ? err.message || padrao
      : "Não foi possível conectar ao servidor.";
  }

  async function salvar(e) {
    e.preventDefault();
    setErro("");
    setEnviando(true);

    const corpo = {
      nome: form.nome.trim(),
      preco_custo: Number(form.preco_custo),
      preco_venda: Number(form.preco_venda),
      quantidade_estoque: Number(form.quantidade_estoque || 0),
      estoque_minimo: Number(form.estoque_minimo || 0),
    };

    try {
      if (editando) {
        await api(`/products/${editando.id}`, { metodo: "PATCH", corpo });
      } else {
        await api("/products", { metodo: "POST", corpo });
      }

      setModalAberto(false);
      setVersao((v) => v + 1);
    } catch (err) {
      setErro(mensagemDeErro(err, "Não foi possível salvar o produto."));
    } finally {
      setEnviando(false);
    }
  }

  async function excluir() {
    setErro("");
    setEnviando(true);

    try {
      await api(`/products/${excluindo.id}`, { metodo: "DELETE" });

      setExcluindo(null);
      setVersao((v) => v + 1);
    } catch (err) {
      setErro(mensagemDeErro(err, "Não foi possível excluir o produto."));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="prod">
      <Barra irPara={irPara} />

      <main className="prod-conteudo">
        <div className="prod-titulo">
          <h1>Produtos e Estoque</h1>
          <button className="prod-novo" onClick={abrirNovo}>
            + Novo Produto
          </button>
        </div>

        <div className="prod-cards">
          <div className="prod-card">
            <p className="prod-card-titulo">Itens cadastrados</p>
            <p className="prod-card-valor">{numero(resumo.itens)} Produtos</p>
          </div>

          <div className="prod-card">
            <p className="prod-card-titulo">Valor Total em Estoque</p>
            <p className="prod-card-valor negrito">{moeda(resumo.valor_total)}</p>
          </div>

          <div className="prod-card">
            <p className="prod-card-titulo">Alerta de Estoque Baixo</p>
            <p className="prod-card-valor alerta">
              {numero(resumo.estoque_baixo)} Produto (s)
            </p>
          </div>
        </div>

        <section className="prod-lista">
          <h2>Produtos cadastrados</h2>

          {produtos.length === 0 ? (
            <p className="prod-vazio">Nenhum produto cadastrado.</p>
          ) : (
            <div className="prod-grade">
              {produtos.map((p) => (
                <article className="prod-item" key={p.id}>
                  <div className="prod-item-topo">
                    <h3>{p.nome}</h3>
                    {estoqueBaixo(p) && (
                      <span className="prod-tag">Estoque baixo</span>
                    )}
                  </div>

                  <p className="prod-item-rotulo">Em estoque</p>
                  <p
                    className={
                      estoqueBaixo(p) ? "prod-item-qtd baixo" : "prod-item-qtd"
                    }
                  >
                    {numero(p.quantidade_estoque)}
                  </p>

                  <dl className="prod-item-dados">
                    <div>
                      <dt>Preço de venda</dt>
                      <dd>{moeda(p.preco_venda)}</dd>
                    </div>
                    <div>
                      <dt>Preço de custo</dt>
                      <dd>{moeda(p.preco_custo)}</dd>
                    </div>
                    <div>
                      <dt>Estoque mínimo</dt>
                      <dd>{numero(p.estoque_minimo)}</dd>
                    </div>
                  </dl>

                  <div className="prod-item-acoes">
                    <button type="button" onClick={() => abrirEdicao(p)}>
                      <Pencil size={16} /> Editar
                    </button>
                    <button
                      type="button"
                      className="perigo"
                      onClick={() => abrirExclusao(p)}
                    >
                      <Trash2 size={16} /> Excluir
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      {modalAberto && (
        <div className="prod-fundo" onClick={() => setModalAberto(false)}>
          <form
            className="prod-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={salvar}
          >
            <h2>
              {editando ? <Pencil size={26} /> : <PackagePlus size={26} />}
              {editando ? "Editar Produto" : "Cadastrar Novo Produto"}
            </h2>
            <hr />

            <label htmlFor="nome">Nome do Produto</label>
            <input
              id="nome"
              name="nome"
              type="text"
              value={form.nome}
              onChange={alterar}
              required
            />

            <div className="prod-linha">
              <div>
                <label htmlFor="preco_custo">Preço de Custo</label>
                <input
                  id="preco_custo"
                  name="preco_custo"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.preco_custo}
                  onChange={alterar}
                  required
                />
              </div>

              <div>
                <label htmlFor="preco_venda">Preço de Venda</label>
                <input
                  id="preco_venda"
                  name="preco_venda"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.preco_venda}
                  onChange={alterar}
                  required
                />
              </div>
            </div>

            <div className="prod-linha">
              <div>
                <label htmlFor="quantidade_estoque">Quantidade de Estoque</label>
                <input
                  id="quantidade_estoque"
                  name="quantidade_estoque"
                  type="number"
                  min="0"
                  step="any"
                  value={form.quantidade_estoque}
                  onChange={alterar}
                />
              </div>

              <div>
                <label htmlFor="estoque_minimo">Estoque Mínimo</label>
                <input
                  id="estoque_minimo"
                  name="estoque_minimo"
                  type="number"
                  min="0"
                  step="any"
                  value={form.estoque_minimo}
                  onChange={alterar}
                />
              </div>
            </div>

            {erro && <p className="prod-erro">{erro}</p>}

            <div className="prod-botoes">
              <button
                type="button"
                className="prod-cancelar"
                onClick={() => setModalAberto(false)}
              >
                Cancelar
              </button>
              <button type="submit" className="prod-salvar" disabled={enviando}>
                {enviando ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </form>
        </div>
      )}

      {excluindo && (
        <div className="prod-fundo" onClick={() => setExcluindo(null)}>
          <div
            className="prod-modal perigo"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>
              <Trash2 size={26} /> Excluir Produto
            </h2>
            <hr />

            <p className="prod-confirma">
              Deseja excluir <strong>{excluindo.nome}</strong>? Ele deixa de
              aparecer na lista e nas vendas, e o histórico de vendas já feitas
              é mantido.
            </p>

            {erro && <p className="prod-erro">{erro}</p>}

            <div className="prod-botoes">
              <button
                type="button"
                className="prod-cancelar"
                onClick={() => setExcluindo(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="prod-excluir"
                disabled={enviando}
                onClick={excluir}
              >
                {enviando ? "Excluindo..." : "Excluir"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Produtos;