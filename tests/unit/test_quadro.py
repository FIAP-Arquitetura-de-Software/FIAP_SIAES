"""O quadro da interface web repete, em JavaScript, a ordem de prioridade do domínio (ADR 0013)."""

import re
from pathlib import Path

import presentation.web.oficina
from domain.value_objects.prioridade_status_os import PrioridadeStatusOS

QUADRO_JS = Path(presentation.web.oficina.__file__).with_name("quadro.js")


def test_colunas_do_quadro_seguem_a_prioridade_do_dominio():
    lista = re.search(
        r"const STATUS_EM_ANDAMENTO = \[(.*?)\];", QUADRO_JS.read_text(encoding="utf-8"), re.DOTALL
    )

    assert lista is not None
    assert re.findall(r'"(\w+)"', lista[1]) == [status.value for status in PrioridadeStatusOS.ORDEM]
