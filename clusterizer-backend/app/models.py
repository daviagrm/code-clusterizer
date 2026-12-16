import uuid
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
    false,
    func,
    true,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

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

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    titulo: Mapped[str] = mapped_column(String(200))
    enunciado: Mapped[str | None] = mapped_column(Text)
    publico: Mapped[bool] = mapped_column(default=False, server_default=false())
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

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    exercicio_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("exercicio.id", ondelete="CASCADE"), index=True
    )
    identificador: Mapped[str] = mapped_column(String(100))
    codigo: Mapped[str] = mapped_column(Text)
    codigo_publico: Mapped[bool] = mapped_column(default=True, server_default=true())
    metadados: Mapped[dict[str, Any] | None] = mapped_column(JsonB)

    exercicio: Mapped[Exercicio] = relationship(back_populates="submissoes")
    grupos: Mapped[list["Grupo"]] = relationship(
        secondary=grupo_submissao, back_populates="submissoes"
    )


class Agrupamento(Base):
    __tablename__ = "agrupamento"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    exercicio_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("exercicio.id", ondelete="CASCADE"), index=True
    )
    modelo: Mapped[str] = mapped_column(String(100))
    observacao: Mapped[str | None] = mapped_column(Text)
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
    descricoes: Mapped[list["DescricaoSubmissao"]] = relationship(
        back_populates="agrupamento", cascade="all, delete-orphan"
    )


class Grupo(Base):
    __tablename__ = "grupo"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    agrupamento_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("agrupamento.id", ondelete="CASCADE"), index=True
    )
    nome: Mapped[str] = mapped_column(String(200))
    descricao: Mapped[str | None] = mapped_column(Text)
    atende_ao_enunciado: Mapped[bool | None]
    rotulo_publico: Mapped[bool] = mapped_column(default=True, server_default=true())
    ordem: Mapped[int] = mapped_column(default=0)

    agrupamento: Mapped[Agrupamento] = relationship(back_populates="grupos")
    submissoes: Mapped[list[Submissao]] = relationship(
        secondary=grupo_submissao,
        back_populates="grupos",
        order_by="Submissao.identificador",
    )


class DescricaoSubmissao(Base):
    __tablename__ = "descricao_submissao"
    __table_args__ = (UniqueConstraint("agrupamento_id", "submissao_id"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    agrupamento_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("agrupamento.id", ondelete="CASCADE"), index=True
    )
    submissao_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("submissao.id", ondelete="CASCADE"), index=True
    )
    descricao: Mapped[str] = mapped_column(Text)
    atende_ao_enunciado: Mapped[bool | None]

    agrupamento: Mapped[Agrupamento] = relationship(back_populates="descricoes")
    submissao: Mapped[Submissao] = relationship()


class Usuario(Base):
    __tablename__ = "usuario"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    nome: Mapped[str] = mapped_column(String(200))
    senha_hash: Mapped[str] = mapped_column(String(255))
    admin: Mapped[bool] = mapped_column(default=False)
    ativo: Mapped[bool] = mapped_column(default=True)
    criado_em: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    sessoes: Mapped[list["Sessao"]] = relationship(
        back_populates="usuario", cascade="all, delete-orphan", passive_deletes=True
    )


class Sessao(Base):
    __tablename__ = "sessao"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    usuario_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("usuario.id", ondelete="CASCADE"), index=True
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    criada_em: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expira_em: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    usuario: Mapped[Usuario] = relationship(back_populates="sessoes")
