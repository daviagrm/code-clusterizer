import hljs from 'highlight.js/lib/core'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import java from 'highlight.js/lib/languages/java'
import python from 'highlight.js/lib/languages/python'
import 'highlight.js/styles/github.css'
import { useMemo } from 'react'

hljs.registerLanguage('c', c)
hljs.registerLanguage('cpp', cpp)
hljs.registerLanguage('java', java)
hljs.registerLanguage('python', python)

interface Props {
  codigo: string
  linguagem?: string
}

export default function CodigoFonte({ codigo, linguagem }: Props) {
  const html = useMemo(() => {
    if (linguagem && hljs.getLanguage(linguagem)) {
      return hljs.highlight(codigo, { language: linguagem }).value
    }
    return hljs.highlightAuto(codigo, ['c', 'cpp', 'java', 'python']).value
  }, [codigo, linguagem])

  return (
    <pre className="m-0 max-h-[520px] overflow-auto rounded-md border border-borda text-[0.85rem]">
      <code className="hljs" dangerouslySetInnerHTML={{ __html: html }} />
    </pre>
  )
}
