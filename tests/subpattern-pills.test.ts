import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Window } from 'happy-dom'
import { expect, it } from 'vitest'
import { SubpatternPills } from '../src/ui/subpattern-pills'

it('renders each technique as a separate sub-pattern pill, preserving literal custom names', () => {
  const root = new Window().document.createElement('div')
  root.innerHTML = renderToStaticMarkup(createElement(SubpatternPills, {
    goals: [
      { pattern: 'Linked List', name: 'Linked-list merge & updates' },
      { pattern: 'Graph', name: 'DFS' }, { pattern: 'Graph', name: 'DSU' },
      { pattern: 'Personal', name: 'Divide & Conquer' },
      { pattern: 'Personal', name: 'Sorting & selection' },
    ],
  }))
  const pills = [...root.querySelectorAll('.cp-subpattern-pill')]
  expect(pills.map(el => el.getAttribute('title'))).toEqual(pills.map(el => el.textContent))
  expect(pills.map(el => el.textContent))
    .toEqual(['Linked-list merge & updates', 'DFS', 'DSU', 'Divide & Conquer', 'Sorting & selection'])
})

it('shows the empty placeholder without a pill', () => {
  expect(renderToStaticMarkup(createElement(SubpatternPills, { goals: [] }))).toBe('—')
})
