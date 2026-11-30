"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import ChatPanel from "../../components/ChatPanel";
import RenameableName, { RENAME_STYLES } from "../../components/RenameableName";
import { THEME_KEY, readStoredTheme } from "../../lib/theme";

type Document = {
  id: string;
  fileName: string;
  fileType: "pdf" | "docx" | "pptx" | "jpg" | "jpeg" | "png";
  uploadedAt: string;
  chunkCount: number;
  studentCanDownload?: boolean;
  hasFile?: boolean;
  status?: "PROCESSING" | "READY" | "FAILED";
};

type UploadResult = {
  fileName: string;
  ok: boolean;
  error?: string;
  chunkCount?: number;
};

type Tab = "conteudos" | "uso" | "chat";

type UsageStat = {
  userSub: string;
  userName: string;
  role: "INSTRUCTOR" | "STUDENT";
  promptCount: number;
  accessCount: number;
  lastActiveAt: string;
};

type IconProps = React.SVGProps<SVGSVGElement>;

function IconSun(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2.3M12 19.2v2.3M4.4 4.4l1.6 1.6M18 18l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.4 19.6l1.6-1.6M18 6l1.6-1.6" />
    </svg>
  );
}
function IconMoon(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z" />
    </svg>
  );
}

function IconBookOpen(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M2 5.5c2.5-1.3 5.5-1.3 8 0v13c-2.5-1.3-5.5-1.3-8 0z" />
      <path d="M22 5.5c-2.5-1.3-5.5-1.3-8 0v13c2.5-1.3 5.5-1.3 8 0z" />
    </svg>
  );
}

function IconFolder(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  );
}
function IconBarChart(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M4 20V10M12 20V4M20 20v-7" />
    </svg>
  );
}
function IconChatBubble(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}
function IconUpload(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M12 16V4M7 9l5-5 5 5" />
      <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}
function IconCheck(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}
function IconAlertCircle(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="8" x2="12" y2="13" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}
function IconDownload(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M12 4v11" />
      <path d="M7.5 11L12 15.5 16.5 11" />
      <path d="M5 19.5h14" />
    </svg>
  );
}
function IconTrash(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M4 7h16" />
      <path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7" />
      <path d="M6 7l1 13a1.5 1.5 0 0 0 1.5 1.4h7a1.5 1.5 0 0 0 1.5-1.4L18 7" />
    </svg>
  );
}
function IconFile(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <path d="M14 3v5h5" />
    </svg>
  );
}
function IconImageFile(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M21 16l-5.5-5.5a1 1 0 0 0-1.4 0L6 19" />
    </svg>
  );
}
function IconUsers(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <path d="M16.5 4.3a3.2 3.2 0 0 1 0 6.2" />
      <path d="M21.5 20c0-3-1.9-5.2-4.7-5.8" />
    </svg>
  );
}

const FILE_TYPE: Record<string, { Icon: (p: IconProps) => React.JSX.Element; color: string }> = {
  pdf: { Icon: IconFile, color: "#C1443A" },
  docx: { Icon: IconFile, color: "#2B5FA6" },
  pptx: { Icon: IconFile, color: "#D9772E" },
  jpg: { Icon: IconImageFile, color: "#3C8C5C" },
  jpeg: { Icon: IconImageFile, color: "#3C8C5C" },
  png: { Icon: IconImageFile, color: "#3C8C5C" },
};

const SHELL_STYLES = `
  ${RENAME_STYLES}
  .prof-app { display: flex; flex-direction: column; min-height: 100vh; background: var(--p-bg); color: var(--p-text); transition: background 0.3s, color 0.3s; max-width: 100vw; overflow-x: clip; }

  /* Paleta local do painel: mesmos nomes/valores do tema do chat, só que
     restritos a esta tela (prefixo "p-") pra não colidir com as variáveis
     globais em :root, que continuam sempre claras para o resto do app. */
  .prof-app.theme-light {
    --p-bg: #f4f4f4;
    --p-surface: #ffffff;
    --p-surface2: #f0f0f0;
    --p-border: #e0e0e0;
    --p-border2: #d0d0d0;
    --p-text: #111111;
    --p-text2: #555555;
    --p-text3: #aaaaaa;
    --p-nav-bg: rgba(255,255,255,0.92);
    --p-chip-bg: rgba(108,29,32,0.06);
    --p-chip-border: rgba(108,29,32,0.18);
  }
  .prof-app.theme-dark {
    --p-bg: #0d0d0d;
    --p-surface: #161616;
    --p-surface2: #1c1c1c;
    --p-border: #252525;
    --p-border2: #2e2e2e;
    --p-text: #e8e8e8;
    --p-text2: #888;
    --p-text3: #444;
    --p-nav-bg: rgba(13,13,13,0.9);
    --p-chip-bg: rgba(196,149,58,0.1);
    --p-chip-border: rgba(196,149,58,0.3);
  }

  /* ===== TOPBAR — dentro da coluna de conteúdo, no lugar do antigo
     cabeçalho de largura total: disciplina no centro, tema à direita ===== */
  .prof-topbar {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 12px;
    padding: 14px 20px 0;
    flex-shrink: 0;
  }
  /* Coluna do meio fixada: a marca (coluna 1) some no desktop e sairia do
     grid, deslocando o chip pra esquerda. */
  .prof-topbar-center { grid-column: 2; display: flex; justify-content: center; min-width: 0; }
  .prof-topbar-right {
    grid-column: 3;
    display: flex; align-items: center; justify-content: flex-end; gap: 8px;
  }

  /* Marca reduzida — só no celular, onde a sidebar (e a logo dela) some. */
  .prof-topbar-brand {
    display: none;
    align-items: center;
    background: none; border: none; padding: 0;
    min-width: 0;
  }
  .prof-topbar-brand img { height: 22px; width: auto; object-fit: contain; }

  .prof-course-chip {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 6px 13px;
    border-radius: 999px;
    background: var(--p-chip-bg);
    border: 1px solid var(--p-chip-border);
    flex-shrink: 1;
    min-width: 0;
  }
  .prof-course-chip svg { width: 13px; height: 13px; flex-shrink: 0; color: var(--gold); }
  .prof-course-chip span {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--p-text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .prof-icon-btn {
    background: var(--p-surface2);
    border: 1px solid var(--p-border);
    color: var(--p-text2);
    width: 34px;
    height: 34px;
    border-radius: 8px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: all 0.2s;
  }
  .prof-icon-btn svg { width: 16px; height: 16px; }
  .prof-icon-btn:hover { color: var(--p-text); border-color: var(--accent); }

  .prof-user-badge {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 4px 12px 4px 4px;
    border-radius: 999px;
    background: var(--p-surface2);
    min-width: 0;
  }
  .prof-user-avatar-img, .prof-user-avatar-fallback {
    width: 26px; height: 26px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .prof-user-avatar-img { object-fit: cover; }
  .prof-user-avatar-fallback {
    display: flex; align-items: center; justify-content: center;
    background: var(--accent);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
  }
  .prof-user-badge-name {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--p-text);
    max-width: 130px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Usuário no rodapé da sidebar — era o canto direito do cabeçalho. */
  .prof-sidebar-user {
    flex-shrink: 0;
    margin-top: auto;
    padding-top: 12px;
    border-top: 1px solid var(--p-border);
  }
  .prof-sidebar-user .prof-user-badge { width: 100%; padding: 5px 12px 5px 5px; }
  .prof-sidebar-user .prof-user-badge-name { max-width: none; flex: 1; }

  /* Avatar na topbar — só no celular, sem a sidebar. */
  .prof-topbar-user { display: none; }

  .prof-shell { display: flex; flex: 1; min-height: 0; }

  .prof-sidebar {
    width: 216px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    background: var(--p-surface);
    border-right: 1px solid var(--p-border);
    padding: 8px 10px 12px;
    min-height: 0;
  }
  .prof-sidebar-brand {
    display: flex;
    align-items: center;
    padding: 0 10px;
    margin-bottom: 6px;
    flex-shrink: 0;
  }
  .prof-sidebar-brand img { 
  width: 158px; 
  height: auto; 
  object-fit: contain; 
  }

  .prof-sidebar-brand img { 
  width: 158px;
  height: auto;
  object-fit: contain;
  }

  .prof-sidebar-title {
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--p-text);
    opacity: 0.45;
    padding: 0 12px;
    margin-bottom: 12px;
  }
  .prof-nav { display: flex; flex-direction: column; gap: 2px; }

  .prof-item {
    display: flex;
    align-items: center;
    gap: 11px;
    padding: 10px 12px;
    border-radius: 10px;
    border: none;
    background: none;
    color: var(--p-text2);
    font-size: 14.5px;
    font-weight: 500;
    font-family: 'DM Sans', sans-serif;
    cursor: pointer;
    width: 100%;
    text-align: left;
    transition: background 0.15s, color 0.15s;
  }
  .prof-item svg { width: 18px; height: 18px; flex-shrink: 0; }
  .prof-item:hover { background: var(--p-surface2); color: var(--p-text); }
  .prof-item.active {
    background: var(--accent);
    color: #fff;
    font-weight: 600;
    box-shadow: 0 4px 14px rgba(108,29,32,0.28);
  }

  .prof-mobile-tabbar {
    display: none;
    position: fixed;
    left: 0; right: 0; bottom: 0;
    background: var(--p-nav-bg);
    backdrop-filter: blur(12px);
    border-top: 1px solid var(--p-border);
    padding: 4px;
    z-index: 30;
    gap: 2px;
  }
  .prof-item-mobile { flex: 1; flex-direction: column; gap: 3px; padding: 7px 2px; }
  .prof-item-mobile svg { width: 19px; height: 19px; }
  .prof-item-mobile span { font-size: 9.5px; }

  @media (max-width: 820px) {
    .prof-sidebar { display: none; }
    .prof-mobile-tabbar { display: flex; }
    .prof-content { padding-bottom: 62px; }
    .prof-topbar { padding: 10px 14px 0; }
    .prof-topbar-brand { display: flex; }
    .prof-topbar-user { display: flex; }
    .prof-topbar-user .prof-user-badge-name { display: none; }
    .prof-topbar-user .prof-user-badge { padding: 4px; }
  }

  .prof-content { flex: 1; min-width: 0; display: flex; flex-direction: column; }

  .prof-page { width: 100%; max-width: 920px; margin: 0 auto; padding: 32px 24px 80px; }
  .prof-page-header { margin-bottom: 28px; }
  .prof-page-header h1 {
    font-family: 'Bebas Neue', sans-serif;
    font-size: 32px;
    font-weight: 400;
    letter-spacing: 0.06em;
    margin: 0;
    color: var(--p-text);
  }
  .prof-page-header p { color: var(--p-text2); margin-top: 6px; font-size: 15px; line-height: 1.6; font-family: 'DM Sans', sans-serif; }

  .prof-dropzone {
    border: 2px dashed var(--p-border2);
    border-radius: 14px;
    padding: 40px 20px;
    text-align: center;
    cursor: pointer;
    transition: border-color 0.15s ease, background 0.15s ease;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .prof-dropzone.active { border-color: var(--accent); background: rgba(108,29,32,0.06); }
  .prof-dropzone-icon {
    width: 46px; height: 46px;
    border-radius: 50%;
    background: rgba(196,149,58,0.12);
    border: 1px solid rgba(196,149,58,0.3);
    display: flex; align-items: center; justify-content: center;
    color: #B8863A;
    margin-bottom: 6px;
  }
  .prof-dropzone-icon svg { width: 22px; height: 22px; }
  .prof-dropzone p:first-of-type { margin: 0; font-weight: 600; color: var(--p-text); }
  .prof-dropzone p:last-of-type { margin: 4px 0 0; font-size: 14px; color: var(--p-text2); }

  .prof-result-list { list-style: none; padding: 0; margin-top: 16px; display: grid; gap: 6px; }
  .prof-result-item {
    display: flex; align-items: center; gap: 8px;
    font-size: 14px; padding: 9px 12px; border-radius: 8px;
  }
  .prof-result-item svg { width: 15px; height: 15px; flex-shrink: 0; }
  .prof-result-item.ok { background: rgba(60,140,92,0.12); color: #2f7a4f; }
  .prof-status {
    display: inline-flex; align-items: center; gap: 5px;
    margin-right: 8px; padding: 2px 9px;
    border-radius: 999px; font-size: 12px; font-weight: 600; vertical-align: middle;
  }
  .prof-status svg { width: 13px; height: 13px; }
  .prof-status.ready { background: rgba(60,140,92,0.14); color: #2f7a4f; }
  .prof-status.processing { background: rgba(196,149,58,0.18); color: #8a6414; }
  .prof-status.failed { background: rgba(193,68,58,0.14); color: #a3382f; }
  .theme-dark .prof-status.ready { color: #6fcf97; }
  .theme-dark .prof-status.processing { color: #e2b45a; }
  .theme-dark .prof-status.failed { color: #f08a80; }
  .prof-spinner {
    width: 11px; height: 11px; border-radius: 50%;
    border: 2px solid currentColor; border-right-color: transparent;
    animation: prof-spin 0.9s linear infinite;
  }
  @keyframes prof-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .prof-spinner { animation: none; } }
  .prof-result-item.err { background: rgba(193,68,58,0.12); color: #a3382f; }

  .prof-section-title { font-size: 15px; font-weight: 600; color: var(--p-text2); margin-bottom: 12px; }
  .prof-empty {
    padding: 24px 16px; border-radius: 12px;
    background: var(--p-surface2);
    font-size: 15px; color: var(--p-text2); line-height: 1.6;
    display: flex; gap: 12px; align-items: flex-start;
  }
  .prof-empty svg { width: 18px; height: 18px; flex-shrink: 0; margin-top: 1px; opacity: 0.6; }

  /* minmax(0,1fr): sem isso um nome de arquivo longo alarga a coluna do grid
     e a lista vaza pra fora da página (rolagem lateral no celular). */
  .prof-list { list-style: none; padding: 0; display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr); }
  .prof-list-item-main { flex: 1 1 0; min-width: 0; }
  .prof-list-item {
    display: flex; align-items: center; gap: 12px;
    padding: 12px 14px; border-radius: 12px;
    border: 1px solid var(--p-border);
    background: var(--p-surface);
  }
  .prof-file-icon {
    width: 36px; height: 36px; border-radius: 9px; flex-shrink: 0;
    display: flex; align-items: center; justify-content: center; color: #fff;
  }
  .prof-file-icon svg { width: 17px; height: 17px; }
  .prof-list-item-name { margin: 0; font-weight: 500; color: var(--p-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .prof-switch-label { display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--p-text2); cursor: pointer; flex-shrink: 0; }
  .prof-switch { width: 36px; height: 20px; border-radius: 999px; border: none; padding: 2px; background: #c9c9c9; cursor: pointer; flex-shrink: 0; transition: background .15s; }
  .prof-switch span { display: block; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .15s; }
  .prof-switch.on { background: var(--accent); }
  .prof-switch.on span { transform: translateX(16px); }
  .prof-list-item-meta { margin: 0; font-size: 13px; color: var(--p-text2); }
  .prof-remove-btn {
    border: none; background: transparent; color: #a3382f;
    cursor: pointer; font-size: 14px; padding: 6px 10px;
    border-radius: 8px; transition: background 0.15s; flex-shrink: 0;
    display: flex; align-items: center; gap: 5px;
  }
  .prof-remove-btn svg { width: 14px; height: 14px; }
  .prof-remove-btn:hover { background: rgba(193,68,58,0.1); }

  @media (max-width: 600px) {
    .prof-page { padding: 24px 14px 80px; }
    .prof-list-item { flex-wrap: wrap; row-gap: 8px; }
    .prof-list-item-main { flex-basis: calc(100% - 50px); }
    .prof-list-item-name { white-space: normal; overflow-wrap: anywhere; }
    .prof-list-item > .prof-switch-label,
    .prof-list-item > .prof-list-item-meta { margin-left: 48px; }
    .prof-list-item > .prof-remove-btn { margin-left: auto; }
  }

  .prof-usage-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
  .prof-export-btn {
    display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600;
    padding: 7px 14px; border-radius: 999px; border: 1px solid var(--accent); color: var(--accent);
    text-decoration: none; background: transparent; white-space: nowrap;
  }
  .prof-export-btn:hover { background: var(--accent); color: #fff; }
  .prof-export-btn svg { width: 15px; height: 15px; }
  .prof-usage-summary { font-size: 14px; color: var(--p-text2); margin-bottom: 12px; }
  .prof-usage-count { text-align: right; font-size: 14px; white-space: nowrap; flex-shrink: 0; }
  .prof-usage-count strong { color: var(--p-text); }
  .prof-usage-count .muted { color: var(--p-text2); }
`;

export default function ConteudosPage() {
  const [tab, setTab] = useState<Tab>("conteudos");
  const [userName, setUserName] = useState<string | null>(null);
  const [userPicture, setUserPicture] = useState<string | null>(null);
  const [courseName, setCourseName] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const saved = readStoredTheme();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setTheme(saved);
  }, [tab]);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem(THEME_KEY, next);
  }

  useEffect(() => {
    fetch("/api/session")
      .then((res) => res.json())
      .then((data) => {
        setUserName(data.name || null);
        setUserPicture(data.picture || null);
        setCourseName(data.courseName || null);
      })
      .catch(() => {});
  }, []);

  function initials(name: string | null) {
    if (!name) return "?";
    const parts = name.trim().split(/\s+/);
    return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase();
  }

  const navItems: { key: Tab; Icon: (p: IconProps) => React.JSX.Element; label: string }[] = [
    { key: "conteudos", Icon: IconFolder, label: "Conteúdos" },
    { key: "uso", Icon: IconBarChart, label: "Uso dos alunos" },
    { key: "chat", Icon: IconChatBubble, label: "Testar chat" },
  ];

  const showShellNav = tab !== "chat";

  const logoCompleta = theme === "dark" ? "/images/lia-completa-dark.png" : "/images/lia-completa-light.png";

  return (
    <div className={`prof-app ${theme === "dark" ? "theme-dark" : "theme-light"}`}>
      <style>{SHELL_STYLES}</style>

      <div className="prof-shell">
        {showShellNav && (
          <aside className="prof-sidebar" aria-label="Navegação do professor">
            <div className="prof-sidebar-brand">
              <Image src={logoCompleta} alt="LIA" width={216} height={88} priority />
            </div>

            <p className="prof-sidebar-title">Painel do professor</p>
            <nav className="prof-nav">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  className={`prof-item ${tab === item.key ? "active" : ""}`}
                  onClick={() => setTab(item.key)}
                  aria-current={tab === item.key ? "page" : undefined}
                >
                  <item.Icon />
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>

            {userName && (
              <div className="prof-sidebar-user">
                <div className="prof-user-badge" title={userName} aria-label={`Usuário: ${userName}`}>
                  {userPicture ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={userPicture} alt="" className="prof-user-avatar-img" aria-hidden="true" />
                  ) : (
                    <div className="prof-user-avatar-fallback" aria-hidden="true">{initials(userName)}</div>
                  )}
                  <span className="prof-user-badge-name">{userName}</span>
                </div>
              </div>
            )}
          </aside>
        )}

        <div className="prof-content">
          {showShellNav && (
            <div className="prof-topbar">
              <div className="prof-topbar-brand">
                <Image src={logoCompleta} alt="LIA" width={110} height={45} />
              </div>

              <div className="prof-topbar-center">
                {courseName && (
                  <div className="prof-course-chip" title={courseName}>
                    <IconBookOpen aria-hidden="true" />
                    <span>{courseName}</span>
                  </div>
                )}
              </div>

              <div className="prof-topbar-right">
                <button className="prof-icon-btn" onClick={toggleTheme}
                  title={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
                  aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}>
                  {theme === "dark" ? <IconSun /> : <IconMoon />}
                </button>
                {userName && (
                  <div className="prof-topbar-user">
                    <div className="prof-user-badge" title={userName} aria-label={`Usuário: ${userName}`}>
                      {userPicture ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={userPicture} alt="" className="prof-user-avatar-img" aria-hidden="true" />
                      ) : (
                        <div className="prof-user-avatar-fallback" aria-hidden="true">{initials(userName)}</div>
                      )}
                      <span className="prof-user-badge-name">{userName}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "conteudos" && <ConteudosTab />}
          {tab === "uso" && <UsoTab />}
          {tab === "chat" && <ChatPanel onExitTestMode={() => setTab("conteudos")} />}
        </div>

        {showShellNav && (
          <nav className="prof-mobile-tabbar" aria-label="Navegação do professor">
            {navItems.map((item) => (
              <button
                key={item.key}
                className={`prof-item prof-item-mobile ${tab === item.key ? "active" : ""}`}
                onClick={() => setTab(item.key)}
                aria-current={tab === item.key ? "page" : undefined}
                aria-label={item.label}
              >
                <item.Icon />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status?: Document["status"] }) {
  if (!status) return null;
  if (status === "PROCESSING") {
    return (
      <span className="prof-status processing" role="status">
        <span className="prof-spinner" aria-hidden="true" /> Processando…
      </span>
    );
  }
  if (status === "FAILED") {
    return (
      <span className="prof-status failed">
        <IconAlertCircle aria-hidden="true" /> Falhou
      </span>
    );
  }
  return (
    <span className="prof-status ready">
      <IconCheck aria-hidden="true" /> Pronto
    </span>
  );
}

function ConteudosTab() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [results, setResults] = useState<UploadResult[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadDocuments = useCallback(async (silent = false) => {
    if (!silent) setLoadingList(true);
    try {
      const res = await fetch("/api/documents");
      const data = await res.json();
      setDocuments(data.documents || []);
    } catch {
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, []);

  const hasProcessing = documents.some((d) => d.status === "PROCESSING");
  useEffect(() => {
    if (!uploading && !hasProcessing) return;
    const id = setInterval(() => loadDocuments(true), 3000);
    return () => clearInterval(id);
  }, [uploading, hasProcessing, loadDocuments]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadDocuments();
  }, [loadDocuments]);

  async function uploadFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploading(true);
    setResults([]);

    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));

    try {
      const res = await fetch("/api/documents", { method: "POST", body: formData });
      const data = await res.json();

      if (data.error) {
        setResults([{ fileName: "-", ok: false, error: data.error }]);
      } else {
        setResults(data.results || []);
      }
      await loadDocuments();
    } catch {
      setResults([{ fileName: "-", ok: false, error: "Falha de conexão ao enviar os arquivos." }]);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function toggleStudentAccess(id: string, allowed: boolean) {
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, studentCanDownload: allowed } : d)));
    try {
      const res = await fetch("/api/documents", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: id, studentCanDownload: allowed }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, studentCanDownload: !allowed } : d)));
    }
  }

  async function handleDelete(documentId: string, fileName: string) {
    if (!confirm(`Remover "${fileName}"? A IA vai deixar de usar esse material nas respostas.`)) return;
    await fetch(`/api/documents?documentId=${documentId}`, { method: "DELETE" });
    await loadDocuments();
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files) uploadFiles(e.dataTransfer.files);
  }

  return (
    <main className="prof-page">
      <header className="prof-page-header">
        <h1>Conteúdos da disciplina</h1>
        <p>
          Envie os materiais que a IA vai usar para responder às perguntas dos alunos. Aceita PDF, Word (.docx),
          PowerPoint (.pptx) e imagens (.jpg/.png — úteis pra fotos de quadro, slides fotografados ou páginas
          escaneadas).
        </p>
      </header>

      <div
        className={`prof-dropzone ${dragActive ? "active" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        aria-label="Enviar arquivos da disciplina"
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.pptx,.jpg,.jpeg,.png"
          hidden
          onChange={(e) => e.target.files && uploadFiles(e.target.files)}
        />
        <span className="prof-dropzone-icon" aria-hidden="true"><IconUpload /></span>
        <p>{uploading ? "Enviando e processando... acompanhe na lista abaixo" : "Arraste arquivos aqui ou clique para escolher"}</p>
        <p>PDF, .docx, .pptx ou imagem — até 25MB por arquivo</p>
      </div>

      {results.length > 0 && (
        <ul className="prof-result-list">
          {results.map((r, i) => (
            <li key={i} className={`prof-result-item ${r.ok ? "ok" : "err"}`}>
              {r.ok ? <IconCheck aria-hidden="true" /> : <IconAlertCircle aria-hidden="true" />}
              <span>
                {r.ok
                  ? `${r.fileName} — processado (${r.chunkCount} trechos indexados)`
                  : `${r.fileName}: ${r.error}`}
              </span>
            </li>
          ))}
        </ul>
      )}

      <section style={{ marginTop: 36 }}>
        <h2 className="prof-section-title">
          Materiais enviados {!loadingList && `(${documents.length})`}
        </h2>
        {documents.some((d) => d.hasFile && d.studentCanDownload) && (
          <p style={{ margin: "0 0 12px" }}>
            <a className="prof-export-btn" href="/api/documents/zip" download>
              <IconDownload aria-hidden="true" /> Baixar materiais liberados (.zip)
            </a>
          </p>
        )}

        {loadingList ? (
          <p style={{ opacity: 0.6, fontSize: 14 }}>Carregando...</p>
        ) : documents.length === 0 ? (
          <div className="prof-empty">
            <IconFolder aria-hidden="true" />
            <span>
              Nenhum material enviado ainda. Enquanto isso, os alunos vão ver o aviso de que o professor ainda não
              disponibilizou conteúdo.
            </span>
          </div>
        ) : (
          <ul className="prof-list">
            {documents.map((doc) => {
              const type = FILE_TYPE[doc.fileType];
              return (
                <li key={doc.id} className="prof-list-item">
                  <span className="prof-file-icon" style={{ background: type?.color || "#888" }} aria-hidden="true">
                    {type ? <type.Icon /> : <IconFile />}
                  </span>
                  <div className="prof-list-item-main">
                    <RenameableName
                      documentId={doc.id}
                      fileName={doc.fileName}
                      nameClassName="prof-list-item-name"
                      onRenamed={(newName) =>
                        setDocuments((prev) => prev.map((d) => (d.id === doc.id ? { ...d, fileName: newName } : d)))
                      }
                    />
                    <p className="prof-list-item-meta">
                      <StatusBadge status={doc.status} />
                      {doc.status === "PROCESSING"
                        ? "Lendo e indexando o arquivo, pode levar alguns minutos"
                        : doc.status === "FAILED"
                        ? "Não foi possível usar este arquivo. Remova e envie de novo"
                        : `${doc.chunkCount} trechos · enviado em ${new Date(doc.uploadedAt).toLocaleDateString("pt-BR")}`}
                    </p>
                  </div>
                  {doc.status && doc.status !== "READY" ? null : doc.hasFile ? (
                    <label className="prof-switch-label">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(doc.studentCanDownload)}
                        className={`prof-switch ${doc.studentCanDownload ? "on" : ""}`}
                        onClick={() => toggleStudentAccess(doc.id, !doc.studentCanDownload)}
                      ><span /></button>
                      Aluno pode abrir e baixar o material
                    </label>
                  ) : (
                    <span className="prof-list-item-meta" title="Reenvie o arquivo para poder liberá-lo ao aluno">Sem arquivo original</span>
                  )}
                  <button
                    className="prof-remove-btn"
                    onClick={() => handleDelete(doc.id, doc.fileName)}
                    aria-label={`Remover ${doc.fileName}`}
                  >
                    <IconTrash aria-hidden="true" /> Remover
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

function UsoTab() {
  const [stats, setStats] = useState<UsageStat[]>([]);
  const [feedback, setFeedback] = useState<{ up: number; down: number }>({ up: 0, down: 0 });
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/usage");
      const data = await res.json();
      setStats(data.stats || []);
      setFeedback({ up: Number(data.feedback?.up) || 0, down: Number(data.feedback?.down) || 0 });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadStats();
  }, [loadStats]);

  const students = stats.filter((s) => s.role === "STUDENT");
  const totalPrompts = students.reduce((sum, s) => sum + s.promptCount, 0);

  return (
    <main className="prof-page">
      <header className="prof-page-header">
        <h1>Uso dos alunos</h1>
        <p>Quantas perguntas cada aluno já fez e quantas vezes abriu o chat desta disciplina.</p>
      </header>

      {loading ? (
        <p style={{ opacity: 0.6, fontSize: 14 }}>Carregando...</p>
      ) : students.length === 0 ? (
        <div className="prof-empty">
          <IconUsers aria-hidden="true" />
          <span>Nenhum aluno acessou o chat desta disciplina ainda.</span>
        </div>
      ) : (
        <>
          <div className="prof-usage-bar">
            <p className="prof-usage-summary" style={{ margin: 0 }}>
              {students.length} aluno{students.length !== 1 ? "s" : ""} · {totalPrompts} pergunta
              {totalPrompts !== 1 ? "s" : ""} no total
              {feedback.up + feedback.down > 0 && (
                <> · avaliações das respostas: 👍 {feedback.up} · 👎 {feedback.down}</>
              )}
            </p>
            <a className="prof-export-btn" href="/api/usage/export" download>
              <IconDownload aria-hidden="true" /> Exportar relatório (PDF)
            </a>
          </div>
          <ul className="prof-list">
            {students.map((s) => (
              <li key={s.userSub} className="prof-list-item">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="prof-list-item-name">{s.userName}</p>
                  <p className="prof-list-item-meta">
                    última atividade em {new Date(s.lastActiveAt).toLocaleDateString("pt-BR")}
                  </p>
                </div>
                <div className="prof-usage-count">
                  <div><strong>{s.promptCount}</strong> pergunta{s.promptCount !== 1 ? "s" : ""}</div>
                  <div className="muted">{s.accessCount} acesso{s.accessCount !== 1 ? "s" : ""}</div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}