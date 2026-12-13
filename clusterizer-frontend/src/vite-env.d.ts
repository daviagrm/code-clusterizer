/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base da API em produção (ex.: https://servidor/api). Padrão: /api. */
  readonly VITE_API_URL?: string
  /** Chave enviada em X-API-Key nas requisições que alteram dados. */
  readonly VITE_API_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
