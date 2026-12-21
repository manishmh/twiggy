export default function Home() {
  return (
    <main style={{ maxWidth: 720, margin: "4rem auto", padding: "0 1rem" }}>
      <h1>Twiggy Genie</h1>
      <p>Commerce API + remote MCP server + Genie chat agent. Genie UI lands in Phase 3.</p>
      <ul>
        <li>
          Health: <code>/api/health</code>
        </li>
        <li>
          Eval token: <code>POST /api/eval/token</code>
        </li>
        <li>
          MCP endpoint: <code>/mcp</code> (Streamable HTTP, bearer auth)
        </li>
      </ul>
    </main>
  );
}
