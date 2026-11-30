import { domMin, LazyMotion } from 'motion/react'
import { Table } from './ui/Table.tsx'

export function App() {
  return (
    // The pieces only need motion values drawn to the DOM, so load motion's smallest feature set.
    <LazyMotion features={domMin} strict>
      <main className="h-full">
        <h1 className="sr-only">水果拼图</h1>
        <Table />
      </main>
    </LazyMotion>
  )
}
