"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import Image from "next/image";
import { THEME_KEY, readStoredTheme, type Theme } from "../lib/theme";
import { SOBRE_CARDS_TEXT, INTRO_DESC, SOBRE_DESC, CONTACT } from "../lib/liaInfo";
import RenameableName, { RENAME_STYLES } from "./RenameableName";
import GeneratedCard, { GENERATED_CARD_STYLES, type Artifact } from "./GeneratedCard";

type Message = { role: string; content: string; ts?: string; sources?: string[]; feedback?: "up" | "down"; local?: boolean; artifact?: Artifact };
const ACCESS_KEY = "lia-access";

type ChatResult = { reply: string; expiresAt?: string; replyTs?: string; sources?: string[]; userTs?: string; artifact?: Artifact };
type StreamEvent = { type: string; phase?: string; text?: string };
type WaitPhase = "waiting" | "reading" | "thinking";

async function readChatStream(
  response: Response,
  onEvent: (evt: StreamEvent) => void,
  shouldStop: () => boolean
): Promise<ChatResult> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  let result: ChatResult | null = null;

  const handleLine = (line: string) => {
    if (!line.trim()) return;
    let evt: StreamEvent & Partial<ChatResult>;
    try {
      evt = JSON.parse(line);
    } catch {
      return;
    }
    if (evt.type === "done") result = evt as ChatResult;
    else onEvent(evt);
  };

  for (;;) {
    if (shouldStop()) {
      reader.cancel().catch(() => {});
      return { reply: "" };
    }
    const { done, value } = await reader.read();
    if (done) break;
    pending += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = pending.indexOf("\n")) >= 0) {
      handleLine(pending.slice(0, nl));
      pending = pending.slice(nl + 1);
    }
  }
  handleLine(pending + decoder.decode());
  if (!result) {
    const err = new Error("stream interrupted");
    err.name = "StreamInterrupted";
    throw err;
  }
  return result;
}
type Screen = "intro" | "chat" | "sobre" | "materiais" | "conversas";
type ConversationSummary = {
  courseId: string;
  courseName: string;
  expiresAt: string;
  messageCount: number;
  lastMessagePreview: string | null;
};
type MaterialSummary = {
  id: string;
  fileName: string;
  fileType: string;
  uploadedAt: string;
  studentCanDownload?: boolean;
  hasFile?: boolean;
  status?: string;
};

type IconProps = React.SVGProps<SVGSVGElement>;

function IconChat(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}
function IconInfo(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="11" x2="12" y2="16.5" />
      <line x1="12" y1="7.5" x2="12.01" y2="7.5" />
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
function IconHistory(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
      <path d="M12 8v4l3 2" />
    </svg>
  );
}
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
function IconGraduation(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M2 9l10-5 10 5-10 5z" />
      <path d="M6 11.5V17c0 1.3 2.7 3 6 3s6-1.7 6-3v-5.5" />
      <path d="M22 9v6" />
    </svg>
  );
}
function IconArrowLeft(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </svg>
  );
}
function IconSend(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...p}>
      <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
    </svg>
  );
}
function IconEye(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M1 12s4-7.5 11-7.5S23 12 23 12s-4 7.5-11 7.5S1 12 1 12z" />
      <circle cx="12" cy="12" r="3" />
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
function IconAlert(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M10.6 3.8a1.6 1.6 0 0 1 2.8 0l8.6 15A1.6 1.6 0 0 1 20.6 21H3.4a1.6 1.6 0 0 1-1.4-2.2z" />
      <line x1="12" y1="9.5" x2="12" y2="13.5" />
      <line x1="12" y1="16.3" x2="12.01" y2="16.3" />
    </svg>
  );
}
function IconInboxEmpty(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M3 12h4l2 3h6l2-3h4" />
      <path d="M5.5 5h13l2.5 7v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6z" />
    </svg>
  );
}
function IconTarget(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </svg>
  );
}
function IconBrain(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M9 4.5a2.5 2.5 0 0 0-2.5 2.5 2.5 2.5 0 0 0-1.5 4.5 2.7 2.7 0 0 0 1.2 4.9A2.5 2.5 0 0 0 9 19.5V4.5z" />
      <path d="M15 4.5a2.5 2.5 0 0 1 2.5 2.5 2.5 2.5 0 0 1 1.5 4.5 2.7 2.7 0 0 1-1.2 4.9 2.5 2.5 0 0 1-2.8 3.1V4.5z" />
    </svg>
  );
}
function IconBookOpen(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M2 5.5C4 4.2 7 3.5 12 5.5c5-2 8-1.3 10 0v14c-2-1.3-5-2-10 0-5-2-8-1.3-10 0z" />
      <path d="M12 5.5v14" />
    </svg>
  );
}
function IconBuilding(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <rect x="4" y="3" width="16" height="18" rx="1" />
      <path d="M9 8h.01M9 12h.01M9 16h.01M15 8h.01M15 12h.01M15 16h.01" />
    </svg>
  );
}
function IconClipboard(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <rect x="6" y="4" width="12" height="17" rx="1.5" />
      <rect x="9" y="2.3" width="6" height="3.2" rx="1" />
      <path d="M9 11h6M9 15h6" />
    </svg>
  );
}
function IconWallet(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v3" />
      <path d="M3 7v10a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z" />
      <circle cx="17" cy="13.5" r="1.3" />
    </svg>
  );
}
function IconMail(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3.5 6.5l8.5 6 8.5-6" />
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

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  return text
    .split(/(\*\*[^*\n]+\*\*|\*[^*\s][^*\n]*?\*|`[^`\n]+`)/g)
    .filter((part) => part !== "")
    .map((part, i) => {
      const key = `${keyPrefix}-${i}`;
      if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) {
        return <strong key={key}>{part.slice(2, -2)}</strong>;
      }
      if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
        return <code key={key} className="inline-code">{part.slice(1, -1)}</code>;
      }
      if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) {
        return <em key={key}>{part.slice(1, -1)}</em>;
      }
      return part;
    });
}

function renderMessageContent(text: string, markdown = true): React.ReactNode[] {
  return text.split("\n").map((rawLine, lineIndex, allLines) => {
    if (!markdown) {
      return (
        <span key={lineIndex}>
          {rawLine}
          {lineIndex < allLines.length - 1 && <br />}
        </span>
      );
    }
    let line = rawLine;
    let heading = false;

    const headingMatch = line.match(/^\s{0,3}#{1,6}\s+(.*)$/);
    if (headingMatch) {
      line = headingMatch[1].replace(/\*\*/g, "");
      heading = true;
    } else {
      line = line.replace(/^(\s*)[*\-•]\s+/, (_m, indent: string) => `${indent}• `);
    }

    const content = renderInline(line, `l${lineIndex}`);
    return (
      <span key={lineIndex}>
        {heading ? <strong>{content}</strong> : content}
        {lineIndex < allLines.length - 1 && <br />}
      </span>
    );
  });
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*([^*\s][^*\n]*?)\*/g, "$1")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/^\s*[-•*]\s+/gm, "");
}
function IconAccessibility(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <circle cx="12" cy="5" r="2" />
      <path d="M5 9c3.5-1.3 10.5-1.3 14 0" />
      <path d="M12 9v6" />
      <path d="M8 21l2-6" />
      <path d="M16 21l-2-6" />
      <path d="M8.5 13.5h7" />
    </svg>
  );
}
function IconVolume(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M4 9v6h4l5 4V5L8 9z" />
      <path d="M17 8.5a5 5 0 0 1 0 7" />
      <path d="M19.5 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  );
}
function IconVolumeOff(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M4 9v6h4l5 4V5L8 9z" />
      <path d="M16 9l5 6M21 9l-5 6" />
    </svg>
  );
}
function IconCopy(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </svg>
  );
}
function IconCheck(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
function IconThumbUp(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M7 11v9H4v-9z" />
      <path d="M7 11l4-7c1.7 0 2.5 1.2 2.2 2.8L12.7 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7" />
    </svg>
  );
}
function IconThumbDown(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M7 13V4H4v9z" />
      <path d="M7 13l4 7c1.7 0 2.5-1.2 2.2-2.8L12.7 15H19a2 2 0 0 0 2-2.3l-1.2-7A2 2 0 0 0 17.8 4H7" />
    </svg>
  );
}
function IconHand(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <path d="M8 12.5V5.5a1.5 1.5 0 0 1 3 0v5" />
      <path d="M11 10.5v-2a1.5 1.5 0 0 1 3 0v2.5" />
      <path d="M14 10.8V9.5a1.5 1.5 0 0 1 3 0V14" />
      <path d="M17 12v-.5a1.5 1.5 0 0 1 3 0V15c0 3.5-2.5 6-6 6h-2c-2 0-3-.6-4.3-2.2L4 14.8c-.6-.8-.4-1.8.4-2.3.7-.4 1.6-.3 2.2.4L8 14.5" />
    </svg>
  );
}
function IconMinus(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" {...p}>
      <path d="M5 12h14" />
    </svg>
  );
}
function IconPlus(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" {...p}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function IconStop(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...p}>
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  );
}
function IconMic(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" {...p}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </svg>
  );
}
function IconClose(p: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" {...p}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

const SOBRE_ICONS = [IconTarget, IconBrain, IconBookOpen, IconBuilding];
const SOBRE_CARDS = SOBRE_CARDS_TEXT.map((card, i) => ({ ...card, Icon: SOBRE_ICONS[i] }));

const MATERIAL_TYPE: Record<string, { Icon: (p: IconProps) => React.JSX.Element; color: string }> = {
  pdf: { Icon: IconFile, color: "#C1443A" },
  docx: { Icon: IconFile, color: "#2B5FA6" },
  pptx: { Icon: IconFile, color: "#D9772E" },
  jpg: { Icon: IconImageFile, color: "#3C8C5C" },
  jpeg: { Icon: IconImageFile, color: "#3C8C5C" },
  png: { Icon: IconImageFile, color: "#3C8C5C" },
};

type ChatPanelProps = {
  onExitTestMode?: () => void;
};

function formatMsgTime(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatExpiry(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
}

const MAX_RECORD_SECONDS = 60;
const MIC_WARMUP_MS = 500;
const MIC_TAIL_MS = 400;
type RecState = "idle" | "starting" | "recording" | "transcribing";

function UserAvatar({ picture, initials }: { picture: string | null; initials: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (picture && picture !== failedUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={picture} alt="" className="user-avatar-img" aria-hidden="true" onError={() => setFailedUrl(picture)} />
    );
  }
  return <div className="user-avatar-fallback" aria-hidden="true">{initials}</div>;
}

const RECOVERY_POLL_MS = 3000;
const RECOVERY_TIMEOUT_MS = 4 * 60 * 1000;

export default function ChatPanel({ onExitTestMode }: ChatPanelProps = {}) {
  const [screen, setScreen] = useState<Screen>("intro");
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState<Theme>("light");
  const [userName, setUserName] = useState<string | null>(null);
  const [userPicture, setUserPicture] = useState<string | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [recState, setRecState] = useState<RecState>("idle");
  const [recSeconds, setRecSeconds] = useState(0);
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null);
  const [courseName, setCourseName] = useState<string | null>(null);
  const [conversationsList, setConversationsList] = useState<ConversationSummary[]>([]);
  const [currentCourseId, setCurrentCourseId] = useState<string | null>(null);
  const [viewingCourseId, setViewingCourseId] = useState<string | null>(null);
  const [materials, setMaterials] = useState<MaterialSummary[]>([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);
  const [isInstructor, setIsInstructor] = useState(false);
  const [materialMsg, setMaterialMsg] = useState<string | null>(null);
  const [readOnly, setReadOnly] = useState(false);

  const [showAccessPanel, setShowAccessPanel] = useState(false);
  const [fontScale, setFontScale] = useState(1);
  const [narrationEnabled, setNarrationEnabled] = useState(false);
  const [vlibrasEnabled, setVlibrasEnabled] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [waitPhase, setWaitPhase] = useState<WaitPhase>("waiting");
  const [waitSecs, setWaitSecs] = useState(0);
  const streamBufRef = useRef("");
  const streamTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const accessLoadedRef = useRef(false);
  const lastSavedPrefsRef = useRef("");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const requestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recStreamRef = useRef<MediaStream | null>(null);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recDiscardRef = useRef(false);
  const recStartRef = useRef(0);
  const recReqRef = useRef(0);
  const recWarmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recTailTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const liveRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const saved = readStoredTheme();
    if (saved) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTheme(saved);
    }
  }, []);

  useEffect(() => {
    const normalize = (p: { fontScale?: unknown; narration?: unknown; vlibras?: unknown }) => ({
      fontScale: [1, 1.2, 1.4].includes(p.fontScale as number) ? (p.fontScale as number) : 1,
      narration: p.narration === true,
      vlibras: p.vlibras === true,
    });
    const apply = (p: ReturnType<typeof normalize>) => {
      setFontScale(p.fontScale);
      setNarrationEnabled(p.narration);
      setVlibrasEnabled(p.vlibras);
    };

    fetch("/api/preferences")
      .then((res) => {
        if (!res.ok) throw new Error("preferences");
        return res.json();
      })
      .then((data) => {
        const prefs = normalize(data);
        apply(prefs);
        lastSavedPrefsRef.current = JSON.stringify(prefs);
        accessLoadedRef.current = true;
      })
      .catch(() => {
        try {
          const raw = localStorage.getItem(ACCESS_KEY);
          if (raw) apply(normalize(JSON.parse(raw)));
        } catch {
        }
        accessLoadedRef.current = true;
      });
  }, []);

  useEffect(() => {
    if (!accessLoadedRef.current) return;
    const json = JSON.stringify({ fontScale, narration: narrationEnabled, vlibras: vlibrasEnabled });
    try {
      localStorage.setItem(ACCESS_KEY, json);
    } catch {
    }
    if (json === lastSavedPrefsRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      fetch("/api/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: json })
        .then((res) => {
          if (res.ok) lastSavedPrefsRef.current = json;
        })
        .catch(() => {});
    }, 500);
  }, [fontScale, narrationEnabled, vlibrasEnabled]);

  useEffect(() => {
    fetch("/api/documents")
      .then((res) => res.json())
      .then((data) => setMaterials(data.documents || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/session")
      .then((res) => res.json())
      .then((data) => {
        setUserName(data.name || null);
        setUserPicture(data.picture || null);
        setVoiceEnabled(Boolean(data.voiceEnabled));
        setCourseName(data.courseName || null);
        setIsInstructor(data.role === "INSTRUCTOR");
      })
      .catch(() => {});
  }, []);

  const loadConversationsList = useCallback(() => {
    fetch("/api/conversations")
      .then((res) => res.json())
      .then((data) => setConversationsList(data.conversations || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadConversationsList();
  }, [loadConversationsList]);

  const recoverPendingReply = useCallback(() => {
    const myRequestId = ++requestIdRef.current;
    const startedAt = Date.now();
    setLoading(true);
    setStreamText("");
    setWaitPhase("waiting");

    const tick = async () => {
      if (requestIdRef.current !== myRequestId) return;
      try {
        const res = await fetch("/api/conversation?poll=1");
        const data = await res.json();
        if (requestIdRef.current !== myRequestId) return;
        const serverMessages: Message[] = data.messages || [];
        const last = serverMessages[serverMessages.length - 1];
        if (last && last.role === "assistant") {
          setMessages(serverMessages);
          if (data.expiresAt) setExpiresAt(data.expiresAt);
          setLoading(false);
          loadConversationsList();
          return;
        }
      } catch {
      }
      if (Date.now() - startedAt > RECOVERY_TIMEOUT_MS) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content:
              "Não consegui concluir essa resposta (ela demorou demais ou foi interrompida). Envie a pergunta novamente.",
            ts: new Date().toISOString(),
          },
        ]);
        setLoading(false);
        return;
      }
      setTimeout(tick, RECOVERY_POLL_MS);
    };

    setTimeout(tick, RECOVERY_POLL_MS);
  }, [loadConversationsList]);

  useEffect(() => {
    const requestId = requestIdRef;
    return () => {
      requestId.current++;
    };
  }, []);

  useEffect(() => {
    fetch("/api/conversation")
      .then((res) => res.json())
      .then((data) => {
        if (data.messages?.length > 0) {
          setMessages(data.messages);
          setScreen("chat");
          if (data.messages[data.messages.length - 1]?.role === "user") recoverPendingReply();
        }
        if (data.expiresAt) setExpiresAt(data.expiresAt);
        if (data.courseId) {
          setCurrentCourseId(data.courseId);
          setViewingCourseId(data.courseId);
        }
      })
      .catch(() => {});
  }, [recoverPendingReply]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: streamText ? "auto" : "smooth" });
  }, [messages, streamText, loading]);

  useEffect(() => {
    if (!loading) return;
    const startedAt = Date.now();
    const id = setInterval(() => setWaitSecs(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => {
      clearInterval(id);
      setWaitSecs(0);
    };
  }, [loading]);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem(THEME_KEY, next);
  }

  function initials(name: string | null) {
    if (!name) return "?";
    const parts = name.trim().split(/\s+/);
    return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase();
  }

  function speak(text: string, index?: number) {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(stripMarkdownForSpeech(text));
    utterance.lang = "pt-BR";
    utterance.onend = () => setSpeakingIndex(null);
    utterance.onerror = () => setSpeakingIndex(null);
    window.speechSynthesis.speak(utterance);
    setSpeakingIndex(index ?? -1);
  }

  function stopSpeak() {
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    setSpeakingIndex(null);
  }

  function clearRecTimers() {
    if (recWarmTimerRef.current) {
      clearTimeout(recWarmTimerRef.current);
      recWarmTimerRef.current = null;
    }
    if (recTailTimerRef.current) {
      clearTimeout(recTailTimerRef.current);
      recTailTimerRef.current = null;
    }
  }

  function releaseMic() {
    if (recTimerRef.current) {
      clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    recStreamRef.current?.getTracks().forEach((t) => t.stop());
    recStreamRef.current = null;
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive" || recTailTimerRef.current) return;
    if (recTimerRef.current) {
      clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    recTailTimerRef.current = setTimeout(() => {
      recTailTimerRef.current = null;
      if (recorder.state !== "inactive") recorder.stop();
    }, MIC_TAIL_MS);
  }

  function cancelRecording() {
    recReqRef.current += 1;
    recDiscardRef.current = true;
    clearRecTimers();
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      releaseMic();
      recorderRef.current = null;
      setRecState("idle");
    }
  }

  async function handleRecordingStopped(mimeType: string) {
    const elapsed = Date.now() - recStartRef.current;
    clearRecTimers();
    releaseMic();
    const chunks = recChunksRef.current;
    recChunksRef.current = [];
    recorderRef.current = null;

    if (recDiscardRef.current) {
      setRecState("idle");
      return;
    }
    if (elapsed < 1000 || chunks.length === 0) {
      setRecState("idle");
      setVoiceMsg("Gravação muito curta. Tente de novo.");
      return;
    }

    setRecState("transcribing");
    if (liveRef.current) liveRef.current.textContent = "Transcrevendo o áudio...";
    try {
      const form = new FormData();
      form.append("audio", new Blob(chunks, { type: mimeType || "audio/webm" }), "gravacao");
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Falha ao transcrever o áudio.");

      const text = String(data.text || "").trim();
      if (!text) {
        setVoiceMsg("Não consegui entender o áudio. Tente falar mais perto do microfone.");
      } else {
        setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
        if (liveRef.current) liveRef.current.textContent = "Transcrição pronta. Revise o texto e envie.";
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    } catch (err) {
      setVoiceMsg((err as Error).message || "Falha ao transcrever o áudio.");
    } finally {
      setRecState("idle");
    }
  }

  async function startRecording() {
    if (recState !== "idle" || loading || readOnly) return;
    setVoiceMsg(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setVoiceMsg("Este navegador não permite gravar áudio.");
      return;
    }

    stopSpeak();

    const req = ++recReqRef.current;
    recDiscardRef.current = false;
    setRecState("starting");
    if (liveRef.current) liveRef.current.textContent = "Preparando o microfone. Aguarde antes de falar.";

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      if (req !== recReqRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      recStreamRef.current = stream;

      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find(
        (t) => MediaRecorder.isTypeSupported(t)
      );
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recChunksRef.current.push(e.data);
      };
      recorder.onstop = () => handleRecordingStopped(recorder.mimeType);
      recorder.onstart = () => {
        recWarmTimerRef.current = setTimeout(() => {
          recWarmTimerRef.current = null;
          if (req !== recReqRef.current || recorderRef.current !== recorder) return;
          recStartRef.current = Date.now();
          setRecSeconds(0);
          setRecState("recording");
          if (liveRef.current) liveRef.current.textContent = "Pode falar. Clique no microfone de novo para parar.";
          recTimerRef.current = setInterval(() => {
            const secs = Math.floor((Date.now() - recStartRef.current) / 1000);
            setRecSeconds(secs);
            if (secs >= MAX_RECORD_SECONDS) stopRecording();
          }, 250);
        }, MIC_WARMUP_MS);
      };
      recorderRef.current = recorder;
      recorder.start();
    } catch (err) {
      if (req !== recReqRef.current) return;
      clearRecTimers();
      releaseMic();
      recorderRef.current = null;
      setRecState("idle");
      const name = (err as DOMException).name;
      setVoiceMsg(
        name === "NotAllowedError"
          ? "Permita o uso do microfone no navegador para gravar."
          : name === "NotFoundError"
          ? "Nenhum microfone foi encontrado neste computador."
          : "Não foi possível acessar o microfone."
      );
    }
  }

  useEffect(() => {
    return () => {
      recDiscardRef.current = true;
      recReqRef.current += 1;
      clearRecTimers();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") recorder.stop();
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      recStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function renderVoiceControls(blocked: boolean) {
    if (!voiceEnabled) return null;
    const mm = String(Math.floor(recSeconds / 60)).padStart(2, "0");
    const ss = String(recSeconds % 60).padStart(2, "0");
    return (
      <>
        {recState === "starting" && (
          <span className="voice-status" role="status">
            <span className="rec-dot prep" aria-hidden="true" /> Preparando o microfone… aguarde para falar
          </span>
        )}
        {recState === "recording" && (
          <span className="voice-status" role="status">
            <span className="rec-dot" aria-hidden="true" /> Pode falar · {mm}:{ss}
          </span>
        )}
        {recState === "transcribing" && (
          <span className="voice-status" role="status">Transcrevendo…</span>
        )}
        {recState === "recording" && (
          <button className="mic-btn" onClick={cancelRecording}
            aria-label="Cancelar gravação" title="Cancelar gravação">
            <IconClose aria-hidden="true" />
          </button>
        )}
        <button
          className={`mic-btn ${recState === "recording" ? "recording" : ""} ${recState === "starting" ? "starting" : ""}`}
          onClick={recState === "recording" ? stopRecording : recState === "starting" ? cancelRecording : startRecording}
          disabled={(blocked && recState === "idle") || recState === "transcribing"}
          aria-label={
            recState === "recording"
              ? "Parar a gravação e transcrever"
              : recState === "starting"
              ? "Cancelar a preparação do microfone"
              : "Gravar a pergunta por voz"
          }
          title={
            recState === "recording"
              ? "Parar e transcrever"
              : recState === "starting"
              ? "Preparando o microfone (clique para cancelar)"
              : "Gravar a pergunta por voz"
          }
        >
          {recState === "recording" ? <IconStop aria-hidden="true" /> : <IconMic aria-hidden="true" />}
        </button>
      </>
    );
  }

  useEffect(() => {
    const applyVisibility = () => {
      const display = vlibrasEnabled ? "" : "none";
      const accessWrapper = document.getElementById("vlibras-access-wrapper");
      const appRoot = document.getElementById("vlibras-app-root");
      if (accessWrapper) accessWrapper.style.display = display;
      if (appRoot) appRoot.style.display = display;
    };

    applyVisibility();

    const observer = new MutationObserver(applyVisibility);
    observer.observe(document.body, { childList: true });

    if (vlibrasEnabled && !document.getElementById("vlibras-script")) {
      const script = document.createElement("script");
      script.id = "vlibras-script";
      script.src = "https://vlibras.gov.br/app/vlibras-plugin.js";
      script.onload = () => {
        const w = window as unknown as { VLibras?: { Widget: new (url: string) => void } };
        if (w.VLibras) new w.VLibras.Widget("https://vlibras.gov.br/app");
      };
      document.body.appendChild(script);
    }

    return () => observer.disconnect();
  }, [vlibrasEnabled]);

  const sendMessage = useCallback(async (text?: string) => {
    if (readOnly) return;
    const content = text || input;
    if (!content.trim() || loading) return;

    const myRequestId = ++requestIdRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const userMessage: Message = { role: "user", content, ts: new Date().toISOString() };
    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInput("");
    setLoading(true);
    setScreen("chat");
    setStreamText("");
    setWaitPhase("waiting");
    streamBufRef.current = "";
    if (streamTimerRef.current) {
      clearTimeout(streamTimerRef.current);
      streamTimerRef.current = null;
    }

    if (liveRef.current) liveRef.current.textContent = "Aguardando resposta da LIA...";

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-lia-stream": "1" },
        body: JSON.stringify({ messages: updatedMessages }),
        signal: controller.signal,
      });

      let data: ChatResult;
      if ((response.headers.get("content-type") || "").includes("ndjson") && response.body) {
        data = await readChatStream(
          response,
          (evt) => {
            if (evt.type === "status" && (evt.phase === "reading" || evt.phase === "thinking")) {
              setWaitPhase(evt.phase);
            } else if (evt.type === "delta" && evt.text) {
              streamBufRef.current += evt.text;
              if (!streamTimerRef.current) {
                streamTimerRef.current = setTimeout(() => {
                  streamTimerRef.current = null;
                  setStreamText(streamBufRef.current);
                }, 60);
              }
            }
          },
          () => requestIdRef.current !== myRequestId
        );
      } else {
        data = await response.json();
      }
      if (streamTimerRef.current) {
        clearTimeout(streamTimerRef.current);
        streamTimerRef.current = null;
      }
      streamBufRef.current = "";

      loadConversationsList();

      if (requestIdRef.current !== myRequestId) return;

      const reply: Message = {
        role: "assistant",
        content: data.reply,
        ts: data.replyTs || new Date().toISOString(),
        ...(Array.isArray(data.sources) && data.sources.length ? { sources: data.sources } : {}),
        ...(data.artifact ? { artifact: data.artifact } : {}),
        ...(data.replyTs ? {} : { local: true }),
      };
      const stamped = data.userTs
        ? updatedMessages.map((m, i) => (i === updatedMessages.length - 1 ? { ...m, ts: data.userTs } : m))
        : updatedMessages;
      setStreamText("");
      setMessages([...stamped, reply]);
      if (data.expiresAt) setExpiresAt(data.expiresAt);
      if (liveRef.current) liveRef.current.textContent = `LIA respondeu: ${data.reply}`;
      if (narrationEnabled) speak(data.reply);
    } catch (err) {
      if (streamTimerRef.current) {
        clearTimeout(streamTimerRef.current);
        streamTimerRef.current = null;
      }
      streamBufRef.current = "";
      if (requestIdRef.current !== myRequestId) return;
      setStreamText("");
      if ((err as Error).name === "StreamInterrupted") {
        abortControllerRef.current = null;
        recoverPendingReply();
        return;
      }
      if ((err as Error).name === "AbortError") {
        setMessages(updatedMessages);
      } else {
        setMessages([...updatedMessages, { role: "assistant", content: "Erro ao conectar. Tente novamente.", ts: new Date().toISOString(), local: true }]);
      }
    }
    setLoading(false);
    abortControllerRef.current = null;
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [input, loading, messages, readOnly, loadConversationsList, narrationEnabled, recoverPendingReply]);

  async function rateMessage(index: number, rating: "up" | "down") {
    const msg = messages[index];
    if (!msg || !msg.ts || msg.local || readOnly) return;
    const ts = msg.ts;
    const previous = msg.feedback;
    const next = previous === rating ? undefined : rating;
    setMessages((prev) => prev.map((m) => (m.ts === ts && m.role === "assistant" ? { ...m, feedback: next } : m)));
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageTs: ts, rating: next ?? null }),
      });
      if (!res.ok) throw new Error("feedback");
    } catch {
      setMessages((prev) => prev.map((m) => (m.ts === ts && m.role === "assistant" ? { ...m, feedback: previous } : m)));
    }
  }

  async function copyMessage(text: string, index: number) {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    if (!ok) return;
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex((c) => (c === index ? null : c)), 1500);
    if (liveRef.current) liveRef.current.textContent = "Resposta copiada.";
  }

  function buildSuggestions(): { label: string; text: string }[] {
    const ready = materials.filter((m) => !m.status || m.status === "READY");
    const out: { label: string; text: string }[] = [];
    for (const m of ready.slice(0, 2)) {
      const base = m.fileName.replace(/\.[^.]+$/, "");
      out.push({ label: `Resuma o material ${base}`, text: `Resuma o material ${m.fileName}` });
    }
    const creatable = ready.find((m) => isInstructor || m.studentCanDownload);
    if (creatable) {
      const base = creatable.fileName.replace(/\.[^.]+$/, "");
      out.splice(1, 0, { label: `Crie um mapa mental de ${base}`, text: `Crie um mapa mental do material ${creatable.fileName}` });
    }
    if (ready.length >= 2) {
      out.push({ label: "Quais são os pontos principais dos materiais?", text: "Quais são os pontos principais dos materiais da disciplina?" });
    }
    out.push({ label: "Quais recursos de acessibilidade existem?", text: "Quais recursos de acessibilidade existem?" });
    if (!isInstructor && ready.some((m) => m.studentCanDownload && m.hasFile)) {
      out.push({ label: "Como posso baixar os materiais?", text: "Como posso baixar os materiais?" });
    }
    return out.slice(0, 4);
  }

  const visibleMaterials = materials.filter((m) => isInstructor || !m.status || m.status === "READY");

  function stopGenerating() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    } else {
      requestIdRef.current++;
      setLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  }

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [input]);

  function clearChat() {
    requestIdRef.current++;
    setMessages([]);
    setExpiresAt(null);
    setScreen("intro");
    setReadOnly(false);
    setViewingCourseId(currentCourseId);
    setLoading(false);
  }

  function goToAssistant() {
    if (screen === "chat") return;

    fetch("/api/conversation")
      .then((res) => res.json())
      .then((data) => {
        const serverMessages: Message[] = data.messages || [];
        if (serverMessages.length > messages.length) {
          setMessages(serverMessages);
          if (data.expiresAt) setExpiresAt(data.expiresAt);
        }
        setScreen(serverMessages.length > 0 || messages.length > 0 ? "chat" : "intro");
      })
      .catch(() => setScreen(messages.length > 0 ? "chat" : "intro"));
  }

  function openMaterials() {
    setScreen("materiais");
    setLoadingMaterials(true);
    fetch("/api/documents")
      .then((res) => res.json())
      .then((data) => setMaterials(data.documents || []))
      .finally(() => setLoadingMaterials(false));
  }

  function toggleStudentAccess(id: string, allowed: boolean) {
    setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, studentCanDownload: allowed } : m)));
    fetch("/api/documents", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId: id, studentCanDownload: allowed }),
    })
      .then((res) => {
        if (!res.ok) throw new Error();
      })
      .catch(() => {
        setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, studentCanDownload: !allowed } : m)));
        setMaterialMsg("Não foi possível alterar a permissão. Tente de novo.");
      });
  }

  function viewConversation(courseId: string) {
    requestIdRef.current++;
    setLoading(true);
    fetch(`/api/conversation?courseId=${encodeURIComponent(courseId)}`)
      .then((res) => res.json())
      .then((data) => {
        setMessages(data.messages || []);
        setExpiresAt(data.expiresAt || null);
        setReadOnly(Boolean(data.readOnly));
        setViewingCourseId(courseId);
        setScreen("chat");
      })
      .finally(() => setLoading(false));
  }

  function backToCurrentConversation() {
    const backId = ++requestIdRef.current;
    setLoading(true);
    fetch("/api/conversation")
      .then((res) => res.json())
      .then((data) => {
        setMessages(data.messages || []);
        setExpiresAt(data.expiresAt || null);
        setReadOnly(false);
        setViewingCourseId(currentCourseId);
        setScreen(data.messages?.length > 0 ? "chat" : "intro");
        if (data.messages?.[data.messages.length - 1]?.role === "user") recoverPendingReply();
      })
      .finally(() => setLoading((current) => (requestIdRef.current === backId ? false : current)));
  }

  function deleteConversationItem(courseId: string, courseLabel: string, e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm(`Excluir a conversa de "${courseLabel}"? Essa ação não pode ser desfeita.`)) return;

    fetch(`/api/conversation?courseId=${encodeURIComponent(courseId)}`, { method: "DELETE" })
      .then(() => {
        loadConversationsList();
        if (courseId === viewingCourseId) {
          setMessages([]);
          setExpiresAt(null);
          setReadOnly(false);
          setScreen("intro");
        }
      })
      .catch(() => {});
  }

  const isDark = theme === "dark";

  const logoCompleta = isDark ? "/images/lia-completa-dark.png" : "/images/lia-completa-light.png";

  const navItems: {
    key: string;
    Icon: (p: IconProps) => React.JSX.Element;
    label: string;
    onClick: () => void;
    active: boolean;
    accent?: boolean;
    mobileOnly?: boolean;
  }[] = [
    { key: "chat", Icon: IconChat, label: "Assistente", onClick: goToAssistant, active: screen === "intro" || screen === "chat" },
    { key: "materiais", Icon: IconFolder, label: "Materiais", onClick: openMaterials, active: screen === "materiais" },
    {
      key: "conversas",
      Icon: IconHistory,
      label: "Conversas",
      onClick: () => { setScreen("conversas"); loadConversationsList(); },
      active: screen === "conversas",
      mobileOnly: true,
    },
    { key: "sobre", Icon: IconInfo, label: "Sobre", onClick: () => setScreen("sobre"), active: screen === "sobre" },
    ...(onExitTestMode
      ? [{ key: "exit", Icon: IconGraduation, label: "Voltar aos Conteúdos", onClick: onExitTestMode, active: false, accent: true }]
      : []),
  ];

  function renderNavItems(variant: "sidebar" | "mobile") {
    return navItems
      .filter((item) => variant === "mobile" || !item.mobileOnly)
      .map((item) => (
        <button
          key={item.key}
          className={`nav-item nav-item-${variant} ${item.active ? "active" : ""} ${item.accent ? "accent" : ""}`}
          onClick={item.onClick}
          aria-current={item.active ? "page" : undefined}
          aria-label={item.label}
          title={variant === "mobile" ? item.label : undefined}
        >
          <item.Icon />
          <span className="nav-item-label">{item.label}</span>
        </button>
      ));
  }

  function renderConversationItem(c: ConversationSummary, variant: "sidebar" | "full") {
    return (
      <li key={c.courseId} className={`conv-row conv-row-${variant}`}>
        <button
          className={`conv-row-main ${c.courseId === viewingCourseId ? "active" : ""}`}
          onClick={() => viewConversation(c.courseId)}
        >
          <span className="conv-row-name">{c.courseName}</span>
          {c.lastMessagePreview && <span className="conv-row-preview">{c.lastMessagePreview}</span>}
        </button>
        <button
          className="conv-row-delete"
          onClick={(e) => deleteConversationItem(c.courseId, c.courseName, e)}
          aria-label={`Excluir conversa de ${c.courseName}`}
          title="Excluir conversa"
        >
          <IconTrash />
        </button>
      </li>
    );
  }

  return (
    <>
      <div ref={liveRef} aria-live="polite" aria-atomic="true"
        style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0,0,0,0)" }} />

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@300;400;500;600&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        :root {
          --accent:  #6C1D20;
          --accent2: #8B2426;
          --gold:    #C4953A;
          /* Amarelo da logo LIA. Contraste baixo sobre fundo claro (1,9:1),
             por isso é usado só em área preenchida — nunca em texto ou traço
             fino. Onde precisa de traço fino sobre claro, continua o --gold. */
          --lia-amber: #FAAC01;
        }

        body { font-family: 'DM Sans', sans-serif; }

        :focus-visible {
          outline: 2px solid var(--accent) !important;
          outline-offset: 3px;
          border-radius: 6px;
        }

        .theme-dark {
          --bg:       #0d0d0d;
          --surface:  #151515;
          --surface2: #1c1c1c;
          --border:   #252525;
          --border2:  #2e2e2e;
          --text:     #e8e8e8;
          --text2:    #888;
          --text3:    #444;
          --nav-bg:   rgba(13,13,13,0.9);
          --bubble-a: #1c1c1c;
          --bubble-ab: #252525;
          --chip-bg:     rgba(196,149,58,0.1);
          --chip-border: rgba(196,149,58,0.3);
        }

        .theme-light {
          --bg:       #f4f4f4;
          --surface:  #ffffff;
          --surface2: #f0f0f0;
          --border:   #e0e0e0;
          --border2:  #d0d0d0;
          --text:     #111111;
          --text2:    #555555;
          --text3:    #aaaaaa;
          --nav-bg:   rgba(255,255,255,0.92);
          --bubble-a: #ffffff;
          --bubble-ab: #e8e8e8;
          --chip-bg:     rgba(108,29,32,0.06);
          --chip-border: rgba(108,29,32,0.18);
        }

        .page {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          background: var(--bg);
          color: var(--text);
          transition: background 0.3s, color 0.3s;
          /* Rede de segurança: nada deve alargar a página além da tela do celular. */
          max-width: 100vw;
          overflow-x: clip;
        }

        .theme-dark .page {
          background:
            radial-gradient(ellipse 80% 50% at 50% -10%, rgba(108,29,32,0.16) 0%, transparent 60%),
            var(--bg);
        }

        /* ===== TOPBAR (dentro da coluna de conteúdo, no lugar do antigo
           header de largura total: disciplina centralizada + botão de tema) ===== */
        .topbar {
          display: grid;
          grid-template-columns: 1fr auto 1fr;
          align-items: center;
          gap: 12px;
          padding: 14px 20px 0;
          flex-shrink: 0;
        }

        /* A coluna do meio é fixada explicitamente: a marca (coluna 1) fica
           display:none no desktop e sai do grid, o que empurraria o chip pra
           coluna 1 e o tiraria do centro. */
        .topbar-center {
          grid-column: 2;
          display: flex;
          justify-content: center;
          min-width: 0;
        }

        .topbar-right {
          grid-column: 3;
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 8px;
        }

        /* Marca reduzida — só aparece no celular, onde a sidebar some e a
           logo da barra lateral sai junto com ela. */
        .topbar-brand {
          display: none;
          align-items: center;
          gap: 8px;
          background: none;
          border: none;
          cursor: pointer;
          padding: 0;
          min-width: 0;
        }
        .topbar-brand img { height: 22px; width: auto; object-fit: contain; }

        .course-chip {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 6px 13px;
          border-radius: 999px;
          background: var(--chip-bg);
          border: 1px solid var(--chip-border);
          flex-shrink: 1;
          min-width: 0;
        }
        .course-chip svg { width: 13px; height: 13px; flex-shrink: 0; color: var(--gold); }
        .course-chip span {
          font-size: 12.5px;
          font-weight: 600;
          color: var(--text);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .icon-btn {
          background: var(--surface2);
          border: 1px solid var(--border);
          color: var(--text2);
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
        .icon-btn svg { width: 16px; height: 16px; }
        .icon-btn:hover { color: var(--text); border-color: var(--accent); }

        .user-badge {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 4px 12px 4px 4px;
          border-radius: 999px;
          background: var(--surface2);
          min-width: 0;
        }
        /* Na sidebar o badge ocupa a linha inteira, em vez de encolher pro
           tamanho do nome como fazia no canto do header. */
        .sidebar-user .user-badge { width: 100%; padding: 5px 12px 5px 5px; }
        .sidebar-user .user-badge-name { max-width: none; flex: 1; }
        .user-avatar-img, .user-avatar-fallback {
          width: 26px;
          height: 26px;
          border-radius: 50%;
          flex-shrink: 0;
        }
        .user-avatar-img { object-fit: cover; }
        .user-avatar-fallback {
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--accent);
          color: #fff;
          font-size: 11px;
          font-weight: 700;
        }
        .user-badge-name {
          font-size: 12.5px;
          font-weight: 500;
          color: var(--text);
          max-width: 130px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        /* ===== APP SHELL (sidebar + conteúdo) ===== */
        .app-shell {
          display: flex;
          flex: 1;
          min-height: 0;
        }

        .sidebar {
          width: 216px;
          flex-shrink: 0;
          display: flex;
          flex-direction: column;
          background: var(--surface);
          border-right: 1px solid var(--border);
          padding: 8px 10px 12px;
          min-height: 0;
          overflow: hidden;
        }

        /* Marca no topo da sidebar — herda o lugar que era do header. */
        .sidebar-brand {
          display: flex;
          align-items: center;
          background: none;
          border: none;
          cursor: pointer;
          padding: 0 10px;
          margin-bottom: 0;
          flex-shrink: 0;
        }
        .sidebar-brand img {
          width: 158px;
          height: auto;
          object-fit: contain;
        }

        .sidebar-nav {
          display: flex;
          flex-direction: column;
          gap: 2px;
          margin-top: 2px;
        }

        .nav-item {
          display: flex;
          align-items: center;
          gap: 11px;
          padding: 10px 12px;
          border-radius: 10px;
          border: none;
          background: none;
          color: var(--text2);
          font-size: 14.5px;
          font-weight: 500;
          font-family: 'DM Sans', sans-serif;
          cursor: pointer;
          width: 100%;
          text-align: left;
          transition: background 0.15s, color 0.15s;
        }
        .nav-item svg { width: 18px; height: 18px; flex-shrink: 0; }
        .nav-item:hover { background: var(--surface2); color: var(--text); }
        .nav-item.active { background: var(--accent); color: #fff; font-weight: 600; }
        .nav-item.accent { color: var(--accent); }
        .nav-item.accent:hover { background: var(--surface2); }

        .main-col {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        /* ===== BARRA INFERIOR (telas estreitas, substitui a sidebar) ===== */
        .mobile-tabbar {
          display: none;
          position: fixed;
          left: 0; right: 0; bottom: 0;
          background: var(--nav-bg);
          backdrop-filter: blur(12px);
          border-top: 1px solid var(--border);
          padding: 4px 4px;
          z-index: 30;
          gap: 2px;
        }
        .nav-item-mobile {
          flex: 1;
          flex-direction: column;
          gap: 3px;
          padding: 7px 2px;
          border-radius: 10px;
        }
        .nav-item-mobile svg { width: 19px; height: 19px; }
        .nav-item-mobile .nav-item-label {
          font-size: 9.5px;
          line-height: 1.1;
          white-space: normal;
          text-align: center;
        }

        /* Avatar do usuário na topbar — só no celular, onde a sidebar (e com
           ela o badge do rodapé) não existe. */
        .topbar-user { display: none; }

        @media (max-width: 820px) {
          .sidebar { display: none; }
          .mobile-tabbar { display: flex; }
          .main-col { padding-bottom: 62px; }
          .topbar { padding: 10px 14px 0; }
          .topbar-brand { display: flex; }
          .topbar-user { display: flex; }
          .topbar-user .user-badge-name { display: none; }
          .topbar-user .user-badge { padding: 4px; }
        }

        /* MAIN */
        .main {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 32px 10px;
        }

        /* INTRO */
        .intro {
          width: 100%;
          max-width: 640px;
          display: flex;
          flex-direction: column;
          align-items: center;
          animation: fadeUp 0.5s ease;
        }

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(20px); }
          to   { opacity: 1; transform: translateY(0); }
        }

        /* A marca é horizontal (proporção ~1,47:1), diferente do mascote
           quadrado de antes — por isso a altura acompanha a largura em vez
           de ser fixa, senão a logo aparece esticada. */
        .lia-wrap {
          position: relative;
          width: 200px;
          display: flex;
          align-items: flex-end;
          justify-content: center;
          padding-bottom: 10px;
        }

        .lia-glow {
          position: absolute;
          bottom: 0;
          width: 130px;
          height: 24px;
          background: radial-gradient(ellipse, rgba(108,29,32,0.35) 0%, transparent 70%);
          filter: blur(10px);
        }

        .lia-img {
          position: relative;
          width: 190px;
          height: auto;
          object-fit: contain;
          animation: float 4s ease-in-out infinite;
          filter: drop-shadow(0 14px 28px rgba(108,29,32,0.28));
        }

        @keyframes float {
          0%,100% { transform: translateY(0); }
          50%      { transform: translateY(-10px); }
        }

        .intro-title {
          font-family: 'Bebas Neue', sans-serif;
          font-size: clamp(56px, 12vw, 80px);
          letter-spacing: 0.1em;
          line-height: 1;
          margin-top: 8px;
          color: var(--text);
        }

        .intro-title em { color: var(--accent); font-style: normal; }

        .intro-tagline {
          font-size: 12px;
          letter-spacing: 0.18em;
          text-transform: uppercase;
          color: var(--gold);
          margin-top: 4px;
          text-align: center;
        }

        .intro-desc {
          font-size: calc(16px * var(--font-scale, 1));
          color: var(--text2);
          text-align: justify;
          text-align-last: center;
          line-height: 1.8;
          width: 100%;
          margin-top: 16px;
        }

        .divider {
          width: 40px;
          height: 2px;
          background: linear-gradient(90deg, var(--accent), transparent);
          margin: 20px auto;
        }

        .categories {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
          gap: 10px;
          width: 100%;
          max-width: 560px;
        }

        .cat-btn {
          background: var(--surface);
          border: 1px solid var(--border);
          color: var(--text);
          font-size: 14.5px;
          font-weight: 500;
          padding: 12px 14px;
          border-radius: 12px;
          cursor: pointer;
          font-family: 'DM Sans', sans-serif;
          transition: transform 0.2s, box-shadow 0.2s, border-color 0.2s;
          display: flex;
          align-items: center;
          gap: 12px;
          text-align: left;
        }

        .cat-btn-icon {
          width: 34px;
          height: 34px;
          border-radius: 50%;
          background: var(--chip-bg);
          border: 1px solid var(--chip-border);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: background 0.2s, border-color 0.2s, color 0.2s;
          color: var(--gold);
        }
        .cat-btn-icon svg { width: 16px; height: 16px; }

        .cat-btn-label { line-height: 1.3; }

        .cat-btn:hover, .cat-btn:focus-visible {
          border-color: var(--accent);
          transform: translateY(-2px);
          box-shadow: 0 10px 28px rgba(108,29,32,0.18);
        }

        .cat-btn:hover .cat-btn-icon, .cat-btn:focus-visible .cat-btn-icon {
          background: var(--accent);
          border-color: var(--accent);
          color: white;
        }

        .input-row {
          width: 100%;
          margin-top: 16px;
        }

        .input-box {
          width: 100%;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          gap: 8px;
          background: var(--surface);
          border: 1px solid var(--border2);
          border-radius: 22px;
          padding: 16px 18px 12px;
          transition: border-color 0.2s;
        }

        .input-box:focus-within {
          border-color: var(--accent);
          box-shadow: 0 0 0 3px rgba(108,29,32,0.15);
        }

        .input-box textarea {
          width: 100%;
          background: transparent;
          border: none;
          outline: none;
          color: var(--text);
          font-size: calc(16px * var(--font-scale, 1));
          font-family: 'DM Sans', sans-serif;
          resize: none;
          line-height: 1.5;
          min-height: 24px;
          max-height: 160px;
          overflow-y: auto;
        }

        /* Evita o contorno duplo: o realce de foco já aparece na borda inteira
           do input-box (:focus-within acima) — o textarea não precisa do seu
           próprio contorno por cima do texto. */
        .input-box textarea:focus-visible { outline: none !important; }

        .input-box textarea::placeholder { color: var(--text3); }

        /* Linha de rodapé dentro do cartão — hoje só tem o botão de
           enviar, mas fica pronta pra receber outros controles no futuro
           sem precisar mudar a estrutura de novo. */
        .input-box-footer {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 8px;
        }

        /* Entrada por voz */
        .mic-btn {
          width: 36px;
          height: 36px;
          border-radius: 11px;
          border: 1px solid var(--border2);
          background: var(--surface2);
          color: var(--text2);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: color 0.15s, border-color 0.15s, background 0.15s;
        }
        .mic-btn svg { width: 16px; height: 16px; }
        .mic-btn:hover:not(:disabled) { color: var(--text); border-color: var(--accent); }
        .mic-btn:disabled { opacity: 0.35; cursor: not-allowed; }
        .mic-btn.recording {
          background: #c1443a;
          border-color: #c1443a;
          color: #fff;
          animation: micPulse 1.4s ease-in-out infinite;
        }
        @keyframes micPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(193,68,58,0.45); }
          50% { box-shadow: 0 0 0 7px rgba(193,68,58,0); }
        }
        .voice-status {
          margin-right: auto;
          display: flex;
          align-items: center;
          gap: 7px;
          font-size: 12.5px;
          color: var(--text2);
          font-variant-numeric: tabular-nums;
        }
        .rec-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #c1443a;
          animation: pulse 1.2s infinite;
        }
        .rec-dot.prep { background: #d9a441; animation: none; }
        .mic-btn.starting {
          border-color: #d9a441;
          color: #d9a441;
          opacity: 0.85;
        }
        .voice-msg { font-size: 12.5px; color: #c1443a; line-height: 1.4; }
        @media (prefers-reduced-motion: reduce) {
          .mic-btn.recording, .rec-dot { animation: none; }
        }

        .send-btn {
          width: 36px;
          height: 36px;
          background: linear-gradient(135deg, var(--accent), var(--accent2));
          border: none;
          border-radius: 11px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: opacity 0.2s, transform 0.1s;
          flex-shrink: 0;
        }

        .send-btn:hover { opacity: 0.85; }
        .send-btn:active { transform: scale(0.95); }
        .send-btn:disabled { opacity: 0.3; cursor: not-allowed; }
        .send-btn svg { width: 15px; height: 15px; fill: white; }

        /* CHAT */
        .chat-wrap {
          width: 100%;
          max-width: 760px;
          height: 80vh;
          display: flex;
          flex-direction: column;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 20px;
          overflow: hidden;
          animation: fadeUp 0.4s ease;
        }

        .chat-head {
          padding: 14px 20px;
          background: linear-gradient(135deg, var(--accent), var(--accent2));
          display: flex;
          align-items: center;
          gap: 12px;
          flex-shrink: 0;
        }

        /* O contorno da marca é bordô — sobre o cabeçalho bordô ele sumiria e
           sobraria só a pílula branca com as bolinhas. A placa clara devolve
           o contraste e mantém o formato do balão legível. */
        .chat-head > img {
          background: #fff;
          border-radius: 50%;
          padding: 5px;
          box-sizing: border-box;
          object-fit: contain;
        }

        .chat-head-text h2 {
          font-family: 'Bebas Neue', sans-serif;
          font-size: 22px;
          letter-spacing: 0.06em;
          color: white;
          line-height: 1;
        }

        .chat-head-text p { font-size: 12.5px; color: rgba(255,255,255,0.55); margin-top: 2px; }

        .chat-head-right {
          margin-left: auto;
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .online-dot {
          width: 8px; height: 8px;
          background: #4ade80;
          border-radius: 50%;
          box-shadow: 0 0 8px #4ade80;
          animation: pulse 2s infinite;
        }

        @keyframes pulse {
          0%,100% { opacity: 1; }
          50%      { opacity: 0.4; }
        }

        .btn-back {
          background: rgba(255,255,255,0.12);
          border: none;
          color: rgba(255,255,255,0.85);
          font-size: 12px;
          padding: 6px 12px;
          border-radius: 8px;
          cursor: pointer;
          font-family: 'DM Sans', sans-serif;
          transition: all 0.2s;
          display: flex;
          align-items: center;
          gap: 5px;
        }
        .btn-back svg { width: 13px; height: 13px; }

        .btn-back:hover { background: rgba(255,255,255,0.22); color: white; }

        .messages {
          flex: 1;
          overflow-y: auto;
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 14px;
          scrollbar-width: thin;
          scrollbar-color: var(--border2) transparent;
        }

        .bubble-row {
          display: flex;
          align-items: flex-end;
          gap: 8px;
          animation: fadeUp 0.3s ease;
        }

        .bubble-row.user { flex-direction: row-reverse; }

        .av {
          width: 30px; height: 30px;
          border-radius: 50%;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          background: var(--surface2);
          border: 1px solid var(--border2);
        }

        .av .user-avatar-img, .av .user-avatar-fallback { width: 100%; height: 100%; font-size: 12px; }
        .av.user {
          background: var(--accent);
          border-color: var(--accent);
          color: white;
          font-family: 'Bebas Neue', sans-serif;
          font-size: 14px;
        }

        .bubble {
          max-width: 72%;
          min-width: 0; /* sem isso, um nome de arquivo longo alarga o balão além da tela */
          padding: 11px 15px;
          border-radius: 16px;
          font-size: calc(15.5px * var(--font-scale, 1));
          line-height: 1.75;
          white-space: pre-wrap;
          /* nomes de arquivo (ex.: iLRN2026___Artigo_Final.pdf) não têm espaço
             pra quebrar linha; "anywhere" permite quebrar em qualquer ponto
             só quando não couber, sem afetar texto normal. */
          overflow-wrap: anywhere;
          word-break: break-word;
        }

        .msg-foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-top: 6px;
        }

        .msg-actions { display: flex; align-items: center; gap: 2px; margin-left: -4px; }

        .msg-time {
          margin-left: auto;
          font-size: calc(11px * var(--font-scale, 1));
          line-height: 1.2;
          white-space: normal;
          text-align: right;
          opacity: 0.65;
        }

        .msg-source {
          margin-top: 10px;
          padding-top: 8px;
          border-top: 1px solid var(--border);
          font-size: calc(12px * var(--font-scale, 1));
          line-height: 1.5;
          color: var(--text2);
          overflow-wrap: anywhere;
        }
        .msg-source span { font-weight: 600; }

        .suggest {
          width: 100%;
          max-width: 560px;
          margin-top: 16px;
          display: flex;
          flex-wrap: wrap;
          justify-content: center;
          gap: 8px;
        }
        .suggest-label {
          width: 100%;
          text-align: center;
          font-size: calc(12px * var(--font-scale, 1));
          color: var(--text2);
        }
        .suggest-chip {
          max-width: 100%;
          padding: 8px 14px;
          border: 1px solid var(--chip-border);
          background: var(--chip-bg);
          color: var(--text);
          border-radius: 999px;
          font-family: inherit;
          font-size: calc(13px * var(--font-scale, 1));
          line-height: 1.3;
          cursor: pointer;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          transition: border-color 0.15s, background 0.15s;
        }
        .suggest-chip:hover:not(:disabled) { border-color: var(--accent); }
        .suggest-chip:disabled { opacity: 0.5; cursor: not-allowed; }

        ${RENAME_STYLES}

        ${GENERATED_CARD_STYLES}

        .bubble .inline-code {
          font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
          font-size: 0.9em;
          padding: 1px 5px;
          border-radius: 5px;
          background: rgba(127, 127, 127, 0.16);
          overflow-wrap: anywhere;
        }

        .bubble.assistant {
          background: var(--bubble-a);
          color: var(--text);
          border: 1px solid var(--bubble-ab);
          border-bottom-left-radius: 4px;
        }

        .bubble.user {
          background: linear-gradient(135deg, var(--accent), var(--accent2));
          color: white;
          border-bottom-right-radius: 4px;
        }

        .typing {
          display: flex; gap: 4px;
          padding: 14px 16px;
          align-items: center;
        }

        .typing span {
          width: 6px; height: 6px;
          background: var(--text3);
          border-radius: 50%;
          animation: bounce 1.2s infinite;
        }

        .typing span:nth-child(2) { animation-delay: 0.2s; }
        .typing span:nth-child(3) { animation-delay: 0.4s; }

        .waiting { padding: 14px 16px; }
        .typing-dots { display: flex; gap: 4px; align-items: center; margin-bottom: 10px; }
        .typing-dots span {
          width: 6px; height: 6px;
          background: var(--text3);
          border-radius: 50%;
          animation: bounce 1.2s infinite;
        }
        .typing-dots span:nth-child(2) { animation-delay: 0.2s; }
        .typing-dots span:nth-child(3) { animation-delay: 0.4s; }
        .wait-title { font-size: calc(14px * var(--font-scale, 1)); font-weight: 600; line-height: 1.4; }
        .wait-hint { margin-top: 2px; font-size: calc(12.5px * var(--font-scale, 1)); line-height: 1.4; color: var(--text2); }

        .stream-caret {
          display: inline-block;
          width: 7px; height: 1em;
          margin-left: 2px;
          vertical-align: text-bottom;
          background: var(--accent);
          border-radius: 1px;
          animation: caret-blink 1s steps(2, start) infinite;
        }
        .theme-dark .stream-caret { background: var(--gold); }
        @keyframes caret-blink { to { visibility: hidden; } }
        @media (prefers-reduced-motion: reduce) {
          .stream-caret { animation: none; }
          .typing-dots span { animation: none; }
        }

        .stop-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          align-self: flex-start;
          margin: 4px 0 0 38px;
          padding: 6px 14px;
          border-radius: 999px;
          border: 1px solid var(--border2);
          background: var(--surface);
          color: var(--text2);
          font-size: 12px;
          font-family: 'DM Sans', sans-serif;
          cursor: pointer;
          transition: border-color 0.15s, color 0.15s;
        }
        .stop-btn svg { width: 10px; height: 10px; }
        .stop-btn:hover { border-color: var(--accent); color: var(--accent); }

        @keyframes bounce {
          0%,60%,100% { transform: translateY(0); }
          30% { transform: translateY(-6px); background: var(--accent); }
        }

        .chat-input-area {
          padding: 14px 16px;
          border-top: 1px solid var(--border);
          flex-shrink: 0;
        }

        .retention-notice, .readonly-notice {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 20px;
          font-size: 12.5px;
          line-height: 1.5;
          border-bottom: 1px solid var(--border);
          flex-shrink: 0;
        }
        .retention-notice svg, .readonly-notice svg { width: 15px; height: 15px; flex-shrink: 0; }

        .retention-notice { color: var(--text2); background: var(--surface2); }
        .retention-notice strong { color: var(--text); }

        .readonly-notice {
          color: #7a5200;
          background: rgba(255,180,0,0.12);
          flex-wrap: wrap;
        }

        .readonly-back {
          border: 1px solid currentColor;
          background: transparent;
          color: inherit;
          border-radius: 6px;
          padding: 3px 8px;
          font-size: 11px;
          cursor: pointer;
          white-space: nowrap;
        }

        /* SOBRE / MATERIAIS */
        .sobre {
          width: 100%;
          max-width: 680px;
          animation: fadeUp 0.5s ease;
        }

        .sobre-hero {
          display: flex;
          align-items: center;
          gap: 28px;
          padding: 32px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 20px;
          margin-bottom: 14px;
          flex-wrap: wrap;
        }

        .sobre-hero-text h2 {
          font-family: 'Bebas Neue', sans-serif;
          font-size: clamp(36px, 8vw, 52px);
          letter-spacing: 0.08em;
          line-height: 1;
          color: var(--text);
        }

        .sobre-hero-text h2 em { color: var(--accent); font-style: normal; }

        .sobre-hero-text .gold {
          font-size: 12px;
          letter-spacing: 0.18em;
          text-transform: uppercase;
          color: var(--gold);
          display: block;
          margin: 4px 0 10px;
        }

        .sobre-hero-text .desc {
          font-size: calc(14.5px * var(--font-scale, 1));
          color: var(--text2);
          line-height: 1.7;
        }

        .sobre-cards {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
          gap: 12px;
        }

        .sobre-card {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 22px;
          transition: border-color 0.2s;
        }

        .sobre-card:hover { border-color: var(--accent); }

        .sobre-card-icon {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          background: var(--surface2);
          border: 1px solid var(--border);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--accent);
          margin-bottom: 12px;
        }
        .sobre-card-icon svg { width: 18px; height: 18px; }

        .sobre-card h3 {
          font-size: 15px;
          font-weight: 600;
          color: var(--text);
          margin-bottom: 6px;
        }

        .sobre-card p { font-size: calc(14px * var(--font-scale, 1)); color: var(--text2); line-height: 1.7; }

        .aviso {
          margin-top: 12px;
          padding: 16px 20px;
          background: rgba(108,29,32,0.08);
          border: 1px solid rgba(108,29,32,0.25);
          border-radius: 12px;
          font-size: calc(14px * var(--font-scale, 1));
          color: var(--text2);
          line-height: 1.7;
          display: flex;
          gap: 12px;
          align-items: flex-start;
        }
        .aviso svg { width: 17px; height: 17px; flex-shrink: 0; margin-top: 2px; color: var(--accent); }

        .aviso strong { color: var(--text); }

        .materiais-header { margin-bottom: 20px; }
        .materiais-header h2 {
          font-family: 'Bebas Neue', sans-serif;
          font-size: 32px;
          letter-spacing: 0.06em;
          color: var(--text);
        }
        .materiais-header p { font-size: calc(14px * var(--font-scale, 1)); color: var(--text2); margin-top: 4px; }

        .material-item {
          display: flex;
          align-items: center;
          gap: 14px;
          padding: 14px 18px;
        }
        .material-icon {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          color: white;
        }
        .material-icon svg { width: 18px; height: 18px; }
        /* Sem minmax(0,1fr) a coluna do grid cresce até caber o maior nome de
           arquivo sem espaços e alarga a tela inteira no celular. */
        .material-list { list-style: none; padding: 0; display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr); }
        .material-name { font-weight: 500; overflow-wrap: anywhere; }
        .material-date { font-size: 12px; color: var(--text2); margin-top: 2px; }
        .export-btn {
          display: inline-flex; align-items: center; gap: 6px; margin-left: auto; flex-shrink: 0;
          font-size: 12px; font-weight: 600; padding: 5px 12px; border-radius: 999px;
          border: 1px solid var(--accent); color: var(--accent); text-decoration: none; background: transparent;
          white-space: nowrap;
        }
        .export-btn:hover { background: var(--accent); color: #fff; }
        .export-btn svg { width: 14px; height: 14px; }
        .zip-btn { margin: 0 0 14px 0; font-size: 13px; padding: 8px 16px; }
        .material-actions { display: flex; gap: 8px; flex-shrink: 0; }
        .material-btn {
          font-size: 13px; font-weight: 600; padding: 7px 14px; border-radius: 999px;
          border: 1px solid var(--accent); color: var(--accent); text-decoration: none;
          background: transparent; white-space: nowrap;
        }
        .material-btn:hover { background: var(--accent); color: #fff; }
        .material-switch { display: flex; align-items: center; gap: 8px; margin-top: 6px; font-size: 13px; color: var(--text2); cursor: pointer; }
        .switch { width: 36px; height: 20px; border-radius: 999px; border: none; padding: 2px; background: var(--border2); cursor: pointer; flex-shrink: 0; transition: background .15s; }
        .switch span { display: block; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .15s; }
        .switch.on { background: var(--accent); }
        .switch.on span { transform: translateX(16px); }
        .switch:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

        @media (max-width: 600px) {
          .material-item { flex-wrap: wrap; padding: 12px 14px; }
          .material-actions { flex-basis: 100%; padding-left: 52px; }
        }

        /* HISTÓRICO DE CONVERSAS (sidebar + tela cheia no celular) */
        .sidebar-conversations {
          flex: 1;
          min-height: 0;
          display: flex;
          flex-direction: column;
          margin-top: 34px;
          padding-top: 14px;
          border-top: 1px solid var(--border);
        }

        /* Usuário no rodapé da sidebar — era o canto direito do header. */
        .sidebar-user {
          flex-shrink: 0;
          margin-top: 12px;
          padding-top: 12px;
          border-top: 1px solid var(--border);
        }

        .sidebar-section-title {
          font-size: 10.5px;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--text3);
          padding: 0 12px;
          margin-bottom: 8px;
        }

        .sidebar-empty-hint {
          font-size: 13px;
          color: var(--text3);
          padding: 0 12px;
          line-height: 1.5;
        }

        .conv-list {
          list-style: none;
          margin: 0;
          padding: 0;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .conv-row {
          display: flex;
          align-items: center;
          gap: 2px;
          border-radius: 10px;
        }

        .conv-row:hover { background: var(--surface2); }
        .conv-row:hover .conv-row-delete { opacity: 1; }

        .conv-row-main {
          flex: 1;
          min-width: 0;
          text-align: left;
          border: none;
          background: transparent;
          border-radius: 10px;
          padding: 8px 10px;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .conv-row-main.active { background: var(--surface2); }

        .conv-row-name {
          font-size: 13.5px;
          font-weight: 600;
          color: var(--text);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .conv-row-preview {
          font-size: 12px;
          color: var(--text3);
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .conv-row-delete {
          flex-shrink: 0;
          border: none;
          background: transparent;
          color: var(--text3);
          cursor: pointer;
          padding: 6px;
          border-radius: 8px;
          opacity: 0;
          transition: opacity 0.15s, color 0.15s, background 0.15s;
        }
        .conv-row-delete svg { width: 14px; height: 14px; display: block; }
        .conv-row-delete:hover { color: #c1443a; background: rgba(193,68,58,0.1); }
        .conv-row-delete:focus-visible { opacity: 1; }

        /* Versão de página inteira (tela "conversas" no celular): linhas
           maiores, botão de excluir sempre visível — sem hover em toque. */
        .conv-row-full { border: 1px solid var(--border); margin-bottom: 6px; }
        .conv-row-full .conv-row-main { padding: 12px 14px; }
        .conv-row-full .conv-row-name { font-size: 13.5px; }
        .conv-row-full .conv-row-preview { font-size: 12px; }
        .conv-row-full .conv-row-delete { opacity: 1; margin-right: 6px; }

        /* FOOTER */
        .footer {
          text-align: center;
          padding: 18px;
          font-size: 12px;
          color: var(--text3);
          letter-spacing: 0.1em;
          text-transform: uppercase;
          border-top: 1px solid var(--border);
        }

        /* RESPONSIVO */
        @media (max-width: 600px) {
          .main { padding: 20px 12px; }
          .chat-wrap { height: 85vh; border-radius: 16px; }
          .sobre-hero { flex-direction: column; text-align: center; padding: 24px; }
          .sobre-hero img { width: 100px; height: 100px; }
          .bubble { max-width: 85%; }
          .lia-wrap { width: 170px; }
          .lia-img { width: 162px; }
        }

        /* ACESSIBILIDADE — botão flutuante + painel */
        .access-widget {
          position: fixed;
          right: 18px;
          bottom: 18px;
          z-index: 40;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 10px;
        }

        .access-fab {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          background: var(--accent);
          color: #fff;
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 6px 18px rgba(0,0,0,0.28);
          transition: transform 0.15s, opacity 0.15s;
        }
        .access-fab:hover { opacity: 0.9; transform: scale(1.05); }
        .access-fab svg { width: 24px; height: 24px; }

        .access-panel {
          width: 260px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 14px;
          box-shadow: 0 12px 32px rgba(0,0,0,0.25);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .access-panel-title {
          font-size: 13px;
          font-weight: 700;
          color: var(--text);
          margin-bottom: 2px;
        }

        .access-row { display: flex; flex-direction: column; gap: 6px; }
        .access-row-label { font-size: 12.5px; color: var(--text2); font-weight: 500; }

        .access-font-controls {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .access-font-btn {
          width: 30px;
          height: 30px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--surface2);
          color: var(--text);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .access-font-btn svg { width: 15px; height: 15px; }
        .access-font-btn:disabled { opacity: 0.35; cursor: not-allowed; }
        .access-font-value { font-size: 12.5px; color: var(--text2); min-width: 38px; text-align: center; }

        .access-toggle {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 9px 10px;
          border-radius: 10px;
          border: 1px solid var(--border);
          background: var(--surface2);
          color: var(--text);
          font-size: 12.5px;
          font-weight: 500;
          cursor: pointer;
          text-align: left;
          font-family: 'DM Sans', sans-serif;
        }
        .access-toggle svg { width: 16px; height: 16px; flex-shrink: 0; }
        .access-toggle span:nth-child(2) { flex: 1; }
        .access-toggle-state { font-size: 10.5px; opacity: 0.65; flex: none !important; }
        .access-toggle.on { border-color: var(--accent); background: var(--chip-bg); color: var(--accent); }

        .access-panel-hint {
          font-size: 10.5px;
          color: var(--text3);
          line-height: 1.5;
        }

        .act-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          border: none;
          border-radius: 6px;
          background: transparent;
          color: inherit;
          opacity: 0.55;
          cursor: pointer;
        }
        .act-btn:hover { opacity: 1; }
        .act-btn svg { width: 15px; height: 15px; }
        .act-btn.on { opacity: 1; color: var(--accent); }
        .theme-dark .act-btn.on { color: var(--gold); }

        @media (max-width: 600px) {
          .access-widget { right: 12px; bottom: 74px; } /* acima da barra inferior de navegação */
          .access-panel { width: calc(100vw - 24px); max-width: 300px; }
        }
      `}</style>

      <div className={`${isDark ? "theme-dark" : "theme-light"}`}
        style={{ "--font-scale": fontScale } as React.CSSProperties}>
        <div className="page">

          <div className="app-shell">
            <aside className="sidebar" aria-label="Navegação principal">
              <button className="sidebar-brand" onClick={goToAssistant} aria-label="Voltar ao início da LIA">
                <Image src={logoCompleta} alt="LIA" width={216} height={88} priority />
              </button>

              <nav className="sidebar-nav">
                {renderNavItems("sidebar")}
              </nav>

              <div className="sidebar-conversations">
                <p className="sidebar-section-title">Conversas</p>
                {conversationsList.length === 0 ? (
                  <p className="sidebar-empty-hint">Suas conversas por disciplina aparecem aqui.</p>
                ) : (
                  <ul className="conv-list">
                    {conversationsList.map((c) => renderConversationItem(c, "sidebar"))}
                  </ul>
                )}
              </div>

              {userName && (
                <div className="sidebar-user">
                  <div className="user-badge" title={userName} aria-label={`Usuário: ${userName}`}>
                    <UserAvatar picture={userPicture} initials={initials(userName)} />
                    <span className="user-badge-name">{userName}</span>
                  </div>
                </div>
              )}
            </aside>

            <div className="main-col">
              <div className="topbar">
                <button className="topbar-brand" onClick={goToAssistant} aria-label="Voltar ao início da LIA">
                  <Image src={logoCompleta} alt="LIA" width={110} height={45} />
                </button>

                <div className="topbar-center">
                  {courseName && (
                    <div className="course-chip" title={courseName}>
                      <IconBookOpen aria-hidden="true" />
                      <span>{courseName}</span>
                    </div>
                  )}
                </div>

                <div className="topbar-right">
                  <button className="icon-btn" onClick={toggleTheme}
                    title={isDark ? "Ativar tema claro" : "Ativar tema escuro"}
                    aria-label={isDark ? "Ativar tema claro" : "Ativar tema escuro"}>
                    {isDark ? <IconSun /> : <IconMoon />}
                  </button>
                  {userName && (
                    <div className="topbar-user">
                      <div className="user-badge" title={userName} aria-label={`Usuário: ${userName}`}>
                        <UserAvatar picture={userPicture} initials={initials(userName)} />
                        <span className="user-badge-name">{userName}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <main className="main" id="main-content">

                {screen === "intro" && (
                  <section className="intro" aria-label="Tela inicial da LIA">
                    <div className="lia-wrap" aria-hidden="true">
                      <div className="lia-glow" />
                      <Image src="/images/lia-simbolo.png" alt="" width={190} height={130} className="lia-img" priority />
                    </div>
                    <h1 className="intro-title">LIA</h1>
                    <p className="intro-tagline">Learning Intelligence Assistant</p>
                    <p className="intro-desc">
                    {INTRO_DESC}
                    </p>
                    <div className="divider" aria-hidden="true" />
                    <div className="input-row">
                      <div className="input-box" role="group" aria-label="Campo de mensagem">
                        <textarea ref={inputRef} rows={1}
                          placeholder="Digite sua dúvida..."
                          value={input} onChange={(e) => setInput(e.target.value)}
                          onKeyDown={handleKeyDown}
                          aria-label="Digite sua dúvida"
                          aria-multiline="true" />
                        <div className="input-box-footer">
                          {renderVoiceControls(loading)}
                          <button className="send-btn" onClick={() => sendMessage()}
                            disabled={loading} aria-label="Enviar mensagem">
                            <IconSend aria-hidden="true" />
                          </button>
                        </div>
                        {voiceMsg && <p className="voice-msg" role="alert">{voiceMsg}</p>}
                      </div>
                    </div>
                    <div className="suggest" role="group" aria-label="Perguntas sugeridas">
                      <p className="suggest-label">Experimente perguntar:</p>
                      {buildSuggestions().map((sg) => (
                        <button key={sg.text} className="suggest-chip" title={sg.label}
                          disabled={loading || readOnly} onClick={() => sendMessage(sg.text)}>
                          {sg.label}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {screen === "chat" && (
                  <div className="chat-wrap" role="region" aria-label="Chat com a LIA">
                    <div className="chat-head">
                      <Image src="/images/lia-avatar.png" alt="" width={40} height={40} aria-hidden="true" />
                      <div className="chat-head-text">
                        <h2>Olá, {userName || "visitante"}!</h2>
                        <p>Sou a LIA, assistente virtual da Univassouras. Como posso te ajudar?</p>
                      </div>
                      <div className="chat-head-right">
                        <div className="online-dot" aria-hidden="true" title="Online" />
                        <button className="btn-back" onClick={clearChat} aria-label="Voltar ao início">
                          <IconArrowLeft aria-hidden="true" /> Início
                        </button>
                      </div>
                    </div>

                    {readOnly && (
                      <div className="readonly-notice" role="note">
                        <IconEye aria-hidden="true" />
                        <span>
                          Você está vendo o histórico de outra disciplina, só para consulta. Para continuar
                          conversando, acesse a IA pelo link dessa disciplina no AVA.
                        </span>
                        <button className="readonly-back" onClick={backToCurrentConversation}>
                          Voltar pra conversa atual
                        </button>
                      </div>
                    )}

                    {expiresAt && (
                      <div className="retention-notice" role="note">
                        <IconTrash aria-hidden="true" />
                        <span>
                          Esta conversa fica salva por até 150 dias e é apagada automaticamente em{" "}
                          <strong>{formatExpiry(expiresAt)}</strong> para não ocupar espaço desnecessário.
                        </span>
                        <a
                          className="export-btn"
                          href={`/api/conversation/export${viewingCourseId ? `?courseId=${encodeURIComponent(viewingCourseId)}` : ""}`}
                          download
                          title="Baixar esta conversa em PDF"
                        >
                          <IconDownload aria-hidden="true" /> Exportar PDF
                        </a>
                      </div>
                    )}

                    <div className="messages" role="log" aria-label="Histórico de mensagens" aria-live="off">
                      {messages.map((msg, i) => (
                        <div key={i} className={`bubble-row ${msg.role}`}>
                          <div className={`av ${msg.role}`} aria-hidden="true">
                            {msg.role === "assistant"
                              ? <Image src="/images/lia-avatar.png" alt="" width={30} height={30} style={{objectFit:"contain"}} />
                              : <UserAvatar picture={userPicture} initials={initials(userName)} />}
                          </div>
                          <div className={`bubble ${msg.role}`}
                            role="article"
                            aria-label={msg.role === "assistant" ? "Resposta da LIA" : "Sua mensagem"}>
                            {renderMessageContent(msg.content, msg.role === "assistant")}
                            {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                              <p className="msg-source">
                                <span>Material consultado:</span> {msg.sources.join(" · ")}
                              </p>
                            )}
                            {msg.role === "assistant" && msg.artifact && <GeneratedCard artifact={msg.artifact} />}
                            <div className="msg-foot">
                              {msg.role === "assistant" && (
                                <div className="msg-actions">
                                  <button
                                    className="act-btn"
                                    onClick={() => (speakingIndex === i ? stopSpeak() : speak(msg.content, i))}
                                    aria-label={speakingIndex === i ? "Parar leitura em voz alta" : "Ouvir esta resposta"}
                                    title={speakingIndex === i ? "Parar leitura" : "Ouvir esta resposta"}
                                  >
                                    {speakingIndex === i ? <IconVolumeOff /> : <IconVolume />}
                                  </button>
                                  <button
                                    className="act-btn"
                                    onClick={() => copyMessage(msg.content, i)}
                                    aria-label={copiedIndex === i ? "Resposta copiada" : "Copiar esta resposta"}
                                    title={copiedIndex === i ? "Copiado!" : "Copiar resposta"}
                                  >
                                    {copiedIndex === i ? <IconCheck /> : <IconCopy />}
                                  </button>
                                  {msg.ts && !msg.local && !readOnly && (
                                    <>
                                      <button
                                        className={`act-btn ${msg.feedback === "up" ? "on" : ""}`}
                                        onClick={() => rateMessage(i, "up")}
                                        aria-pressed={msg.feedback === "up"}
                                        aria-label="Resposta útil"
                                        title="Resposta útil"
                                      >
                                        <IconThumbUp />
                                      </button>
                                      <button
                                        className={`act-btn ${msg.feedback === "down" ? "on" : ""}`}
                                        onClick={() => rateMessage(i, "down")}
                                        aria-pressed={msg.feedback === "down"}
                                        aria-label="Resposta não ajudou"
                                        title="Resposta não ajudou"
                                      >
                                        <IconThumbDown />
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                              {msg.ts && formatMsgTime(msg.ts) && (
                                <time className="msg-time" dateTime={msg.ts}>{formatMsgTime(msg.ts)}</time>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                      {loading && (
                        <div className="bubble-row assistant" aria-hidden="true">
                          <div className="av assistant">
                            <Image src="/images/lia-avatar.png" alt="" width={30} height={30} style={{objectFit:"contain"}} />
                          </div>
                          {streamText ? (
                            <div className="bubble assistant">
                              {renderMessageContent(streamText, true)}
                              <span className="stream-caret" />
                            </div>
                          ) : (
                            <div className="bubble assistant waiting">
                              <div className="typing-dots"><span/><span/><span/></div>
                              <p className="wait-title">
                                {waitPhase === "reading"
                                  ? "A LIA está lendo os materiais…"
                                  : waitPhase === "thinking"
                                  ? "A LIA está elaborando a resposta…"
                                  : "A LIA está preparando a resposta…"}
                              </p>
                              <p className="wait-hint">
                                {waitSecs < 75
                                  ? "Isso pode levar até 1 minuto."
                                  : "Está demorando mais que o normal, mas a LIA continua trabalhando."}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                      {loading && (
                        <button className="stop-btn" onClick={stopGenerating}>
                          <IconStop aria-hidden="true" /> Parar resposta
                        </button>
                      )}
                      <div ref={bottomRef} />
                    </div>

                    <div className="chat-input-area">
                      <div className="input-box">
                        <textarea ref={inputRef} rows={1}
                          placeholder={readOnly ? "Modo leitura — volte pra disciplina atual pra conversar" : "Digite sua dúvida..."}
                          value={input} onChange={(e) => setInput(e.target.value)}
                          onKeyDown={handleKeyDown}
                          disabled={readOnly}
                          aria-label="Digite sua mensagem"
                          aria-multiline="true" />
                        <div className="input-box-footer">
                          {renderVoiceControls(loading || readOnly)}
                          <button className="send-btn" onClick={() => sendMessage()}
                            disabled={loading || readOnly} aria-label="Enviar mensagem">
                            <IconSend aria-hidden="true" />
                          </button>
                        </div>
                        {voiceMsg && <p className="voice-msg" role="alert">{voiceMsg}</p>}
                      </div>
                    </div>
                  </div>
                )}

                {screen === "sobre" && (
                  <article className="sobre" aria-label="Sobre a LIA">
                    <div className="sobre-hero">
                      <Image src="/images/lia-simbolo.png" alt="Logo da LIA" width={150} height={102} />
                      <div className="sobre-hero-text">
                        <h2>LIA</h2>
                        <span className="gold">Learning Intelligence Assistant</span>
                        <span className="desc">
                          {SOBRE_DESC}
                        </span>
                      </div>
                    </div>

                    <div className="sobre-cards">
                      {SOBRE_CARDS.map((card) => (
                        <div key={card.title} className="sobre-card">
                          <div className="sobre-card-icon" aria-hidden="true"><card.Icon /></div>
                          <h3>{card.title}</h3>
                          <p>{card.text}</p>
                        </div>
                      ))}
                    </div>

                    <div className="aviso" role="note" aria-label="Aviso importante">
                      <IconAlert aria-hidden="true" />
                      <span>Sou uma Inteligência Artificial e <strong>posso cometer erros</strong>. Para situações críticas ou que exijam confirmação oficial, entre em contato com a CGED: <strong>{CONTACT.phone}</strong> ou <strong>{CONTACT.email}</strong>.</span>
                    </div>
                  </article>
                )}

                {screen === "materiais" && (
                  <section className="sobre" aria-label="Materiais da disciplina">
                    <header className="materiais-header">
                      <h2>Materiais da disciplina</h2>
                      <p>Tudo que o professor já disponibilizou pra IA usar nas respostas.</p>
                    </header>

                    {materials.some((m) => m.hasFile && m.studentCanDownload) && (
                      <a className="export-btn zip-btn" href="/api/documents/zip" download>
                        <IconDownload aria-hidden="true" /> Baixar todos os liberados (.zip)
                      </a>
                    )}
                    {materialMsg && <p role="alert" style={{ fontSize: 13, color: "#b3261e", marginBottom: 8 }}>{materialMsg}</p>}
                    {loadingMaterials ? (
                      <p style={{ fontSize: 14, color: "var(--text2)" }}>Carregando...</p>
                    ) : visibleMaterials.length === 0 ? (
                      <div className="aviso" role="note">
                        <IconInboxEmpty aria-hidden="true" />
                        <span>Nenhum material foi adicionado nesta disciplina ainda.</span>
                      </div>
                    ) : (
                      <ul className="material-list">
                        {visibleMaterials.map((m) => {
                          const type = MATERIAL_TYPE[m.fileType];
                          return (
                            <li key={m.id} className="sobre-card material-item">
                              <span className="material-icon" aria-hidden="true" style={{ background: type?.color || "#888" }}>
                                {type ? <type.Icon /> : <IconFile />}
                              </span>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                {isInstructor ? (
                                  <RenameableName
                                    documentId={m.id}
                                    fileName={m.fileName}
                                    nameClassName="material-name"
                                    onRenamed={(newName) =>
                                      setMaterials((prev) => prev.map((x) => (x.id === m.id ? { ...x, fileName: newName } : x)))
                                    }
                                  />
                                ) : (
                                  <p className="material-name">{m.fileName}</p>
                                )}
                                <p className="material-date">
                                  adicionado em {new Date(m.uploadedAt).toLocaleDateString("pt-BR")}
                                </p>
                                {isInstructor && m.status === "PROCESSING" && (
                                  <p className="material-date"><strong>Processando…</strong> a LIA ainda não usa este material.</p>
                                )}
                                {isInstructor && m.status === "FAILED" && (
                                  <p className="material-date"><strong>Falhou.</strong> Remova na aba Conteúdos e envie de novo.</p>
                                )}
                                {isInstructor && (
                                  m.hasFile ? (
                                    <label className="material-switch">
                                      <button
                                        type="button"
                                        role="switch"
                                        aria-checked={Boolean(m.studentCanDownload)}
                                        className={`switch ${m.studentCanDownload ? "on" : ""}`}
                                        onClick={() => toggleStudentAccess(m.id, !m.studentCanDownload)}
                                      ><span /></button>
                                      Aluno pode abrir e baixar o material
                                    </label>
                                  ) : (
                                    <p className="material-date">
                                      Enviado antes dessa função — reenvie o arquivo na aba Conteúdos para poder liberá-lo ao aluno.
                                    </p>
                                  )
                                )}
                              </div>
                              {m.hasFile && (isInstructor || m.studentCanDownload) && (
                                <div className="material-actions">
                                  {["pdf", "jpg", "jpeg", "png"].includes(m.fileType) && (
                                    <a href={`/api/documents/file?documentId=${m.id}`} target="_blank" rel="noopener noreferrer" className="material-btn">Abrir</a>
                                  )}
                                  <a href={`/api/documents/file?documentId=${m.id}&download=1`} className="material-btn">Baixar</a>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                )}

                {screen === "conversas" && (
                  <section className="sobre" aria-label="Minhas conversas">
                    <header className="materiais-header">
                      <h2>Conversas</h2>
                      <p>
                        Uma conversa por disciplina que você já acessou. Você só pode continuar conversando na
                        disciplina aberta agora pelo link do AVA — as outras ficam disponíveis só pra consulta.
                      </p>
                    </header>

                    {conversationsList.length === 0 ? (
                      <div className="aviso" role="note">
                        <IconHistory aria-hidden="true" />
                        <span>Nenhuma conversa encontrada ainda.</span>
                      </div>
                    ) : (
                      <ul className="conv-list">
                        {conversationsList.map((c) => renderConversationItem(c, "full"))}
                      </ul>
                    )}
                  </section>
                )}
              </main>

              <footer className="footer">
                <span>Coordenação Geral de Ensino Digital — Universidade de Vassouras</span>
              </footer>
            </div>
          </div>

          <nav className="mobile-tabbar" aria-label="Navegação principal">
            {renderNavItems("mobile")}
          </nav>
        </div>

        <div className="access-widget">
          {showAccessPanel && (
            <div className="access-panel" role="dialog" aria-label="Opções de acessibilidade">
              <p className="access-panel-title">Acessibilidade</p>

              <div className="access-row">
                <span className="access-row-label">Tamanho do texto</span>
                <div className="access-font-controls">
                  <button className="access-font-btn" onClick={() => setFontScale((s) => Math.max(1, +(s - 0.2).toFixed(1)))}
                    aria-label="Diminuir tamanho do texto" disabled={fontScale <= 1}>
                    <IconMinus />
                  </button>
                  <span className="access-font-value" aria-live="polite">{Math.round(fontScale * 100)}%</span>
                  <button className="access-font-btn" onClick={() => setFontScale((s) => Math.min(1.4, +(s + 0.2).toFixed(1)))}
                    aria-label="Aumentar tamanho do texto" disabled={fontScale >= 1.4}>
                    <IconPlus />
                  </button>
                </div>
              </div>

              <button className={`access-toggle ${narrationEnabled ? "on" : ""}`}
                onClick={() => setNarrationEnabled((v) => !v)}
                aria-pressed={narrationEnabled}>
                <IconVolume />
                <span>Ler respostas em voz alta</span>
                <span className="access-toggle-state">{narrationEnabled ? "Ativado" : "Desativado"}</span>
              </button>

              <button className={`access-toggle ${vlibrasEnabled ? "on" : ""}`}
                onClick={() => setVlibrasEnabled((v) => !v)}
                aria-pressed={vlibrasEnabled}>
                <IconHand />
                <span>Libras (VLibras)</span>
                <span className="access-toggle-state">{vlibrasEnabled ? "Ativado" : "Desativado"}</span>
              </button>

              <p className="access-panel-hint">
                A tradução em Libras é feita pelo VLibras, ferramenta pública gratuita do Governo Federal.
                Suas escolhas ficam salvas na sua conta e valem em qualquer aparelho.
              </p>
            </div>
          )}

          <button
            className="access-fab"
            onClick={() => setShowAccessPanel((v) => !v)}
            aria-expanded={showAccessPanel}
            aria-label={showAccessPanel ? "Fechar opções de acessibilidade" : "Abrir opções de acessibilidade"}
          >
            <IconAccessibility />
          </button>
        </div>
      </div>

    </>
  );
}