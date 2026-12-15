import {
  Children,
  Fragment,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react'

/** Split a string so each `&` uses the Playfair specimen treatment (`.type-amp`). */
export function ampString(sample: string): ReactNode {
  if (!sample.includes('&')) return sample
  const parts = sample.split('&')
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 ? <span className="type-amp">&amp;</span> : null}
      {part}
    </Fragment>
  ))
}

/** Walk React children (e.g. MDX headings) and Playfair-style any `&`. */
export function ampText(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (typeof child === 'string') return ampString(child)
    if (typeof child === 'number') return child
    if (!isValidElement(child)) return child
    const el = child as ReactElement<{ children?: ReactNode }>
    if (el.props.children == null) return child
    return cloneElement(el, { children: ampText(el.props.children) })
  })
}

export function plainText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(plainText).join('')
  if (isValidElement(node)) {
    return plainText((node as ReactElement<{ children?: ReactNode }>).props.children)
  }
  return ''
}
