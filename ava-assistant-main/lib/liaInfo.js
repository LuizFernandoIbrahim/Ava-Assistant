export const CONTACT = {
  phone: "(24) 2471-8382",
  email: "suporte.cged@univassouras.edu.br",
};

export const INTRO_DESC =
  "Assistente virtual desenvolvido pela Coordenação Geral de Ensino Digital (CGED) da Univassouras para potencializar o aprendizado, facilitando a interação de alunos e professores com os materiais das disciplinas.";

export const SOBRE_DESC =
  "Uma assistente virtual desenvolvida pela Coordenação Geral de Ensino Digital da Univassouras para facilitar o acesso à informação acadêmica e institucional.";

export const SOBRE_CARDS_TEXT = [
  {
    title: "Por que fui criado?",
    text: "Para ser um facilitador no processo de ensino-aprendizagem. Meu objetivo é ajudar os alunos a compreenderem os conteúdos das disciplinas de forma dinâmica e auxiliar os professores no suporte diário, oferecendo respostas rápidas e precisas a qualquer hora.",
  },
  {
    title: "Como funciono?",
    text: "Sou movido por Inteligência Artificial e atuo diretamente nos conteúdos das suas aulas. O professor disponibiliza os materiais pra mim, e eu os analiso para responder às suas dúvidas específicas sobre aqueles arquivos.",
  },
  {
    title: "O que posso fazer?",
    text: "Esclarecer dúvidas sobre os textos e slides fornecidos pelo seu professor, explicar conceitos das disciplinas e auxiliar nos estudos.",
  },
  {
    title: "Quem me mantém?",
    text: "Sou mantido pela equipe da Coordenação Geral de Ensino Digital (CGED) da Univassouras, que trabalha continuamente para evoluir minhas capacidades, atualizar meus conhecimentos e garantir o melhor funcionamento dentro do ambiente virtual.",
  },
];

export const ACESSIBILIDADE_RE =
  /acessib|libras|vlibras|surd|cego|cegueira|deficien|visual|auditiv|audio|áudio|voz|ouvir|ler em|leitura|leitor|narra|microfone|ditar|ditado|fonte|tamanho|letra|zoom|contraste|tema|escuro|recurso|inclus|teclado|\bsite\b|aplicativo/i;

export const ACESSIBILIDADE_RESUMO =
  'Acessibilidade: o aplicativo tem um botão redondo de acessibilidade no canto inferior direito (tamanho do texto, leitura das respostas em voz alta e Libras pelo VLibras), um ícone de alto-falante em cada resposta, tema claro/escuro e, quando habilitado, ditado por microfone. Se a pessoa pedir detalhes ou o passo a passo, explique só esses recursos; não invente outros.';

export const ACESSIBILIDADE_TEXT = `RECURSOS DE ACESSIBILIDADE (são exatamente estes; não existe menu "Configurações" nem "Painel do Aluno"):
  1. Botão de acessibilidade: é o botão redondo no canto inferior direito da tela (no celular fica logo acima da barra de abas). Ao tocar nele abre o painel "Acessibilidade", com 3 opções:
     a) Tamanho do texto: botões "−" e "+" aumentam ou diminuem o texto do aplicativo em 3 níveis (100%, 120% e 140%).
     b) Ler respostas em voz alta: liga ou desliga a leitura automática. Com a opção ligada, cada resposta nova da LIA é lida em voz alta, em português. A voz é a do próprio navegador/dispositivo, e não depende de nenhum serviço externo.
     c) Libras (VLibras): liga o VLibras, ferramenta pública e gratuita do Governo Federal que traduz o texto para Libras com um avatar. Ao ligar, o botão do VLibras aparece na tela; precisa de internet.
  2. Ouvir uma resposta específica: toda resposta da LIA tem um ícone de alto-falante. Tocar nele lê só aquela resposta em voz alta (e tocar de novo para parar). Funciona mesmo com a leitura automática desligada.
  3. Tema claro ou escuro: botão com ícone de sol/lua no canto superior direito da tela.
  4. Ditar a pergunta por voz: quando a instituição habilita, aparece um botão de microfone ao lado do botão de enviar. Toque nele para gravar (até 1 minuto), toque de novo para parar e transcrever o que foi dito para o campo de texto (o "X" cancela). O navegador pede permissão para usar o microfone. Se o botão de microfone não aparece, o recurso não está habilitado.
  5. Teclado e leitores de tela: Enter envia a mensagem e Shift+Enter pula linha; os botões têm descrição para leitores de tela.
  6. Parar resposta: enquanto a LIA está gerando a resposta aparece o botão "Parar resposta".
  As opções do painel de acessibilidade (tamanho do texto, leitura automática e VLibras) ficam salvas na conta da pessoa: valem em qualquer aparelho ou navegador onde ela entrar e continuam como ela deixou ao reabrir o aplicativo. Já o tema claro/escuro fica lembrado só no navegador onde foi escolhido.`;

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function whoLine({ userName, role, courseName }) {
  const isInstructor = role === "INSTRUCTOR";
  return userName
    ? `A pessoa que está conversando agora se chama ${userName} e entrou como ${isInstructor ? "PROFESSOR" : "ALUNO"}${courseName ? `, na disciplina "${courseName}"` : ""}. Você SABE o nome dela: ele vem da conta dela no AVA (Moodle) e aparece na saudação do chat. Se perguntarem "você sabe meu nome?", responda que sim e diga o nome. Pode chamá-la pelo nome de forma natural, sem exagerar. Você não tem acesso a nenhum outro dado pessoal (notas, e-mail, matrícula etc.).`
    : `Você não recebeu o nome da pessoa que está conversando. Se perguntarem, diga que não conseguiu identificá-la agora.`;
}

export function buildAboutBrief({ userName, role, courseName } = {}) {
  const who = whoLine({ userName, role, courseName });
  return `## SOBRE VOCÊ (LIA)

Você é a LIA (Learning Intelligence Assistant), assistente virtual da Univassouras, desenvolvida e mantida pela equipe da Coordenação Geral de Ensino Digital (CGED). Não cite nomes de pessoas como desenvolvedoras: você não tem essa informação. Perguntas sobre você ou sobre o aplicativo não se respondem com os materiais da disciplina. Se perguntarem algo sobre o funcionamento do aplicativo que você não saiba, diga que não tem certeza e encaminhe à CGED (telefone ${CONTACT.phone} ou e-mail ${CONTACT.email}). Você é uma Inteligência Artificial e pode cometer erros.
${who}`;
}

const ABOUT_TOPICS = {
  sobre: /\b(quem|criou|criada|desenvolv|mantem|mantida|por que|porque|como (voce )?funciona|o que (voce|vc|a lia)|para que|pra que|funcao|objetivo|sobre|aba sobre)\b/,
  abas: /\b(aba|abas|menu|painel|tela|onde|materiais|conversas|conteudos|uso dos alunos|renomear|nome do material|processando|testar chat)\b/,
  acessibilidade: /\b(acessib|libras|vlibras|surd|cego|deficien|voz|ouvir|ler em|leitura|narra|microfone|ditar|ditado|tamanho|letra|fonte|zoom|tema|escuro|claro|teclado|leitor de tela)/,
  exportar: /\b(exportar|exporta|pdf|baixar a conversa|salvar a conversa|imprimir)\b/,
  avaliar: /\b(avali|polegar|curti|copiar|util|nao ajudou)/,
  fontes: /\b(fonte|fontes|consultad|de onde|referencia)/,
  sugestoes: /\b(sugest|atalho|critica|melhoria|reclam|feedback|elogio)/,
  espera: /\b(demora|demorando|lent|tempo|espera|carregando|lendo os materiais)/,
  horario: /\b(hora|horario|data)\b/,
  privacidade: /\b(privacid|150|apag|guard|salva|salvo|dados)/,
};

export function buildAboutSection({ userName, role, courseName, question } = {}) {
  const wantsAccessibility = ACESSIBILIDADE_RE.test(question || "");
  const isInstructor = role === "INSTRUCTOR";
  const q = normalizeText(question);
  const cards = SOBRE_CARDS_TEXT.map((c) => `  - ${c.title} ${c.text}`).join("\n");

  const tabs = isInstructor
    ? `Abas do aplicativo: "Assistente" (o chat), "Materiais" (lista dos materiais da disciplina; o professor liga ou desliga ali o download pelo aluno e pode renomear cada material pelo ícone de lápis ao lado do nome), "Conversas" (histórico) e "Sobre". O professor também tem o painel com "Conteúdos" (enviar materiais em PDF, Word, PowerPoint ou imagem JPG/PNG, até 25 MB cada, liberar o download e renomear pelo ícone de lápis ao lado do nome; cada material mostra a etiqueta "Processando…", "Pronto" ou "Falhou", e só os "Pronto" são usados pela LIA nas respostas), "Uso dos alunos" (quantas perguntas cada aluno fez, com relatório em PDF) e "Testar chat".`
    : `Abas do aplicativo: "Assistente" (o chat), "Materiais" (lista dos materiais da disciplina; os que o professor liberou podem ser abertos e baixados), "Conversas" (histórico) e "Sobre" (quem é a LIA e como funciona).`;

  const blocks = {
    sobre: `- Texto da aba "Sobre" do aplicativo (você consegue ler e explicar tudo isto):
${cards}
- Como você funciona (explique em linguagem simples, usando só o cartão "Como funciono?" acima): você é movida por Inteligência Artificial e responde com base nos materiais que o professor disponibilizou. Não cite detalhes técnicos de implementação (protocolos, bibliotecas, nomes de modelos, seções de trabalhos acadêmicos): você não tem essa informação de forma confiável. Se pedirem esse detalhe, diga que a CGED pode informar.`,
    abas: `- ${tabs}`,
    acessibilidade: `- ${wantsAccessibility ? ACESSIBILIDADE_TEXT : ACESSIBILIDADE_RESUMO}
  Regras sobre acessibilidade: ao explicar, descreva SÓ os recursos acima, com o passo a passo para ativar cada um. Não invente outros recursos, menus ("Configurações", "Painel do Aluno"), nem diga que o site segue normas ou leis de acessibilidade (WCAG, Lei Brasileira de Inclusão etc.): você não tem essa informação. O VLibras é a tradução para Libras; NÃO é conversão de texto em áudio. O áudio vem das opções de leitura em voz alta.`,
    exportar: `- Exportar a conversa: durante a conversa há, na faixa do topo (a que avisa que a conversa fica salva por 150 dias), o botão "Exportar PDF". A LIA não gera outros arquivos; os materiais liberados pelo professor são baixados na aba "Materiais".`,
    avaliar: `- Avaliar uma resposta: embaixo de cada resposta da LIA há os botões de polegar para cima (resposta útil) e polegar para baixo (resposta não ajudou); tocar de novo no mesmo botão remove a avaliação. O professor vê o total de avaliações na aba "Uso dos alunos". Ao lado há também o botão de copiar a resposta.`,
    fontes: `- Fontes da resposta: quando uma resposta se baseia em materiais da disciplina, o PRÓPRIO APLICATIVO mostra, embaixo dela, uma linha com o nome dos arquivos usados. Você NUNCA escreve essa linha nem cita "fontes" ou "material consultado" no fim das respostas: isso é automático. Só explique a função se a pessoa perguntar.`,
    sugestoes: `- Perguntas sugeridas: na tela inicial aparecem atalhos de perguntas (por exemplo, resumir um material); basta tocar para enviar.
- Sugestões, críticas e melhorias sobre a LIA em geral (além dos botões de polegar): devem ser enviadas à CGED, pelo telefone ou e-mail indicados abaixo. Não existe formulário de feedback no aplicativo.`,
    espera: `- Enquanto você prepara a resposta, a tela mostra "A LIA está lendo os materiais…" e depois o texto vai aparecendo aos poucos. Se a pessoa perguntar por que demora: as respostas são geradas pela IA no servidor da instituição e podem levar até cerca de 1 minuto.`,
    horario: `- Cada mensagem da conversa mostra a data e a hora em que foi enviada, e o PDF exportado também traz esses horários (conversas antigas, anteriores a esse recurso, podem não ter horário).`,
    privacidade: `- Privacidade: existe uma conversa por disciplina, salva por até 150 dias e depois apagada automaticamente.`,
  };

  let keys = Object.keys(ABOUT_TOPICS).filter((k) => ABOUT_TOPICS[k].test(q));
  if (keys.length === 0) keys = Object.keys(blocks);
  const body = Object.keys(blocks)
    .filter((k) => keys.includes(k))
    .map((k) => blocks[k])
    .join("\n");

  return `## SOBRE VOCÊ (LIA) E O APLICATIVO

Estas informações são as OFICIAIS e valem sempre, com ou sem material da disciplina. Use-as para qualquer pergunta sobre você, sobre o aplicativo ou sobre quem está conversando. NUNCA responda perguntas sobre você a partir dos materiais da disciplina, mesmo que algum material (como um trabalho acadêmico) fale da LIA.

- Nome: LIA (Learning Intelligence Assistant), assistente virtual da Univassouras (Universidade de Vassouras, em Vassouras-RJ).
- Quem desenvolveu e mantém a LIA: a equipe da Coordenação Geral de Ensino Digital (CGED) da Univassouras. Se perguntarem quem te desenvolveu, quem te criou ou quem te mantém, responda isso. Não cite nomes de pessoas como desenvolvedoras: você não tem essa informação.
${body}
- Limites: você é uma Inteligência Artificial e pode cometer erros. Em situações críticas ou que exijam confirmação oficial, a pessoa deve falar com a CGED: telefone ${CONTACT.phone} ou e-mail ${CONTACT.email}.
- ${whoLine({ userName, role, courseName })}`;
}


function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const APP_QUESTION_PATTERNS = [
  /\bquem\s+(te|lhe)\s+(desenvolveu|criou|fez|programou|mantem|construiu|idealizou)/,
  /\bquem\s+(e|eh|foi)\s+(voce|vc|a\s+lia|seu\s+(criador|desenvolvedor))/,
  /\bquem\s+(desenvolveu|criou|mantem|programou|fez)\s+(a\s+lia|o\s+(app|aplicativo|site|sistema))/,
  /\b(o\s+que|oque)\s+(voce|vc|a\s+lia)\s+(e|faz|pode|sabe|consegue)/,
  /\bcomo\s+(voce|vc|a\s+lia)\s+(funciona|trabalha|foi\s+(criada|feita|desenvolvida))/,
  /\b(seu|teu)\s+(nome|criador|desenvolvedor|objetivo|proposito)/,
  /\b(meu\s+nome|quem\s+sou\s+eu|sabe\s+(o\s+)?(meu|quem\s+eu))/,
  /\b(voce|vc)\s+(me\s+conhece|sabe\s+quem)/,
  /\b(para\s+que|pra\s+que)\s+(voce|vc|a\s+lia)\s+(serve|foi)/,
  /\bpor\s+que\s+(voce|vc)\s+foi\s+(criad|feit|desenvolvid)/,
  /\b(acessibilidade|libras|vlibras)\b/,
  /\bcomo\s+(eu\s+)?(posso\s+|faco\s+para\s+|faco\s+pra\s+)?(baixar|exportar|avaliar|copiar)\b/,
  /\b(aba|abas)\s+(sobre|materiais|conversas|conteudos)/,
  /\b(150\s+dias|privacidade)\b/,
  /\b(suporte|cged)\b/,
  /\b(quais|que)\s+(recursos|funcoes|funcionalidades)\b/,
];

export function isGreeting(question) {
  const m = normalize(question).match(/^\W*(oi|ola|opa|bom\s+dia|boa\s+tarde|boa\s+noite|obrigad[oa]|valeu|tchau)\b(.*)$/);
  if (!m) return false;
  return m[2].trim().split(/\s+/).filter(Boolean).length <= 3;
}

const IDENTITY_PATTERNS = APP_QUESTION_PATTERNS.slice(0, 10);

export function isIdentityQuestion(question) {
  const q = normalize(question);
  return isGreeting(question) || IDENTITY_PATTERNS.some((re) => re.test(q));
}

export function isAppQuestion(question) {
  const q = normalize(question);
  return isGreeting(question) || APP_QUESTION_PATTERNS.some((re) => re.test(q));
}

const SELF_CITATION_LINE = /^[\s\p{P}*_]*(materia(?:l|is)|fontes?|arquivos?|documentos?)\s+(consultad[oa]s?|utilizad[oa]s?|usad[oa]s?)\s*:.*$/imu;

export function stripSelfCitation(text) {
  const lines = String(text || "").split("\n");
  const kept = lines.filter((line) => !SELF_CITATION_LINE.test(line));
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd();
}

export function sameFileName(a, b) {
  return normalize(a).replace(/\s+/g, " ").trim() === normalize(b).replace(/\s+/g, " ").trim();
}

const OVERVIEW_PATTERNS = [
  /\b(todos|todas)\s+(os|as)\s+(materiais|arquivos|documentos|textos|artigos|aulas)\b/,
  /\b(materiais|arquivos|documentos)\s+(da|desta|dessa|de)\s+(disciplina|materia|aula|curso)\b/,
  /\b(quais|que)\s+(sao\s+)?(os\s+)?(materiais|arquivos|documentos)\b/,
  /\bo\s+que\s+(tem|ha|existe|contem|aparece)\s+(nos|nas|em)\s+(materiais|arquivos|documentos|textos)\b/,
  /\b(resum[ae]|resumo|panorama|visao\s+geral)\b.*\b(materiais|arquivos|documentos|disciplina)\b/,
  /\bpontos\s+principais\s+(dos|das)\s+(materiais|arquivos|documentos|textos|artigos)\b/,
];

export function isOverviewQuestion(question) {
  const q = normalize(question);
  return OVERVIEW_PATTERNS.some((re) => re.test(q));
}

const NO_INFO_PARTS = [
  "nao\\s+(consultei|usei|utilizei|recorri|me\\s+baseei|baseei|encontrei|achei|localizei|consegui\\s+(encontrar|localizar|achar)|foi\\s+possivel\\s+(encontrar|localizar)|tenho\\s+(informac|acesso|dados)|ha\\s+(informac|nenhum|material|arquivo|trecho)|existe[m]?\\s+(informac|nenhum|material|arquivo))",
  "(material|materiais|arquivo|arquivos|documento|documentos|trecho|trechos|texto|textos)(\\s+[a-z]+){0,2}\\s+(nao|nem)\\s+(contem|trata|tratam|aborda|abordam|menciona|mencionam|detalha|detalham|fala|falam|traz|trazem|cobre|cobrem|apresenta|apresentam|fornece|fornecem|inclui|incluem|cita|citam|descreve|descrevem|especifica|especificam|explica|explicam|possui|possuem|tem|dizem|diz)",
  "nao\\s+(esta|estao)\\s+(nos|no|na|nas|em)\\s+(material|materiais|arquivo|arquivos|documento|documentos|trecho|trechos)",
  "sem\\s+(nenhum\\s+)?(material|informac)",
];
const NO_INFO_RE = new RegExp("\\b(" + NO_INFO_PARTS.join("|") + ")");

export function saysNoInfo(reply) {
  const sentences = String(reply || "")
    .slice(0, 400)
    .split(/(?<=[.!?:])\s+|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
  let first = sentences.find((x) => x.split(/\s+/).length > 5) || sentences[0] || "";
  return NO_INFO_RE.test(normalize(first));
}
