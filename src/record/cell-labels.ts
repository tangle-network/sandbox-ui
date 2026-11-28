/**
 * A rehype plugin for Markdown tables: each body cell carries its column's header text as `data-label`, and a row's first
 * cell is its `data-primary` title, so ui's data table can stack the row into labelled pairs on a phone instead of squeezing
 * every column to its longest word.
 */
interface HastNode { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: HastNode[] }

const text = (node: HastNode): string => node.type === 'text' ? node.value ?? '' : (node.children ?? []).map(text).join('')
/** The nearest descendants named `tag`, without looking inside a match. */
const find = (node: HastNode, tag: string): HastNode[] =>
  (node.children ?? []).flatMap(child => child.type !== 'element' ? [] : child.tagName === tag ? [child] : find(child, tag))

export function rehypeCellLabels() {
  return (tree: unknown) => {
    for (const table of find(tree as HastNode, 'table')) {
      const head = find(table, 'thead')[0]
      const labels = head ? find(head, 'th').map(cell => text(cell).trim()) : []
      for (const row of find(table, 'tbody').flatMap(body => find(body, 'tr'))) {
        const cells = (row.children ?? []).filter(cell => cell.type === 'element')
        cells.forEach((cell, i) => { cell.properties = { ...cell.properties, dataLabel: labels[i] ?? '', ...(i === 0 ? { dataPrimary: true } : {}) } })
      }
    }
  }
}
