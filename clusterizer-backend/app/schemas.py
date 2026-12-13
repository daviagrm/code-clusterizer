from datetime import datetime
from typing import Any

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator

# ---------- Exercícios ----------


class ExercicioCriar(BaseModel):
    titulo: str = Field(min_length=1, max_length=200)
    enunciado: str | None = None


class ExercicioSaida(BaseModel):
    id: int
    titulo: str
    enunciado: str | None
    criado_em: datetime
    n_submissoes: int
    n_agrupamentos: int


# ---------- Submissões ----------


class SubmissaoEntrada(BaseModel):
    identificador: str = Field(min_length=1, max_length=100)
    codigo: str
    metadados: dict[str, Any] | None = None


class SubmissaoResumo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    identificador: str


class SubmissaoSaida(SubmissaoResumo):
    exercicio_id: int
    codigo: str
    metadados: dict[str, Any] | None


class ImportacaoSaida(BaseModel):
    criadas: int
    atualizadas: int


# ---------- Agrupamentos ----------


class GrupoEntrada(BaseModel):
    """Aceita também o formato devolvido pelo LLM: `rotulo` e `codigos`."""

    nome: str = Field(
        min_length=1, max_length=200, validation_alias=AliasChoices("nome", "rotulo")
    )
    descricao: str | None = None
    atende_ao_enunciado: bool | None = None
    submissoes: list[str] = Field(
        description="Identificadores das submissões (os mesmos enviados ao LLM).",
        validation_alias=AliasChoices("submissoes", "codigos"),
    )


class DescricaoEntrada(BaseModel):
    """Descrição de um código feita pela IA. Aceita `codigo_id` como identificador."""

    identificador: str = Field(
        min_length=1,
        max_length=100,
        validation_alias=AliasChoices("identificador", "codigo_id", "submissao"),
    )
    descricao: str
    atende_ao_enunciado: bool | None = None


def _achatar_descricoes(valor: Any) -> Any:
    """Aceita a saída do LLM como vem: `[{"data": [...]}, ...]` ou `{"data": [...]}`."""
    if isinstance(valor, dict):
        valor = [valor]
    if not isinstance(valor, list):
        return valor
    itens = []
    for item in valor:
        if isinstance(item, dict) and isinstance(item.get("data"), list):
            itens.extend(item["data"])
        else:
            itens.append(item)
    return itens


class DescricoesEntrada(BaseModel):
    descricoes: list[DescricaoEntrada] = Field(min_length=1)

    _achatar = field_validator("descricoes", mode="before")(_achatar_descricoes)


class AgrupamentoCriar(BaseModel):
    exercicio_id: int
    modelo: str = Field(min_length=1, max_length=100, examples=["gpt-5-mini"])
    observacao: str | None = Field(
        default=None, description="Ex.: versão do prompt, temperatura."
    )
    resposta_llm: Any = Field(
        default=None, description="Resposta bruta do LLM (objeto JSON ou texto)."
    )
    grupos: list[GrupoEntrada] = Field(min_length=1)
    descricoes: list[DescricaoEntrada] = Field(
        default_factory=list,
        description="Descrições individuais dos códigos (feitas pela IA) usadas no agrupamento.",
    )

    _achatar = field_validator("descricoes", mode="before")(_achatar_descricoes)


class GrupoSaida(BaseModel):
    id: int
    nome: str
    descricao: str | None
    atende_ao_enunciado: bool | None
    submissoes: list[SubmissaoResumo]


class DescricaoSaida(BaseModel):
    submissao_id: int
    identificador: str
    descricao: str
    atende_ao_enunciado: bool | None


class AgrupamentoResumo(BaseModel):
    id: int
    exercicio_id: int
    modelo: str
    observacao: str | None
    criado_em: datetime
    n_grupos: int
    n_agrupadas: int
    n_descricoes: int


class AgrupamentoDetalhe(BaseModel):
    id: int
    exercicio_id: int
    exercicio_titulo: str
    modelo: str
    observacao: str | None
    criado_em: datetime
    resposta_llm: Any
    grupos: list[GrupoSaida]
    descricoes: list[DescricaoSaida]
    nao_agrupadas: list[SubmissaoResumo] = Field(
        description="Submissões do exercício que não aparecem em nenhum grupo."
    )
    duplicadas: list[SubmissaoResumo] = Field(
        description="Submissões que aparecem em mais de um grupo."
    )


# ---------- Comparação ----------


class GrupoNome(BaseModel):
    id: int
    nome: str


class LadoComparacao(BaseModel):
    id: int
    modelo: str
    criado_em: datetime
    grupos: list[GrupoNome]


class ComparacaoSaida(BaseModel):
    a: LadoComparacao
    b: LadoComparacao
    matriz: list[list[int]] = Field(
        description="matriz[i][j] = nº de submissões no grupo i de A e no grupo j de B."
    )
    ari: float | None = Field(
        description="Adjusted Rand Index (1 = agrupamentos idênticos, ~0 = acaso)."
    )
    n_comparadas: int = Field(
        description="Submissões presentes em exatamente um grupo nos dois agrupamentos."
    )
