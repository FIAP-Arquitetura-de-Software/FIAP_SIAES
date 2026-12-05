"""O fluxo novo da Fase 2 do início ao fim, pelas rotas HTTP e com PostgreSQL real (RNF-13).

Abertura da OS com itens (#191), conclusão do orçamento, aprovação pelo webhook (#195), posição
na listagem priorizada (#192) e e-mail ao cliente registrado pelo notificador de teste (#197).
"""

from uuid import uuid4

import pytest
from sqlalchemy import text

from domain.entities.usuario import Usuario
from domain.value_objects.perfil_usuario import PerfilUsuario
from presentation.main import app

EMAIL_DO_CLIENTE = "maria@exemplo.com"
SERVICO = {
    "codigo": "REV-001",
    "nome": "Revisão completa",
    "descricao": "Revisão dos itens de segurança",
    "valor_base": "250.00",
    "tempo_estimado_minutos": 120,
}
PECA = {
    "codigo_referencia": "FLT-001",
    "nome": "Filtro de óleo",
    "preco_unitario": "35.90",
    "prazo_reposicao_dias": 3,
    "quantidade_fisica_inicial": 5,
}


async def _inserir_usuario(conexao, perfil: PerfilUsuario) -> dict[str, str]:
    usuario = Usuario(
        nome=perfil.value.title(),
        email=f"{perfil.value.lower()}-{uuid4().hex[:8]}@oficina.com",
        senha_hash="hash",
        perfil=perfil,
    )
    await conexao.execute(
        text(
            "INSERT INTO usuarios (id, nome, email, senha_hash, perfil, ativo) "
            "VALUES (:id, :nome, :email, :senha_hash, :perfil, true)"
        ),
        {
            "id": usuario.id,
            "nome": usuario.nome,
            "email": usuario.email,
            "senha_hash": usuario.senha_hash,
            "perfil": perfil.value,
        },
    )
    return {"Authorization": f"Bearer {app.state.token_service.emitir(usuario)}"}


def _abertura(documento: str, placa: str, email: str) -> dict:
    return {
        "documento": documento,
        "placa": placa,
        "cliente": {"nome": "Cliente", "email": email, "telefone": "11987654321"},
        "veiculo": {"marca": "Fiat", "modelo": "Uno", "ano": 2015},
    }


class Oficina:
    def __init__(self, http, atendente, mecanico, gerente):
        self.http = http
        self.atendente = atendente
        self.mecanico = mecanico
        self.gerente = gerente

    async def cadastrar(self, rota: str, corpo: dict) -> str:
        resposta = await self.http.post(rota, json=corpo, headers=self.gerente)
        assert resposta.status_code == 201, resposta.text
        return resposta.json()["id"]

    async def abrir_os(self, corpo: dict) -> dict:
        resposta = await self.http.post("/ordens-servico", json=corpo, headers=self.atendente)
        assert resposta.status_code == 201, resposta.text
        return resposta.json()

    async def postar(self, rota: str) -> dict:
        resposta = await self.http.post(rota, headers=self.mecanico)
        assert resposta.status_code == 200, resposta.text
        return resposta.json()


@pytest.fixture
async def oficina(cliente_http, conexao) -> Oficina:
    return Oficina(
        cliente_http,
        await _inserir_usuario(conexao, PerfilUsuario.ATENDENTE),
        await _inserir_usuario(conexao, PerfilUsuario.MECANICO),
        await _inserir_usuario(conexao, PerfilUsuario.GERENTE),
    )


async def test_da_abertura_com_itens_a_aprovacao_pelo_webhook(oficina, emails_enviados):
    servico_id = await oficina.cadastrar("/servicos", SERVICO)
    peca_id = await oficina.cadastrar("/pecas", PECA)
    # Abertas antes da OS do fluxo: pela ordem de abertura, viriam antes dela na listagem.
    recebida = await oficina.abrir_os(_abertura("11144477735", "AAA1A11", "a@exemplo.com"))
    em_diagnostico = await oficina.abrir_os(
        _abertura("52998224725", "BBB2B22", "b@exemplo.com")
    )
    await oficina.postar(f"/ordens-servico/{em_diagnostico['id']}/mecanico")

    os = await oficina.abrir_os(
        _abertura("39053344705", "CCC3C33", EMAIL_DO_CLIENTE)
        | {
            "servicos": [{"servico_id": servico_id}],
            "pecas": [{"peca_id": peca_id, "quantidade": 2}],
        }
    )
    assert os["status"] == "RECEBIDA"
    assert [item["servico_id"] for item in os["servicos"]] == [servico_id]
    assert [(item["peca_id"], item["quantidade"]) for item in os["pecas"]] == [(peca_id, 2)]

    base = f"/ordens-servico/{os['id']}"
    assert (await oficina.postar(f"{base}/mecanico"))["status"] == "EM_DIAGNOSTICO"
    orcada = await oficina.postar(f"{base}/orcamento")
    assert orcada["status"] == "AGUARDANDO_APROVACAO"
    assert orcada["orcamento"]["total"] == "321.80"

    resposta = await oficina.http.post(
        "/webhooks/orcamento",
        json={"id_notificacao": "aprovacao-1", "numero_os": os["numero"], "decisao": "APROVADO"},
        headers={"X-API-Key": app.state.chave_do_webhook},
    )
    assert resposta.status_code == 200, resposta.text
    assert resposta.json()["status"] == "AGUARDANDO_EXECUCAO"

    detalhe = (await oficina.http.get(base, headers=oficina.atendente)).json()
    aprovacao = detalhe["historico"][-1]
    assert (aprovacao["status_novo"], aprovacao["origem"]) == ("AGUARDANDO_EXECUCAO", "CLIENTE")
    assert [item["quantidade_reservada"] for item in detalhe["pecas"]] == [2]

    listagem = (await oficina.http.get("/ordens-servico", headers=oficina.atendente)).json()
    assert listagem["total"] == 3
    assert [(item["numero"], item["status"]) for item in listagem["itens"]] == [
        (os["numero"], "AGUARDANDO_EXECUCAO"),
        (em_diagnostico["numero"], "EM_DIAGNOSTICO"),
        (recebida["numero"], "RECEBIDA"),
    ]

    # Só a conclusão do orçamento avisa o cliente: `AGUARDANDO_EXECUCAO` não está entre os
    # status notificados (ADR 0008).
    [email] = emails_enviados
    assert email["destinatario"] == EMAIL_DO_CLIENTE
    assert email["assunto"] == f"SIAES - OS {os['numero']}: Orçamento aguardando aprovação"
    assert "R$ 321,80" in email["corpo"]
    assert f"/cliente/#numero={os['numero']}" in email["corpo"]
