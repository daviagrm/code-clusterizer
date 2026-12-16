ALTER TABLE exercicio           ADD COLUMN novo_id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE submissao           ADD COLUMN novo_id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE agrupamento         ADD COLUMN novo_id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE grupo               ADD COLUMN novo_id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE descricao_submissao ADD COLUMN novo_id uuid NOT NULL DEFAULT gen_random_uuid();

ALTER TABLE submissao ADD COLUMN novo_exercicio_id uuid;
UPDATE submissao s SET novo_exercicio_id = e.novo_id FROM exercicio e WHERE s.exercicio_id = e.id;

ALTER TABLE agrupamento ADD COLUMN novo_exercicio_id uuid;
UPDATE agrupamento a SET novo_exercicio_id = e.novo_id FROM exercicio e WHERE a.exercicio_id = e.id;

ALTER TABLE grupo ADD COLUMN novo_agrupamento_id uuid;
UPDATE grupo g SET novo_agrupamento_id = a.novo_id FROM agrupamento a WHERE g.agrupamento_id = a.id;

ALTER TABLE grupo_submissao ADD COLUMN novo_grupo_id uuid, ADD COLUMN novo_submissao_id uuid;
UPDATE grupo_submissao gs SET novo_grupo_id = g.novo_id FROM grupo g WHERE gs.grupo_id = g.id;
UPDATE grupo_submissao gs SET novo_submissao_id = s.novo_id FROM submissao s WHERE gs.submissao_id = s.id;

ALTER TABLE descricao_submissao ADD COLUMN novo_agrupamento_id uuid, ADD COLUMN novo_submissao_id uuid;
UPDATE descricao_submissao d SET novo_agrupamento_id = a.novo_id FROM agrupamento a WHERE d.agrupamento_id = a.id;
UPDATE descricao_submissao d SET novo_submissao_id = s.novo_id FROM submissao s WHERE d.submissao_id = s.id;

ALTER TABLE grupo_submissao     DROP COLUMN grupo_id, DROP COLUMN submissao_id;
ALTER TABLE descricao_submissao DROP COLUMN agrupamento_id, DROP COLUMN submissao_id;
ALTER TABLE grupo               DROP COLUMN agrupamento_id;
ALTER TABLE agrupamento         DROP COLUMN exercicio_id;
ALTER TABLE submissao           DROP COLUMN exercicio_id;
ALTER TABLE descricao_submissao DROP COLUMN id;
ALTER TABLE grupo               DROP COLUMN id;
ALTER TABLE agrupamento         DROP COLUMN id;
ALTER TABLE submissao           DROP COLUMN id;
ALTER TABLE exercicio           DROP COLUMN id;

ALTER TABLE exercicio           RENAME COLUMN novo_id TO id;
ALTER TABLE submissao           RENAME COLUMN novo_id TO id;
ALTER TABLE submissao           RENAME COLUMN novo_exercicio_id TO exercicio_id;
ALTER TABLE agrupamento         RENAME COLUMN novo_id TO id;
ALTER TABLE agrupamento         RENAME COLUMN novo_exercicio_id TO exercicio_id;
ALTER TABLE grupo               RENAME COLUMN novo_id TO id;
ALTER TABLE grupo               RENAME COLUMN novo_agrupamento_id TO agrupamento_id;
ALTER TABLE grupo_submissao     RENAME COLUMN novo_grupo_id TO grupo_id;
ALTER TABLE grupo_submissao     RENAME COLUMN novo_submissao_id TO submissao_id;
ALTER TABLE descricao_submissao RENAME COLUMN novo_id TO id;
ALTER TABLE descricao_submissao RENAME COLUMN novo_agrupamento_id TO agrupamento_id;
ALTER TABLE descricao_submissao RENAME COLUMN novo_submissao_id TO submissao_id;

ALTER TABLE exercicio           ALTER COLUMN id DROP DEFAULT;
ALTER TABLE submissao           ALTER COLUMN id DROP DEFAULT, ALTER COLUMN exercicio_id SET NOT NULL;
ALTER TABLE agrupamento         ALTER COLUMN id DROP DEFAULT, ALTER COLUMN exercicio_id SET NOT NULL;
ALTER TABLE grupo               ALTER COLUMN id DROP DEFAULT, ALTER COLUMN agrupamento_id SET NOT NULL;
ALTER TABLE grupo_submissao     ALTER COLUMN grupo_id SET NOT NULL, ALTER COLUMN submissao_id SET NOT NULL;
ALTER TABLE descricao_submissao ALTER COLUMN id DROP DEFAULT,
                                ALTER COLUMN agrupamento_id SET NOT NULL,
                                ALTER COLUMN submissao_id SET NOT NULL;

ALTER TABLE exercicio           ADD CONSTRAINT exercicio_pkey PRIMARY KEY (id);
ALTER TABLE submissao           ADD CONSTRAINT submissao_pkey PRIMARY KEY (id);
ALTER TABLE agrupamento         ADD CONSTRAINT agrupamento_pkey PRIMARY KEY (id);
ALTER TABLE grupo               ADD CONSTRAINT grupo_pkey PRIMARY KEY (id);
ALTER TABLE grupo_submissao     ADD CONSTRAINT grupo_submissao_pkey PRIMARY KEY (grupo_id, submissao_id);
ALTER TABLE descricao_submissao ADD CONSTRAINT descricao_submissao_pkey PRIMARY KEY (id);

ALTER TABLE submissao ADD CONSTRAINT submissao_exercicio_id_fkey
  FOREIGN KEY (exercicio_id) REFERENCES exercicio(id) ON DELETE CASCADE;
ALTER TABLE agrupamento ADD CONSTRAINT agrupamento_exercicio_id_fkey
  FOREIGN KEY (exercicio_id) REFERENCES exercicio(id) ON DELETE CASCADE;
ALTER TABLE grupo ADD CONSTRAINT grupo_agrupamento_id_fkey
  FOREIGN KEY (agrupamento_id) REFERENCES agrupamento(id) ON DELETE CASCADE;
ALTER TABLE grupo_submissao ADD CONSTRAINT grupo_submissao_grupo_id_fkey
  FOREIGN KEY (grupo_id) REFERENCES grupo(id) ON DELETE CASCADE;
ALTER TABLE grupo_submissao ADD CONSTRAINT grupo_submissao_submissao_id_fkey
  FOREIGN KEY (submissao_id) REFERENCES submissao(id) ON DELETE CASCADE;
ALTER TABLE descricao_submissao ADD CONSTRAINT descricao_submissao_agrupamento_id_fkey
  FOREIGN KEY (agrupamento_id) REFERENCES agrupamento(id) ON DELETE CASCADE;
ALTER TABLE descricao_submissao ADD CONSTRAINT descricao_submissao_submissao_id_fkey
  FOREIGN KEY (submissao_id) REFERENCES submissao(id) ON DELETE CASCADE;

ALTER TABLE submissao ADD CONSTRAINT submissao_exercicio_id_identificador_key
  UNIQUE (exercicio_id, identificador);
ALTER TABLE descricao_submissao ADD CONSTRAINT descricao_submissao_agrupamento_id_submissao_id_key
  UNIQUE (agrupamento_id, submissao_id);

CREATE INDEX ix_submissao_exercicio_id ON submissao (exercicio_id);
CREATE INDEX ix_agrupamento_exercicio_id ON agrupamento (exercicio_id);
CREATE INDEX ix_grupo_agrupamento_id ON grupo (agrupamento_id);
CREATE INDEX ix_descricao_submissao_agrupamento_id ON descricao_submissao (agrupamento_id);
CREATE INDEX ix_descricao_submissao_submissao_id ON descricao_submissao (submissao_id);
