import smtplib
import ssl

import pytest

from infrastructure.notificacoes.smtp_notificador_de_status import SmtpNotificadorDeStatus


class SmtpFalso:
    def __init__(self, host, porta, timeout):
        self.chamadas: list[str] = []
        self.contexto: ssl.SSLContext | None = None
        self.credenciais: tuple[str, str] | None = None

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return None

    def starttls(self, *, context=None):
        self.chamadas.append("starttls")
        self.contexto = context

    def login(self, usuario, senha):
        self.chamadas.append("login")
        self.credenciais = (usuario, senha)

    def send_message(self, mensagem):
        self.chamadas.append("send_message")


@pytest.fixture
def conexoes(monkeypatch) -> list[SmtpFalso]:
    abertas: list[SmtpFalso] = []

    def conectar(*args, **kwargs):
        abertas.append(SmtpFalso(*args, **kwargs))
        return abertas[-1]

    monkeypatch.setattr(smtplib, "SMTP", conectar)
    return abertas


async def _enviar(**credenciais) -> None:
    notificador = SmtpNotificadorDeStatus(
        host="smtp.exemplo.com", porta=587, remetente="siaes@exemplo.com", **credenciais
    )
    await notificador.enviar(destinatario="maria@exemplo.com", assunto="Assunto", corpo="Corpo")


async def test_com_usuario_verifica_o_certificado_antes_de_enviar_a_senha(conexoes):
    await _enviar(usuario="siaes", senha="senha-de-teste")

    [conexao] = conexoes
    assert conexao.chamadas == ["starttls", "login", "send_message"]
    assert conexao.contexto.verify_mode is ssl.CERT_REQUIRED
    assert conexao.contexto.check_hostname is True
    assert conexao.credenciais == ("siaes", "senha-de-teste")


async def test_sem_usuario_envia_sem_tls_nem_login(conexoes):
    await _enviar()

    assert conexoes[0].chamadas == ["send_message"]
