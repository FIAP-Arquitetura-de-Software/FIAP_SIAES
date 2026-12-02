from uuid import UUID

from application.dtos.ordem_servico import OrdemServicoDTO
from domain.exceptions import EntidadeNaoEncontrada, OrdemServicoInvalida
from domain.repositories.ordem_servico_repository import OrdemServicoRepository
from domain.repositories.usuario_repository import UsuarioRepository
from domain.value_objects.perfil_usuario import PerfilUsuario


class AtribuirMecanico:
    """O mecânico assume a OS, ou o Gerente a atribui a um mecânico, e ela passa a
    `EM_DIAGNOSTICO` (RF-16). As regras de quem pode atribuir ficam na `OrdemServico`.

    Sem `mecanico_id`, o Mecânico assume a OS para si; os demais perfis precisam informá-lo. O
    perfil é lido no cadastro do responsável, que pode ter mudado depois da emissão do token.
    """

    def __init__(self, ordens: OrdemServicoRepository, usuarios: UsuarioRepository):
        self._ordens = ordens
        self._usuarios = usuarios

    async def executar(
        self, os_id: UUID, mecanico_id: UUID | None, responsavel_id: UUID
    ) -> OrdemServicoDTO:
        responsavel = await self._usuarios.buscar_existente_por_id(responsavel_id)
        if mecanico_id is None and responsavel.perfil != PerfilUsuario.MECANICO:
            raise OrdemServicoInvalida("o mecânico é obrigatório")
        os = await self._ordens.buscar_por_id(os_id)
        if os is None:
            raise EntidadeNaoEncontrada("Ordem de serviço", os_id)
        mecanico = (
            responsavel
            if mecanico_id is None
            else await self._usuarios.buscar_existente_por_id(mecanico_id)
        )
        os.atribuir_mecanico(mecanico, responsavel)
        await self._ordens.salvar(os)
        return OrdemServicoDTO.de_entidade(os)
