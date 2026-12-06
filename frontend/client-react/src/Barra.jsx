import { useEffect, useState } from "react";
import {
  Menu,
  Search,
  Home,
  Bell,
  X,
  Box,
  ShoppingBag,
  Users,
  LogOut,
  Pencil,
} from "lucide-react";
import logo from "./img/Logo_Gestio.png";
import { api, idDoToken, limparToken } from "./api";
import "./css/Barra.css";

function iniciais(nome) {
  if (!nome) return "";
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

const menuPrincipal = [
  { nome: "Painel Resumo", icone: Home, tela: "dashboard" },
  { nome: "Produtos e estoque", icone: Box, tela: "produtos" },
  { nome: "Vendas", icone: ShoppingBag, tela: "venda" },
];

const menuRelatorios = [
  { nome: "Clientes e Fiado", icone: Users, tela: "clientes" },
  { nome: "Histórico e Alertas", icone: Bell },
];

function ItemMenu({ item, aoClicar }) {
  const Icone = item.icone;
  return (
    <button className="painel-item" onClick={() => aoClicar(item)}>
      {item.nome}
      <Icone size={22} />
    </button>
  );
}

function Barra({ irPara }) {
  const [menuAberto, setMenuAberto] = useState(false);
  const [perfilAberto, setPerfilAberto] = useState(false);
  const [usuario, setUsuario] = useState({});
  const [versao, setVersao] = useState(0);

  const [nomeAberto, setNomeAberto] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [erroNome, setErroNome] = useState("");
  const [salvandoNome, setSalvandoNome] = useState(false);

  useEffect(() => {
    let ativo = true;

    async function carregar() {
      try {
        const json = await api("/auth/me");
        if (ativo) setUsuario(json?.user || json || {});
      } catch {
        if (ativo) setUsuario({});
      }
    }

    carregar();
    return () => {
      ativo = false;
    };
  }, [versao]);

  const nome = usuario.nome || "";
  const foto = usuario.foto || "";
  const logado = Boolean(nome || foto);

  function abrir(item) {
    setMenuAberto(false);
    if (item.tela) irPara(item.tela);
  }

  function sair() {
    limparToken();
    irPara("login");
  }

  function abrirEdicaoNome() {
    setPerfilAberto(false);
    setNovoNome(nome);
    setErroNome("");
    setNomeAberto(true);
  }

  async function salvarNome(e) {
    e.preventDefault();
    const nomeLimpo = novoNome.trim();

    if (nomeLimpo === nome) {
      setNomeAberto(false);
      return;
    }

    setErroNome("");
    setSalvandoNome(true);

    try {
      const id = usuario.id || idDoToken();

      await api(`/users/${id}`, {
        metodo: "PATCH",
        corpo: { nome: nomeLimpo },
      });

      setUsuario((atual) => ({ ...atual, nome: nomeLimpo }));
      setNomeAberto(false);
      setVersao((v) => v + 1);
    } catch (err) {
      setErroNome(
        err.status
          ? err.message || "Não foi possível alterar o nome."
          : "Não foi possível conectar ao servidor."
      );
    } finally {
      setSalvandoNome(false);
    }
  }

  return (
    <>
      <header className="painel-topo">
        <button className="painel-icone" onClick={() => setMenuAberto(true)}>
          <Menu size={28} />
        </button>

        <div className="painel-busca">
          <Search size={20} />
          <input type="text" placeholder="Buscar tarefas, produtos ou clientes" />
        </div>

        <button className="painel-icone" onClick={() => irPara("dashboard")}>
          <Home size={30} />
        </button>

        {logado && (
          <div className="painel-usuario">
            <button className="painel-icone">
              <Bell size={28} />
            </button>

            <div
              className="painel-perfil"
              onClick={() => setPerfilAberto(!perfilAberto)}
            >
              {foto ? (
                <img className="painel-avatar" src={foto} alt={nome} />
              ) : (
                <div className="painel-avatar">{iniciais(nome)}</div>
              )}
              {nome && <span>{nome}</span>}
            </div>

            {perfilAberto && (
              <>
                <div
                  className="perfil-fundo"
                  onClick={() => setPerfilAberto(false)}
                />
                <div className="perfil-menu">
                  <button onClick={abrirEdicaoNome}>
                    <Pencil size={18} /> Editar nome de usuário
                  </button>
                  <button className="sair" onClick={sair}>
                    <LogOut size={18} /> Sair
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </header>

      {nomeAberto && (
        <div className="nome-fundo" onClick={() => setNomeAberto(false)}>
          <form
            className="nome-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={salvarNome}
          >
            <h2>
              <Pencil size={24} /> Editar nome de usuário
            </h2>
            <hr />

            <label htmlFor="novo-nome">Nome</label>
            <input
              id="novo-nome"
              type="text"
              minLength={2}
              maxLength={100}
              value={novoNome}
              onChange={(e) => setNovoNome(e.target.value)}
              required
              autoFocus
            />

            {erroNome && <p className="nome-erro">{erroNome}</p>}

            <div className="nome-botoes">
              <button
                type="button"
                className="nome-cancelar"
                onClick={() => setNomeAberto(false)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="nome-salvar"
                disabled={salvandoNome}
              >
                {salvandoNome ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </form>
        </div>
      )}

      {menuAberto && (
        <div className="painel-fundo" onClick={() => setMenuAberto(false)} />
      )}

      <aside className={menuAberto ? "painel-menu aberto" : "painel-menu"}>
        <div className="menu-topo">
          <img src={logo} alt="Logo Gestio" />
          <span className="menu-nome">
            Gest<span>io</span>
          </span>
          <button className="menu-fechar" onClick={() => setMenuAberto(false)}>
            <X size={28} />
          </button>
        </div>

        {menuPrincipal.map((item) => (
          <ItemMenu key={item.nome} item={item} aoClicar={abrir} />
        ))}

        <p className="menu-secao">Relatórios & Gestão</p>

        {menuRelatorios.map((item) => (
          <ItemMenu key={item.nome} item={item} aoClicar={abrir} />
        ))}
      </aside>
    </>
  );
}

export default Barra;