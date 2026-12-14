"""Reenvios simultâneos da mesma notificação do webhook, em transações reais (RF-28, ADR 0007).

Usa um banco só deste teste (`banco_migrado`), pelo mesmo motivo de
`test_concorrencia_da_reserva.py`: cada envio precisa da própria conexão e do próprio commit.
"""

import asyncio

import pytest
from sqlalchemy import text

from application.events.event_dispatcher import EventDispatcher
from application.use_cases.decidir_orcamento_por_notificacao import DecidirOrcamentoPorNotificacao
from domain.entities.cliente import Cliente
from domain.entities.ordem_servico import OrdemServico
from domain.entities.usuario import Usuario
from domain.entities.veiculo import Veiculo
from domain.value_objects.cpf import CPF
from domain.value_objects.decisao_orcamento import DecisaoOrcamento
from domain.value_objects.numero_os import NumeroOS
from domain.value_objects.perfil_usuario import PerfilUsuario
from domain.value_objects.placa import Placa
from infrastructure.database.engine import criar_fabrica_de_sessoes
from infrastructure.database.unidade_de_trabalho import UnidadeDeTrabalhoSqlAlchemy
from infrastructure.repositories.postgres_cliente_repository import PostgresClienteRepository
from infrastructure.repositories.postgres_notificacao_orcamento_repository import (
    PostgresNotificacaoOrcamentoRepository,
)
from infrastructure.repositories.postgres_ordem_servico_repository import (
    PostgresOrdemServicoRepository,
)
from infrastructure.repositories.postgres_usuario_repository import PostgresUsuarioRepository
from infrastructure.repositories.postgres_veiculo_repository import PostgresVeiculoRepository

# Tempo para o reenvio chegar ao bloqueio da OS; folgado para o CI.
ESPERA_PELO_BLOQUEIO = 1.0
NUMERO = "529-00000001"


@pytest.fixture
def fabrica_de_sessoes(banco_migrado):
    return criar_fabrica_de_sessoes(banco_migrado)


@pytest.fixture
async def os_aguardando_aprovacao(fabrica_de_sessoes) -> OrdemServico:
    mecanico = Usuario(
        nome="Bruno", email="bruno@oficina.com", senha_hash="h", perfil=PerfilUsuario.MECANICO
    )
    cliente = Cliente(
        nome="Carla", documento=CPF("529.982.247-25"), email="c@email.com", telefone="11999990000"
    )
    veiculo = Veiculo(
        cliente_id=cliente.id, placa=Placa("ABC1D23"), marca="Fiat", modelo="Uno", ano=2020
    )
    os = OrdemServico.abrir(
        numero=NumeroOS(NUMERO),
        cliente_id=cliente.id,
        veiculo_id=veiculo.id,
        atendente_id=mecanico.id,
    )
    os.atribuir_mecanico(mecanico, mecanico)
    os.finalizar_orcamento(mecanico.id, servicos_vigentes=[], pecas_vigentes=[])
    async with UnidadeDeTrabalhoSqlAlchemy(fabrica_de_sessoes) as unidade:
        sessao = unidade.sessao
        await PostgresUsuarioRepository(sessao).salvar(mecanico)
        await PostgresClienteRepository(sessao).salvar(cliente)
        await sessao.flush()
        await PostgresVeiculoRepository(sessao).salvar(veiculo)
        await sessao.flush()
        await PostgresOrdemServicoRepository(sessao).salvar(os)
    return os


async def _notificar(sessao):
    transicao = await DecidirOrcamentoPorNotificacao(
        PostgresOrdemServicoRepository(sessao),
        PostgresNotificacaoOrcamentoRepository(sessao),
        EventDispatcher(),
    ).executar("pagamento-9f2c", NUMERO, DecisaoOrcamento.APROVADO)
    return transicao.resultado


async def _notificar_em_transacao_propria(fabrica_de_sessoes):
    async with UnidadeDeTrabalhoSqlAlchemy(fabrica_de_sessoes) as unidade:
        return await _notificar(unidade.sessao)


async def _assert_decisao_gravada_uma_vez(fabrica_de_sessoes, historico_antes: int):
    async with UnidadeDeTrabalhoSqlAlchemy(fabrica_de_sessoes) as unidade:
        os = await PostgresOrdemServicoRepository(unidade.sessao).buscar_por_numero(
            NumeroOS(NUMERO)
        )
        notificacoes = await unidade.sessao.scalar(
            text("SELECT count(*) FROM notificacoes_orcamento")
        )
    assert len(os.historico) == historico_antes + 1
    assert notificacoes == 1


async def test_reenvio_espera_a_primeira_gravar_e_recebe_a_resposta_original(
    fabrica_de_sessoes, os_aguardando_aprovacao
):
    """Com a busca da notificação antes do bloqueio da OS, o reenvio não a encontraria e
    tentaria a transição de novo."""
    async with UnidadeDeTrabalhoSqlAlchemy(fabrica_de_sessoes) as primeira:
        original = await _notificar(primeira.sessao)
        reenvio = asyncio.create_task(_notificar_em_transacao_propria(fabrica_de_sessoes))
        concluidos, _ = await asyncio.wait({reenvio}, timeout=ESPERA_PELO_BLOQUEIO)

        assert not concluidos

    assert await reenvio == original
    await _assert_decisao_gravada_uma_vez(
        fabrica_de_sessoes, len(os_aguardando_aprovacao.historico)
    )


async def test_dois_envios_ao_mesmo_tempo_recebem_a_mesma_resposta(
    fabrica_de_sessoes, os_aguardando_aprovacao
):
    primeira, segunda = await asyncio.gather(
        _notificar_em_transacao_propria(fabrica_de_sessoes),
        _notificar_em_transacao_propria(fabrica_de_sessoes),
    )

    assert primeira == segunda
    await _assert_decisao_gravada_uma_vez(
        fabrica_de_sessoes, len(os_aguardando_aprovacao.historico)
    )
