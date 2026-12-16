from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator


class ExercicioCriar(BaseModel):
    titulo: str = Field(min_length=1, max_length=200)
    enunciado: str | None = None


class ExercicioAlterar(BaseModel):
    publico: bool = Field(description="Público: qualquer pessoa com o link vê, sem login.")


class ExercicioSaida(BaseModel):
    id: UUID
    titulo: str
    enunciado: str | None
    publico: bool
    criado_em: datetime
    n_submissoes: int
    n_agrupamentos: int


class SubmissaoEntrada(BaseModel):
    identificador: str = Field(min_length=1, max_length=100)
    codigo: str
    metadados: dict[str, Any] | None = None


class SubmissaoResumo(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    identificador: str
    codigo_publico: bool


class SubmissaoAlterar(BaseModel):
    codigo_publico: bool = Field(description="Sem login, mostra o código desta submissão.")


class CodigosAlterar(BaseModel):
    codigo_publico: bool = Field(description="Sem login, mostra o código das submissões.")
    ids: list[UUID] | None = Field(
        None, description="Submissões a alterar. Sem a lista, altera todas as do exercício."
    )


class SubmissaoSaida(SubmissaoResumo):
    exercicio_id: UUID
    codigo: str
    metadados: dict[str, Any] | None


class ImportacaoSaida(BaseModel):
    criadas: int
    atualizadas: int


class GrupoEntrada(BaseModel):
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
    identificador: str = Field(
        min_length=1,
        max_length=100,
        validation_alias=AliasChoices("identificador", "codigo_id", "submissao"),
    )
    descricao: str
    atende_ao_enunciado: bool | None = None


def _achatar_descricoes(valor: Any) -> Any:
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
    exercicio_id: UUID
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
    id: UUID
    nome: str
    descricao: str | None
    atende_ao_enunciado: bool | None
    rotulo_publico: bool
    submissoes: list[SubmissaoResumo]


class DescricaoSaida(BaseModel):
    submissao_id: UUID
    identificador: str
    descricao: str
    atende_ao_enunciado: bool | None


class GrupoAlterar(BaseModel):
    rotulo_publico: bool = Field(
        description="Sem login, mostra o nome, a descrição e a avaliação deste grupo."
    )


class AgrupamentoAlterar(BaseModel):
    rotulos_publicos: bool = Field(
        description="Torna públicos (ou esconde) os rótulos de todos os grupos do agrupamento."
    )


class AgrupamentoResumo(BaseModel):
    id: UUID
    exercicio_id: UUID
    modelo: str
    observacao: str | None
    criado_em: datetime
    n_grupos: int
    n_rotulos_publicos: int
    n_agrupadas: int
    n_descricoes: int


class AgrupamentoDetalhe(BaseModel):
    id: UUID
    exercicio_id: UUID
    exercicio_titulo: str
    exercicio_enunciado: str | None
    exercicio_publico: bool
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


class GrupoNome(BaseModel):
    id: UUID
    nome: str


class LadoComparacao(BaseModel):
    id: UUID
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


_EMAIL = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
Senha = Annotated[str, Field(min_length=8, max_length=200)]


class Login(BaseModel):
    email: str = Field(max_length=254)
    senha: str = Field(max_length=200)


class TrocaSenha(BaseModel):
    senha_atual: str = Field(max_length=200)
    senha_nova: Senha


class UsuarioSaida(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    nome: str
    admin: bool
    ativo: bool
    criado_em: datetime


class UsuarioCriar(BaseModel):
    email: str = Field(max_length=254, pattern=_EMAIL)
    nome: str = Field(min_length=1, max_length=200)
    senha: Senha
    admin: bool = False


class UsuarioAlterar(BaseModel):
    nome: str | None = Field(default=None, min_length=1, max_length=200)
    admin: bool | None = None
    ativo: bool | None = None
    senha: Senha | None = None
