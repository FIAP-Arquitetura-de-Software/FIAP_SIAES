// Abertura da OS no balcão (RF-13): cliente e veículo novos são cadastrados junto com a OS, que já
// pode nascer com os serviços e as peças pedidos pelo cliente (ADR 0004).
//
// A tela consulta o cadastro ao sair dos campos de documento e placa só para mostrar os campos
// que faltam; quem decide se o cliente e o veículo existem é a rota de abertura.

import { chamarApi, consultaComFiltros } from "/comum/api.js";
import {
  apenasDigitos,
  aviso,
  campo,
  campoDeSelecao,
  el,
  executarComAviso,
  lerFormulario,
  trocarConteudo,
} from "/comum/dom.js";
import { descreverPeca, descreverServico } from "/oficina/detalhe_os.js";

function normalizarPlaca(placa) {
  return (placa ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// Os campos ficam sem `name` para não entrarem na leitura do formulário da OS.
function seletorDeItens({ legenda, rotulo, catalogo, descrever, comQuantidade = false }) {
  const escolhidos = [];
  const areaDaEscolha = el("div");
  const areaDosEscolhidos = el("div");

  const incluir = () => {
    const entradas = [...areaDaEscolha.querySelectorAll("select, input")];
    if (!entradas.every((entrada) => entrada.reportValidity())) return;
    const [selecao, quantidade] = entradas;
    const item = catalogo.find((i) => i.id === selecao.value);
    if (!item) return selecao.focus();
    escolhidos.push({ item, quantidade: Number(quantidade?.value) });
    atualizar();
  };

  const remover = (escolhido) => {
    escolhidos.splice(escolhidos.indexOf(escolhido), 1);
    atualizar();
  };

  const linhaDoEscolhido = (escolhido) =>
    el(
      "tr",
      {},
      el("td", {}, descrever(escolhido.item)),
      comQuantidade && el("td", { classe: "numero" }, escolhido.quantidade),
      el(
        "td",
        { classe: "numero" },
        el(
          "button",
          {
            type: "button",
            classe: "discreto perigo",
            "aria-label": `Remover ${escolhido.item.nome}`,
            onclick: () => remover(escolhido),
          },
          "Remover",
        ),
      ),
    );

  const desenhar = () => {
    const disponiveis = catalogo.filter((item) => !escolhidos.some((e) => e.item === item));
    trocarConteudo(
      areaDaEscolha,
      disponiveis.length
        ? el(
            "div",
            { classe: "linha" },
            campoDeSelecao(rotulo, null, [["", "Escolha..."], ...disponiveis.map((item) => [item.id, descrever(item)])]),
            comQuantidade && campo("Quantidade", { type: "number", min: 1, step: 1, value: 1, required: true }),
            el("button", { type: "button", onclick: incluir }, "Incluir"),
          )
        : el("p", { classe: "suave" }, "Nenhum outro item disponível no catálogo."),
    );
    trocarConteudo(
      areaDosEscolhidos,
      escolhidos.length > 0 &&
        el(
          "div",
          { classe: "tabela-rolavel" },
          el(
            "table",
            {},
            el("thead", {}, el("tr", {}, el("th", {}, "Item"), comQuantidade && el("th", { classe: "numero" }, "Qtd."), el("th", {}))),
            el("tbody", {}, escolhidos.map(linhaDoEscolhido)),
          ),
        ),
    );
  };

  // O botão clicado sai da tela; o foco volta à escolha para quem usa o teclado.
  const atualizar = () => {
    desenhar();
    (areaDaEscolha.querySelector("select") ?? areaDosEscolhidos.querySelector("button"))?.focus();
  };

  desenhar();
  return {
    elemento: el("fieldset", {}, el("legend", {}, legenda), areaDaEscolha, areaDosEscolhidos),
    escolhidos,
    temEscolhaNaoIncluida: () => Boolean(areaDaEscolha.querySelector("select")?.value),
  };
}

export async function mostrarNovaOS(alvo) {
  const [clientes, catalogoDeServicos, catalogoDePecas] = await Promise.all([
    chamarApi("GET", "/clientes"),
    chamarApi("GET", "/servicos"),
    chamarApi("GET", "/pecas"),
  ]);
  const servicos = seletorDeItens({
    legenda: "Serviços (opcional)",
    rotulo: "Serviço",
    catalogo: catalogoDeServicos,
    descrever: descreverServico,
  });
  const pecas = seletorDeItens({
    legenda: "Peças (opcional)",
    rotulo: "Peça",
    catalogo: catalogoDePecas,
    descrever: descreverPeca,
    comQuantidade: true,
  });
  const areaDoAviso = el("div");
  const situacaoDoCliente = el("p", { classe: "suave" });
  const situacaoDoVeiculo = el("p", { classe: "suave" });

  const dadosDoCliente = el(
    "fieldset",
    { hidden: true },
    el("legend", {}, "Cliente novo"),
    el(
      "div",
      { classe: "linha" },
      campo("Nome", { name: "cliente_nome" }),
      campo("E-mail", { name: "cliente_email", type: "email" }),
      campo("Telefone", { name: "cliente_telefone", inputmode: "tel" }),
    ),
  );
  const dadosDoVeiculo = el(
    "fieldset",
    { hidden: true },
    el("legend", {}, "Veículo novo"),
    el(
      "div",
      { classe: "linha" },
      campo("Marca", { name: "veiculo_marca" }),
      campo("Modelo", { name: "veiculo_modelo" }),
      campo("Ano", { name: "veiculo_ano", type: "number", min: 1900, max: 2100 }),
    ),
  );

  let clienteEncontrado = null;

  const exibirGrupo = (grupo, visivel) => {
    grupo.hidden = !visivel;
    for (const entrada of grupo.querySelectorAll("input")) entrada.required = visivel;
  };

  const conferirCliente = () => {
    const digitos = apenasDigitos(formulario.documento.value);
    clienteEncontrado = digitos ? clientes.find((c) => apenasDigitos(c.documento) === digitos) : null;
    if (!digitos) situacaoDoCliente.textContent = "";
    else if (clienteEncontrado) situacaoDoCliente.textContent = `Cliente cadastrado: ${clienteEncontrado.nome}.`;
    else situacaoDoCliente.textContent = "Cliente sem cadastro: preencha os dados abaixo.";
    exibirGrupo(dadosDoCliente, Boolean(digitos) && !clienteEncontrado);
    return conferirVeiculo();
  };

  const conferirVeiculo = async () => {
    const placa = normalizarPlaca(formulario.placa.value);
    if (!placa) {
      situacaoDoVeiculo.textContent = "";
      return exibirGrupo(dadosDoVeiculo, false);
    }
    const veiculos = clienteEncontrado
      ? await chamarApi("GET", consultaComFiltros("/veiculos", { cliente_id: clienteEncontrado.id }))
      : [];
    const veiculo = veiculos.find((v) => normalizarPlaca(v.placa) === placa);
    situacaoDoVeiculo.textContent = veiculo
      ? `Veículo cadastrado: ${veiculo.marca} ${veiculo.modelo} (${veiculo.ano}).`
      : "Veículo sem cadastro neste cliente: preencha os dados abaixo.";
    exibirGrupo(dadosDoVeiculo, !veiculo);
  };

  const formulario = el(
    "form",
    {
      onsubmit: async (evento) => {
        evento.preventDefault();
        if (servicos.temEscolhaNaoIncluida() || pecas.temEscolhaNaoIncluida()) {
          trocarConteudo(areaDoAviso, aviso("Há um item escolhido que não foi incluído. Clique em Incluir ou desfaça a escolha."));
          return;
        }
        const dados = lerFormulario(formulario);
        const corpo = {
          documento: dados.documento,
          placa: normalizarPlaca(dados.placa),
          servicos: servicos.escolhidos.map(({ item }) => ({ servico_id: item.id })),
          pecas: pecas.escolhidos.map(({ item, quantidade }) => ({ peca_id: item.id, quantidade })),
        };
        if (!dadosDoCliente.hidden) {
          corpo.cliente = { nome: dados.cliente_nome, email: dados.cliente_email, telefone: dados.cliente_telefone };
        }
        if (!dadosDoVeiculo.hidden) {
          corpo.veiculo = { marca: dados.veiculo_marca, modelo: dados.veiculo_modelo, ano: Number(dados.veiculo_ano) };
        }
        const { ok, resultado } = await executarComAviso(areaDoAviso, () => chamarApi("POST", "/ordens-servico", corpo));
        if (ok) location.hash = `#/os/${resultado.id}`;
      },
    },
    el(
      "div",
      { classe: "linha" },
      campo("CPF ou CNPJ do cliente", { name: "documento", required: true, onchange: conferirCliente, autocomplete: "off" }),
      campo("Placa", { name: "placa", required: true, placeholder: "ABC1D23", onchange: conferirVeiculo, autocomplete: "off" }),
    ),
    situacaoDoCliente,
    dadosDoCliente,
    situacaoDoVeiculo,
    dadosDoVeiculo,
    servicos.elemento,
    pecas.elemento,
    areaDoAviso,
    el("div", { classe: "acoes" }, el("button", { type: "submit", classe: "primario" }, "Abrir OS"), el("a", { href: "#/quadro", classe: "botao" }, "Voltar")),
  );

  trocarConteudo(
    alvo,
    el("div", { classe: "barra" }, el("h1", {}, "Nova ordem de serviço")),
    el("section", { classe: "cartao" }, formulario),
    clientes.length === 0 && aviso("Nenhum cliente cadastrado ainda: a abertura cadastra o primeiro.", "info"),
  );
  formulario.documento.focus();
}
