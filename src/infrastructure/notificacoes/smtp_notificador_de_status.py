import asyncio
import smtplib
import ssl
from email.message import EmailMessage

from application.ports.notificador_de_status import NotificadorDeStatus

# O `smtplib` aplica o limite a cada operação de rede, e não ao envio inteiro.
_TEMPO_LIMITE_SEGUNDOS = 10


class SmtpNotificadorDeStatus(NotificadorDeStatus):
    """Envia o e-mail pelo `smtplib`, numa thread, para não travar o loop de eventos (ADR 0008).

    Sem usuário, conecta sem autenticação, como no Mailpit. Com usuário, exige STARTTLS antes do
    login, com o certificado do servidor verificado: sem a verificação, que o `smtplib` não faz por
    padrão, um servidor falso no caminho receberia a senha.
    """

    def __init__(
        self,
        *,
        host: str,
        porta: int,
        remetente: str,
        usuario: str | None = None,
        senha: str | None = None,
    ):
        self._host = host
        self._porta = porta
        self._remetente = remetente
        self._usuario = usuario
        self._senha = senha

    async def enviar(self, *, destinatario: str, assunto: str, corpo: str) -> None:
        mensagem = EmailMessage()
        mensagem["From"] = self._remetente
        mensagem["To"] = destinatario
        mensagem["Subject"] = assunto
        mensagem.set_content(corpo)
        await asyncio.to_thread(self._enviar, mensagem)

    def _enviar(self, mensagem: EmailMessage) -> None:
        with smtplib.SMTP(self._host, self._porta, timeout=_TEMPO_LIMITE_SEGUNDOS) as smtp:
            if self._usuario:
                smtp.starttls(context=ssl.create_default_context())
                smtp.login(self._usuario, self._senha or "")
            smtp.send_message(mensagem)
