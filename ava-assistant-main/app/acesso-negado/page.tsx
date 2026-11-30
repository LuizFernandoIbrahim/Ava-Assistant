"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { readStoredTheme, type Theme } from "../../lib/theme";

const STYLES = `
  .neg-app {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--n-bg);
    color: var(--n-text);
    font-family: 'DM Sans', Arial, sans-serif;
    transition: background 0.3s, color 0.3s;
  }
  .neg-app.theme-dark {
    --n-bg:      #0d0d0d;
    --n-surface: #151515;
    --n-border:  #252525;
    --n-text:    #e8e8e8;
    --n-text2:   #888;
  }
  .neg-app.theme-light {
    --n-bg:      #f4f4f4;
    --n-surface: #ffffff;
    --n-border:  #e0e0e0;
    --n-text:    #111111;
    --n-text2:   #555555;
  }

  .neg-main {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 32px 20px;
  }

  .neg-card {
    width: 100%;
    max-width: 460px;
    background: var(--n-surface);
    border: 1px solid var(--n-border);
    border-radius: 20px;
    padding: 40px 32px;
    text-align: center;
  }

  .neg-logo { height: 34px; width: auto; object-fit: contain; }

  .neg-mark {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    background: rgba(108,29,32,0.1);
    color: #6C1D20;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 26px auto 16px;
  }
  .theme-dark .neg-mark { background: rgba(196,149,58,0.12); color: #C4953A; }
  .neg-mark svg { width: 24px; height: 24px; }

  .neg-card h1 {
    font-family: 'Bebas Neue', sans-serif;
    font-size: 30px;
    font-weight: 400;
    letter-spacing: 0.06em;
    margin: 0 0 10px;
    color: var(--n-text);
  }

  .neg-card p {
    font-size: 15px;
    line-height: 1.7;
    color: var(--n-text2);
    margin: 0;
  }

  .neg-steps {
    list-style: none;
    margin: 22px 0 0;
    padding: 18px 0 0;
    border-top: 1px solid var(--n-border);
    text-align: left;
    display: grid;
    gap: 10px;
  }
  .neg-steps li {
    display: flex;
    gap: 10px;
    font-size: 14px;
    line-height: 1.6;
    color: var(--n-text2);
  }
  .neg-steps span {
    flex-shrink: 0;
    width: 20px; height: 20px;
    border-radius: 50%;
    background: rgba(108,29,32,0.1);
    color: #6C1D20;
    font-size: 11px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-top: 1px;
  }
  .theme-dark .neg-steps span { background: rgba(196,149,58,0.12); color: #C4953A; }

  .neg-footer {
    text-align: center;
    padding: 18px;
    font-size: 12px;
    color: var(--n-text2);
    opacity: 0.7;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    border-top: 1px solid var(--n-border);
  }

  @media (max-width: 520px) {
    .neg-card { padding: 32px 22px; }
  }
`;

export default function AcessoNegadoPage() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const saved = readStoredTheme();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setTheme(saved);
  }, []);

  const logo = theme === "dark" ? "/images/lia-completa-dark.png" : "/images/lia-completa-light.png";

  return (
    <div className={`neg-app ${theme === "dark" ? "theme-dark" : "theme-light"}`}>
      <style>{STYLES}</style>

      <main className="neg-main">
        <div className="neg-card">
          <Image src={logo} alt="LIA" width={216} height={88} className="neg-logo" priority />

          <div className="neg-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
              strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="10.5" width="16" height="10.5" rx="2" />
              <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
            </svg>
          </div>

          <h1>Abra pelo AVA</h1>
          <p>
            A LIA precisa saber de qual disciplina você veio para responder com o material certo. Essa
            informação chega junto com o link da atividade no AVA.
          </p>

          <ol className="neg-steps">
            <li><span>1</span> Volte para o Moodle e entre na sua disciplina.</li>
            <li><span>2</span> Abra a atividade da LIA na página da disciplina.</li>
            <li><span>3</span> Se o problema continuar, fale com a CGED pelo suporte.cged@univassouras.edu.br.</li>
          </ol>
        </div>
      </main>

      <footer className="neg-footer">
        <span>Coordenação Geral de Ensino Digital — Universidade de Vassouras</span>
      </footer>
    </div>
  );
}
