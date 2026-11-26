export type EcholComposerFormat =
  | 'bold'
  | 'italic'
  | 'strikethrough'
  | 'link'
  | 'bulletList'
  | 'inlineCode'
  | 'codeBlock'

/** What replaces the selection, and how many characters back from its end the caret goes. */
export type EcholComposerEdit = { text: string; caretBack: number }

function wrap(selected: string, open: string, close: string): EcholComposerEdit {
  return { text: `${open}${selected}${close}`, caretBack: selected ? 0 : close.length }
}

/** The markdown a formatting button writes over `selected`; with nothing selected the caret lands
 *  where the words go. Block formats start on a line of their own. */
export function echolComposerFormatEdit(
  format: EcholComposerFormat,
  selected: string,
  atLineStart: boolean
): EcholComposerEdit {
  const lineBreak = atLineStart ? '' : '\n'
  switch (format) {
    case 'bold':
      return wrap(selected, '**', '**')
    case 'italic':
      return wrap(selected, '_', '_')
    case 'strikethrough':
      return wrap(selected, '~~', '~~')
    case 'inlineCode':
      return wrap(selected, '`', '`')
    case 'link':
      // Selected words become the label and the caret waits for the address; else for the label.
      return selected ? { text: `[${selected}]()`, caretBack: 1 } : { text: '[]()', caretBack: 3 }
    case 'bulletList': {
      const lines = selected ? selected.split('\n').filter((line) => line.trim() !== '') : ['']
      const text = lines.map((line) => (/^\s*[-*+] /.test(line) ? line : `- ${line}`)).join('\n')
      return { text: `${lineBreak}${text}`, caretBack: 0 }
    }
    case 'codeBlock':
      return {
        text: `${lineBreak}\`\`\`\n${selected}\n\`\`\``,
        caretBack: selected ? 0 : 4
      }
  }
}
