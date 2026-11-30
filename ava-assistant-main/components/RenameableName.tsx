"use client";

import { useRef, useState } from "react";

const MAX_BASENAME = 150;

function splitExt(name: string) {
  const m = name.match(/\.[A-Za-z0-9]{1,5}$/);
  return m ? { base: name.slice(0, -m[0].length), ext: m[0] } : { base: name, ext: "" };
}

function IconPencil(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
      <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3z" />
      <path d="M14.5 7.5l3 3" />
    </svg>
  );
}
function IconOk(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}
function IconX(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" {...p}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export const RENAME_STYLES = `
  .rn-view { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .rn-view > p { min-width: 0; flex: 0 1 auto; }
  .rn-btn {
    flex-shrink: 0; width: 28px; height: 28px; border-radius: 8px; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
    border: 1px solid transparent; background: transparent;
    color: var(--p-text2, var(--text2, #666));
    transition: background .15s, color .15s, border-color .15s;
  }
  .rn-btn svg { width: 15px; height: 15px; }
  .rn-btn:hover { color: var(--accent, #6C1D20); border-color: var(--p-border2, var(--border2, #ccc)); background: var(--p-surface2, var(--surface2, #f0f0f0)); }
  .rn-btn.ok { color: #fff; background: var(--accent, #6C1D20); }
  .rn-btn.ok:hover { color: #fff; background: var(--accent2, #8B2426); border-color: transparent; }
  .rn-btn:disabled { opacity: .5; cursor: default; }
  .rn-edit { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .rn-input {
    flex: 1 1 auto; min-width: 0; width: 100%; font: inherit; font-size: 14px; padding: 5px 9px; border-radius: 8px;
    border: 1px solid var(--accent, #6C1D20);
    background: var(--p-surface, var(--surface, #fff)); color: var(--p-text, var(--text, #111));
  }
  .rn-ext { flex-shrink: 0; font-size: 13px; color: var(--p-text2, var(--text2, #666)); }
  .rn-error { margin: 4px 0 0; font-size: 12.5px; color: #c1443a; }
`;

type Props = {
  documentId: string;
  fileName: string;
  onRenamed: (newName: string) => void;
  nameClassName?: string;
};

export default function RenameableName({ documentId, fileName, onRenamed, nameClassName }: Props) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { base, ext } = splitExt(fileName);

  function startEdit() {
    setValue(base);
    setError("");
    setEditing(true);
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
  }

  function cancel() {
    setEditing(false);
    setError("");
  }

  async function save() {
    if (saving) return;
    if (value.trim() === base) return cancel();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/documents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId, fileName: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Não foi possível renomear. Tente de novo.");
      } else {
        onRenamed(data.fileName || value);
        setEditing(false);
      }
    } catch {
      setError("Não foi possível renomear. Verifique a conexão e tente de novo.");
    }
    setSaving(false);
  }

  if (!editing) {
    return (
      <span className="rn-view">
        <p className={nameClassName}>{fileName}</p>
        <button type="button" className="rn-btn" onClick={startEdit} aria-label={`Renomear ${fileName}`} title="Renomear">
          <IconPencil />
        </button>
      </span>
    );
  }

  return (
    <div>
      <div className="rn-edit">
        <input
          ref={inputRef}
          className="rn-input"
          value={value}
          maxLength={MAX_BASENAME}
          disabled={saving}
          aria-label="Novo nome do material"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); save(); }
            if (e.key === "Escape") { e.preventDefault(); cancel(); }
          }}
        />
        {ext && <span className="rn-ext">{ext}</span>}
        <button type="button" className="rn-btn ok" onClick={save} disabled={saving} aria-label="Salvar novo nome" title="Salvar">
          <IconOk />
        </button>
        <button type="button" className="rn-btn" onClick={cancel} disabled={saving} aria-label="Cancelar" title="Cancelar">
          <IconX />
        </button>
      </div>
      {error && <p className="rn-error" role="alert">{error}</p>}
    </div>
  );
}
