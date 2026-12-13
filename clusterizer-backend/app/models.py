from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Column,
    DateTime,
    ForeignKey,
    String,
    Table,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

# JSONB no Postgres; JSON comum em outros bancos (ex.: SQLite nos testes).
JsonB = JSON().with_variant(JSONB(), "postgresql")


grupo_submissao = Table(
    "grupo_submissao",
    Base.metadata,
    Column("grupo_id", ForeignKey("grupo.id", ondelete="CASCADE"), primary_key=True),
    Column(
        "submissao_id", ForeignKey("submissao.id", ondelete="CASCADE"), primary_key=True
    ),
)


class Exercicio(Base):
    __tablename__ = "exercicio"

    id: Mapped[int] = mapped_column(primary_key=True)
    titulo: Mapped[str] = mapped_column(String(200))
    enunciado: Mapped[str | None] = mapped_column(Text)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    submissoes: Mapped[list["Submissao"]] = relationship(
        back_populates="exercicio", cascade="all, delete-orphan"
    )
    agrupamentos: Mapped[list["Agrupamento"]] = relationship(
        back_populates="exercicio", cascade="all, delete-orphan"
    )


class Submissao(Base):
    __tablename__ = "submissao"
    __table_args__ = (UniqueConstraint("exercicio_id", "identificador"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    exercicio_id: Mapped[int] = mapped_column(
        ForeignKey("exercicio.id", ondelete="CASCADE"), index=True
    )
    identificador: Mapped[str] = mapped_column(String(100))
    codigo: Mapped[str] = mapped_column(Text)
    metadados: Mapped[dict[str, Any] | None] = mapped_column(JsonB)

    exercicio: Mapped[Exercicio] = relationship(back_populates="submissoes")
    grupos: Mapped[list["Grupo"]] = relationship(
        secondary=grupo_submissao, back_populates="submissoes"
    )


class Agrupamento(Base):
    """Uma execução de agrupamento (um modelo, um prompt, um momento)."""

    __tablename__ = "agrupamento"

    id: Mapped[int] = mapped_column(primary_key=True)
    exercicio_id: Mapped[int] = mapped_column(
        ForeignKey("exercicio.id", ondelete="CASCADE"), index=True
    )
    modelo: Mapped[str] = mapped_column(String(100))
    observacao: Mapped[str | None] = mapped_column(Text)
    # Resposta bruta do LLM, guardada inteira para auditoria/reprodutibilidade.
    resposta_llm: Mapped[Any | None] = mapped_column(JsonB)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    exercicio: Mapped[Exercicio] = relationship(back_populates="agrupamentos")
    grupos: Mapped[list["Grupo"]] = relationship(
        back_populates="agrupamento",
        cascade="all, delete-orphan",
        order_by="Grupo.ordem",
    )
    # Descrições individuais dos códigos, feitas pela IA, que serviram de base ao agrupamento.
    descricoes: Mapped[list["DescricaoSubmissao"]] = relationship(
        back_populates="agrupamento", cascade="all, delete-orphan"
    )


class Grupo(Base):
    __tablename__ = "grupo"

    id: Mapped[int] = mapped_column(primary_key=True)
    agrupamento_id: Mapped[int] = mapped_column(
        ForeignKey("agrupamento.id", ondelete="CASCADE"), index=True
    )
    nome: Mapped[str] = mapped_column(String(200))
    descricao: Mapped[str | None] = mapped_column(Text)
    # Se o LLM julgou que a estratégia do grupo resolve o enunciado (None = não informado).
    atende_ao_enunciado: Mapped[bool | None]
    ordem: Mapped[int] = mapped_column(default=0)

    agrupamento: Mapped[Agrupamento] = relationship(back_populates="grupos")
    submissoes: Mapped[list[Submissao]] = relationship(
        secondary=grupo_submissao,
        back_populates="grupos",
        order_by="Submissao.identificador",
    )


class DescricaoSubmissao(Base):
    """Descrição que a IA fez de um código, usada como entrada do agrupamento."""

    __tablename__ = "descricao_submissao"
    __table_args__ = (UniqueConstraint("agrupamento_id", "submissao_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    agrupamento_id: Mapped[int] = mapped_column(
        ForeignKey("agrupamento.id", ondelete="CASCADE"), index=True
    )
    submissao_id: Mapped[int] = mapped_column(
        ForeignKey("submissao.id", ondelete="CASCADE"), index=True
    )
    descricao: Mapped[str] = mapped_column(Text)
    # Se a IA julgou que este código resolve o enunciado (None = não informado).
    atende_ao_enunciado: Mapped[bool | None]

    agrupamento: Mapped[Agrupamento] = relationship(back_populates="descricoes")
    submissao: Mapped[Submissao] = relationship()
