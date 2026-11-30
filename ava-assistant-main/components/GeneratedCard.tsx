"use client";

import { useEffect, useRef, useState } from "react";

export type Artifact = { id: string; kind: string; title: string };

type Item = {
  status: "QUEUED" | "RUNNING" | "DONE" | "FAILED";
  progress: number;
  stage: string | null;
  error: string | null;
  position: number | null;
  expiresAt: string;
  result?: ResumoResult | MapaResult | null;
};
type ResumoMaterial = { id: string; fileName: string; resumo: string; pontos: string[]; termos: string[]; truncated?: boolean };
type ResumoResult = {
  kind?: "RESUMO";
  overview: { texto: string; conexoes: string[] } | null;
  materials: ResumoMaterial[];
};
type TreeNode = { t: string; c?: TreeNode[] };
type MapaResult = { kind: "MAPA"; tree: TreeNode; materials: { id: string; fileName: string }[] };

const POLL_MS = 3000;

function Outline({ node, level = 0 }: { node: TreeNode; level?: number }) {
  return (
    <li>
      {level === 0 ? <strong>{node.t}</strong> : node.t}
      {node.c && node.c.length > 0 && (
        <ul>
          {node.c.map((n, i) => (
            <Outline key={i} node={n} level={level + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function GeneratedCard({ artifact }: { artifact: Artifact }) {
  const [item, setItem] = useState<Item | null>(null);
  const [gone, setGone] = useState(false);
  const [open, setOpen] = useState(false);
  const liveRef = useRef<HTMLSpanElement>(null);
  const lastStatus = useRef<string>("");
  const label = artifact.kind === "MAPA" ? "mapa mental" : "resumo";

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    async function poll() {
      try {
        const res = await fetch(`/api/generate/${artifact.id}`, { cache: "no-store" });
        if (cancelled) return;
        if (res.status === 404) {
          setGone(true);
          return;
        }
        const data = await res.json();
        if (cancelled || !data.item) return;
        setItem(data.item);
        if (data.item.status === "QUEUED" || data.item.status === "RUNNING") timer = setTimeout(poll, POLL_MS);
      } catch {
        if (!cancelled) timer = setTimeout(poll, POLL_MS * 2);
      }
    }
    poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [artifact.id]);

  useEffect(() => {
    if (!item || !liveRef.current) return;
    if (lastStatus.current && lastStatus.current !== item.status) {
      if (item.status === "DONE") liveRef.current.textContent = `O ${label} está pronto.`;
      if (item.status === "FAILED") liveRef.current.textContent = `Não foi possível criar o ${label}.`;
    }
    lastStatus.current = item.status;
  }, [item, label]);

  if (gone) {
    return (
      <div className="gen-card" role="group" aria-label={artifact.title}>
        <p className="gen-title">{artifact.title}</p>
        <p className="gen-sub">Este material não está mais disponível (ele é apagado depois de algum tempo). Peça de novo no chat.</p>
      </div>
    );
  }

  const result = item?.status === "DONE" ? item.result : null;

  return (
    <div className="gen-card" role="group" aria-label={artifact.title}>
      <span ref={liveRef} aria-live="polite" className="gen-sr" />
      <p className="gen-title">{artifact.title}</p>

      {!item && <p className="gen-sub">Verificando…</p>}
      {item?.status === "QUEUED" && (
        <p className="gen-sub"><strong>Na fila</strong>{item.position ? ` (posição ${item.position})` : ""} — a LIA começa em breve.</p>
      )}
      {item?.status === "RUNNING" && (
        <>
          <p className="gen-sub"><strong>Criando…</strong> {item.stage || ""}</p>
          <div className="gen-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.progress} aria-label={`Andamento do ${label}`}>
            <span style={{ width: `${Math.max(4, item.progress)}%` }} />
          </div>
        </>
      )}
      {item?.status === "FAILED" && <p className="gen-sub gen-fail"><strong>Não deu certo.</strong> {item.error} Peça de novo no chat.</p>}

      {item?.status === "DONE" && (
        <>
          <p className="gen-sub">Pronto · fica salvo até {new Date(item.expiresAt).toLocaleDateString("pt-BR")}</p>
          <div className="gen-actions">
            <button type="button" className="gen-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
              {open ? "Fechar" : artifact.kind === "MAPA" ? "Ver o mapa" : "Ler o resumo"}
            </button>
            <a className="gen-btn" href={`/api/generate/${artifact.id}/pdf`} download>Baixar PDF</a>
          </div>
        </>
      )}

      {open && result && "tree" in result && (
        <div className="gen-view">
          <div className="gen-map-scroll">
            <img src={`/api/generate/${artifact.id}/svg`} alt={`Mapa mental: ${artifact.title}. A mesma informação está na lista em tópicos logo abaixo.`} />
          </div>
          <details>
            <summary>Ver em tópicos</summary>
            <ul className="gen-outline"><Outline node={result.tree} /></ul>
          </details>
        </div>
      )}
      {open && result && "materials" in result && !("tree" in result) && (
        <div className="gen-view">
          {result.overview?.texto && (
            <section>
              <h4>Visão geral</h4>
              <p>{result.overview.texto}</p>
              {result.overview.conexoes?.length > 0 && (
                <ul>{result.overview.conexoes.map((c, i) => <li key={i}>{c}</li>)}</ul>
              )}
            </section>
          )}
          {result.materials.map((m) => (
            <section key={m.id}>
              <h4>{m.fileName}</h4>
              {m.resumo && <p>{m.resumo}</p>}
              {m.pontos?.length > 0 && <ul>{m.pontos.map((p, i) => <li key={i}>{p}</li>)}</ul>}
              {m.termos?.length > 0 && <p className="gen-terms"><strong>Termos-chave:</strong> {m.termos.join("; ")}</p>}
              {m.truncated && <p className="gen-terms">Material muito longo: o resumo cobre só a parte inicial.</p>}
            </section>
          ))}
        </div>
      )}
      {open && (
        <p className="gen-terms">Criado por inteligência artificial: pode conter erros. Confira no material original.</p>
      )}
    </div>
  );
}

export const GENERATED_CARD_STYLES = `
  .gen-card {
    margin-top: 10px; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--border2);
    background: var(--surface2, rgba(127,127,127,.08)); max-width: 100%;
  }
  .gen-title { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
  .gen-sub { font-size: 13px; color: var(--text2); margin-top: 3px; }
  .gen-fail { color: #b3261e; }
  .gen-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); }
  .gen-bar { height: 6px; border-radius: 999px; background: var(--border2); overflow: hidden; margin-top: 8px; max-width: 360px; }
  .gen-bar span { display: block; height: 100%; background: var(--accent); transition: width .4s; }
  .gen-actions { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
  .gen-btn {
    font-size: 13px; font-weight: 600; padding: 6px 14px; border-radius: 999px; border: 1px solid var(--accent);
    color: var(--accent); background: transparent; text-decoration: none; cursor: pointer; white-space: nowrap;
  }
  .gen-btn:hover { background: var(--accent); color: #fff; }
  .gen-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .gen-view { margin-top: 12px; display: grid; gap: 12px; }
  .gen-view h4 { font-size: 13px; font-weight: 600; margin-bottom: 4px; overflow-wrap: anywhere; }
  .gen-view p, .gen-view li { font-size: 13px; line-height: 1.6; color: var(--text2); }
  .gen-view ul { padding-left: 18px; display: grid; gap: 2px; }
  .gen-map-scroll { overflow: auto; max-width: 100%; max-height: 70vh; border-radius: 10px; border: 1px solid var(--border2); background: #fff; }
  .gen-map-scroll img { display: block; max-width: none; height: auto; }
  .gen-view summary { cursor: pointer; font-size: 13px; color: var(--accent); }
  .gen-outline { margin-top: 8px; }
  .gen-terms { font-size: 12px !important; margin-top: 6px; }
`;
