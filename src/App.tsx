const defaultBacklog: string[] = ['Change color to hot pink']

export default function App({ backlog = defaultBacklog }: { backlog?: string[] }) {
  return (
    <main>
      <div>
        <h1>TETRIS</h1>
        <section className="backlog">
          <h2>Backlog</h2>
          <ul>
            {backlog.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}
