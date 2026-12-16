// Quadro de OS: uma coluna por status, em ordem de prioridade, com uma página da listagem por vez
// (RF-14, ADR 0005, ADR 0013).

import { chamarApi, consultaComFiltros } from "/comum/api.js";
import {
  NOMES_DOS_STATUS,
  campo,
  campoDeSelecao,
  el,
  executarComAviso,
  lerFormulario,
  moeda,
  trocarConteudo,
} from "/comum/dom.js";

// Repete a ordem de PrioridadeStatusOS, do domínio: a API não a informa, e as colunas sem OS também
// aparecem.
const STATUS_EM_ANDAMENTO = [
  "EM_EXECUCAO",
  "AGUARDANDO_EXECUCAO",
  "AGUARDANDO_PECA",
  "AGUARDANDO_APROVACAO",
  "EM_DIAGNOSTICO",
  "RECEBIDA",
];
const STATUS_ENCERRADOS = ["FINALIZADA", "ENTREGUE", "CANCELADA"];
const OPCOES_DE_STATUS = [
  ["", "Em andamento"],
  ...[...STATUS_EM_ANDAMENTO, ...STATUS_ENCERRADOS].map((status) => [status, NOMES_DOS_STATUS[status]]),
];
const OS_POR_PAGINA = 50;

// O detalhamento da OS traz só o id do mecânico; a listagem traz o nome. O detalhe usa este
// mapa quando a OS foi aberta a partir do quadro.
export const nomeDoMecanicoPorOS = new Map();

const SEM_FILTROS = { placa: "", documento: "", minhas: false, status: "" };
const filtrosDoQuadro = { ...SEM_FILTROS };
let paginaAtual = 1;
let ultimaConsulta = 0;

export async function mostrarQuadro(alvo, sessao) {
  const areaDoAviso = el("div");
  const areaDoQuadro = el("div", { tabindex: "-1" }, avisoDeCarga());
  const irParaPagina = async (pagina) => {
    const resultado = await executarComAviso(areaDoAviso, () => carregar(areaDoQuadro, sessao, pagina, trocarDePagina));
    // Os botões de página ficam no fim do quadro, longe do aviso de erro e do primeiro cartão.
    areaDoAviso.scrollIntoView({ block: "nearest" });
    if (!resultado.ok && !areaDoQuadro.querySelector(".quadro")) trocarConteudo(areaDoQuadro);
    return resultado;
  };
  const trocarDePagina = async (pagina) => {
    await irParaPagina(pagina);
    // O botão acionado sai da tela com a página antiga, e o foco do teclado iria para o início do documento.
    if (document.activeElement === document.body) areaDoQuadro.focus({ preventScroll: true });
  };
  const seletorDeStatus = campoDeSelecao("Status", "status", OPCOES_DE_STATUS);
  seletorDeStatus.querySelector("select").value = filtrosDoQuadro.status;
  const filtros = el(
    "form",
    {
      classe: "linha cartao",
      onsubmit: (evento) => {
        evento.preventDefault();
        const dados = lerFormulario(filtros);
        const mudou = aplicarFiltros({
          placa: dados.placa,
          documento: dados.documento,
          minhas: dados.minhas === "on",
          status: dados.status,
        });
        // Se a consulta falhar, os botões do quadro anterior navegariam com os filtros novos.
        if (mudou) trocarConteudo(areaDoQuadro, avisoDeCarga());
        irParaPagina(paginaAtual);
      },
    },
    campo("Placa", { name: "placa", value: filtrosDoQuadro.placa, placeholder: "ABC1D23" }),
    campo("CPF/CNPJ do cliente", { name: "documento", value: filtrosDoQuadro.documento }),
    seletorDeStatus,
    sessao.perfil === "MECANICO" &&
      el(
        "label",
        { classe: "opcao" },
        el("input", { type: "checkbox", name: "minhas", checked: filtrosDoQuadro.minhas }),
        "Só as minhas",
      ),
    el("button", { type: "submit", classe: "primario" }, "Atualizar"),
  );

  trocarConteudo(
    alvo,
    el(
      "div",
      { classe: "barra" },
      el("h1", {}, "Quadro de OS"),
      sessao.perfil !== "MECANICO" && el("a", { classe: "botao primario", href: "#/nova-os" }, "Nova OS"),
    ),
    filtros,
    areaDoAviso,
    areaDoQuadro,
  );
  await irParaPagina(paginaAtual);
}

export function limparFiltrosDoQuadro() {
  Object.assign(filtrosDoQuadro, SEM_FILTROS);
  paginaAtual = 1;
  // Descarta a consulta em andamento, que gravaria de novo a página de quem saiu.
  ultimaConsulta++;
}

function avisoDeCarga() {
  return el("p", { classe: "suave" }, "Carregando...");
}

function aplicarFiltros(novos) {
  const mudou = Object.entries(novos).some(([nome, valor]) => filtrosDoQuadro[nome] !== valor);
  if (mudou) {
    Object.assign(filtrosDoQuadro, novos);
    paginaAtual = 1;
  }
  return mudou;
}

async function carregar(areaDoQuadro, sessao, pagina, trocarDePagina) {
  const consulta = ++ultimaConsulta;
  let resposta;
  try {
    resposta = await buscarPagina(pagina, sessao);
  } catch (erro) {
    if (consulta !== ultimaConsulta) return;
    throw erro;
  }
  // A resposta que chega depois de uma consulta mais nova é de outro filtro ou de outra página.
  if (consulta !== ultimaConsulta) return;

  const { itens: ordens, total } = resposta;
  const ultimaPagina = Math.max(1, Math.ceil(total / OS_POR_PAGINA));
  // A página deixa de existir quando as OS dela mudam de status entre uma consulta e outra.
  if (pagina > ultimaPagina) return carregar(areaDoQuadro, sessao, ultimaPagina, trocarDePagina);

  paginaAtual = pagina;
  for (const os of ordens) nomeDoMecanicoPorOS.set(os.id, os.mecanico_nome);

  const textoSemOS = ultimaPagina > 1 ? "Nenhuma OS nesta página." : "Nenhuma OS.";
  const colunas = filtrosDoQuadro.status ? [filtrosDoQuadro.status] : STATUS_EM_ANDAMENTO;
  trocarConteudo(
    areaDoQuadro,
    el(
      "div",
      { classe: colunas.length === 1 ? "quadro quadro-de-um-status" : "quadro" },
      colunas.map((status) => coluna(status, ordens.filter((os) => os.status === status), textoSemOS)),
    ),
    ultimaPagina > 1 && navegacao(pagina, ultimaPagina, trocarDePagina),
    el("p", { classe: "suave" }, `${resumoDaPagina(pagina, ordens.length, total)} ${horaDaAtualizacao()}`),
  );
}

function buscarPagina(pagina, sessao) {
  return chamarApi(
    "GET",
    consultaComFiltros("/ordens-servico", {
      placa: filtrosDoQuadro.placa.trim().toUpperCase().replace(/[^A-Z0-9]/g, ""),
      documento: filtrosDoQuadro.documento.trim(),
      mecanico_id: filtrosDoQuadro.minhas && sessao.perfil === "MECANICO" ? sessao.usuarioId : "",
      status: filtrosDoQuadro.status,
      limit: OS_POR_PAGINA,
      offset: (pagina - 1) * OS_POR_PAGINA,
    }),
  );
}

function resumoDaPagina(pagina, quantidade, total) {
  if (!total) return "Nenhuma OS encontrada.";
  const primeira = (pagina - 1) * OS_POR_PAGINA + 1;
  return `${primeira} a ${primeira + quantidade - 1} de ${total} OS.`;
}

function horaDaAtualizacao() {
  return `Atualizado às ${new Date().toLocaleTimeString("pt-BR")}.`;
}

function navegacao(pagina, ultimaPagina, trocarDePagina) {
  const botao = (texto, destino, desabilitado) =>
    el("button", { type: "button", disabled: desabilitado, onclick: () => navegarPara(destino) }, texto);
  const primeira = botao("Primeira", 1, pagina === 1);
  const anterior = botao("Anterior", pagina - 1, pagina === 1);
  const proxima = botao("Próxima", pagina + 1, pagina === ultimaPagina);
  const ultima = botao("Última", ultimaPagina, pagina === ultimaPagina);

  async function navegarPara(destino) {
    const habilitados = [primeira, anterior, proxima, ultima].filter((b) => !b.disabled);
    for (const b of habilitados) b.disabled = true;
    await trocarDePagina(destino);
    for (const b of habilitados) b.disabled = false;
  }

  return el(
    "nav",
    { classe: "paginacao", "aria-label": "Páginas do quadro" },
    primeira,
    anterior,
    el("span", {}, `Página ${pagina} de ${ultimaPagina}`),
    proxima,
    ultima,
  );
}

function coluna(status, ordens, textoSemOS) {
  return el(
    "section",
    // No celular as colunas vazias somem, para a lista mostrar só o que tem OS.
    { classe: ordens.length ? "coluna" : "coluna sem-os", "aria-label": NOMES_DOS_STATUS[status] },
    el("h2", {}, NOMES_DOS_STATUS[status], el("span", { classe: "contador" }, ordens.length)),
    ordens.length ? ordens.map(cartaoDaOS) : el("p", { classe: "vazio" }, textoSemOS),
  );
}

function cartaoDaOS(os) {
  return el(
    "a",
    { classe: "cartao-os", href: `#/os/${os.id}` },
    el("strong", {}, os.placa),
    el("span", {}, os.cliente_nome),
    el("small", {}, os.numero),
    el("small", {}, os.mecanico_nome ? `Mecânico: ${os.mecanico_nome}` : "Sem mecânico"),
    os.valor_total !== null && el("small", {}, `Orçamento: ${moeda(os.valor_total)}`),
  );
}
