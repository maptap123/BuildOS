'use client'

import { useState, type ReactNode } from 'react'

/**
 * Drag to reorder within one tab (issue #16). Dropping an item on another takes that item's
 * place; `onMove(id, toIndex)` gets the new index within this list (see moveInTab). Each tab is
 * its own list, so an item can't be dropped into another tab.
 */
export function SortableList<T extends { id: string }>({ items, enabled, onMove, children, className }: {
  items: T[]
  enabled: boolean
  onMove: (id: string, toIndex: number) => void
  children: (item: T, index: number, drag: { dragging: boolean; over: boolean }) => ReactNode
  className?: string
}) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const reset = () => { setDragId(null); setOver(null) }

  return (
    <div className={className}>
      {items.map((item, index) => (
        <div
          key={item.id}
          draggable={enabled}
          data-testid="sortable-item"
          onDragStart={e => {
            setDragId(item.id)
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', item.id)
          }}
          onDragOver={e => {
            if (!dragId) return
            e.preventDefault()
            setOver(index)
          }}
          onDrop={e => {
            e.preventDefault()
            if (dragId && dragId !== item.id) onMove(dragId, index)
            reset()
          }}
          onDragEnd={reset}
          className={enabled ? 'cursor-grab active:cursor-grabbing' : undefined}
        >
          {children(item, index, { dragging: dragId === item.id, over: over === index && dragId !== item.id })}
        </div>
      ))}
    </div>
  )
}
