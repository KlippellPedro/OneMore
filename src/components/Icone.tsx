import type { ReactNode } from 'react'

/**
 * Icones de traco, desenhados na mesma grade 24x24 e sempre em currentColor.
 * Emoji muda de desenho em cada sistema, vem colorido de fabrica e briga com
 * a paleta do app - aqui a cor e o peso do traco sao nossos.
 */
const ICONES: Record<string, ReactNode> = {
  /* -------- acoes e estado -------- */
  check: <path d="M20 6.5 9.2 17.3 4 12.1" />,
  x: <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />,
  mais: <path d="M12 5v14M5 12h14" />,
  alerta: <><path d="M12 3.2 2.3 20.3h19.4z" /><path d="M12 9.5v4.3M12 17.1h.01" /></>,
  'chevron-cima': <path d="M6 14.5 12 8.5l6 6" />,
  'chevron-baixo': <path d="M6 9.5 12 15.5l6-6" />,
  // duas setas opostas: "isto no lugar daquilo"
  trocar: <>
    <path d="M4.5 8.5h14M15 4.8l3.7 3.7-3.7 3.7" />
    <path d="M19.5 15.5h-14M9 11.8l-3.7 3.7L9 19.2" />
  </>,
  arrastar: <>
    <circle cx="9" cy="6" r="1.3" /><circle cx="15" cy="6" r="1.3" />
    <circle cx="9" cy="12" r="1.3" /><circle cx="15" cy="12" r="1.3" />
    <circle cx="9" cy="18" r="1.3" /><circle cx="15" cy="18" r="1.3" />
  </>,
  lixeira: <>
    <path d="M4.5 6.6h15" />
    <path d="M9.6 6.6V4.9a1.4 1.4 0 0 1 1.4-1.4h2a1.4 1.4 0 0 1 1.4 1.4v1.7" />
    <path d="M6.6 6.6 7.5 19a1.6 1.6 0 0 0 1.6 1.5h5.8a1.6 1.6 0 0 0 1.6-1.5l.9-12.4" />
    <path d="M10.6 10.2v6.4M13.4 10.2v6.4" />
  </>,
  lapis: <>
    <path d="M4 20h4.2l9.6-9.6a2.1 2.1 0 0 0 0-3l-1.2-1.2a2.1 2.1 0 0 0-3 0L4 15.8z" />
    <path d="M14.4 7.6l2.9 2.9" />
  </>,
  copiar: <>
    <rect x="8.6" y="8.6" width="11.4" height="11.4" rx="2.2" />
    <path d="M15.4 8.6V6.4a2.2 2.2 0 0 0-2.2-2.2H6.4a2.2 2.2 0 0 0-2.2 2.2v6.8a2.2 2.2 0 0 0 2.2 2.2h2.2" />
  </>,
  'link-externo': <>
    <path d="M14 3.8h6.2V10" /><path d="M20.2 3.8 10.5 13.5" />
    <path d="M18 14v5.7a1.5 1.5 0 0 1-1.5 1.5H5.3a1.5 1.5 0 0 1-1.5-1.5V8.5A1.5 1.5 0 0 1 5.3 7H11" />
  </>,
  relogio: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  // tres pontos ligados: o "mandar pra alguem" de todo celular
  compartilhar: <>
    <circle cx="17.5" cy="5.5" r="2.4" /><circle cx="6.5" cy="12" r="2.4" /><circle cx="17.5" cy="18.5" r="2.4" />
    <path d="m8.6 10.8 6.8-4M8.6 13.2l6.8 4" />
  </>,

  'chevron-direita': <path d="M9.5 6 15.5 12l-6 6" />,
  'mais-vertical': <>
    <circle cx="12" cy="5.4" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="12" cy="18.6" r="1.3" />
  </>,
  info: <><circle cx="12" cy="12" r="8.6" /><path d="M12 11v5.2M12 7.8h.01" /></>,
  exportar: <>
    <path d="M12 15V3.8M7.8 8 12 3.8 16.2 8" />
    <path d="M4.5 14.5v3.8a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3.8" />
  </>,
  importar: <>
    <path d="M12 3.8V15M7.8 10.8 12 15l4.2-4.2" />
    <path d="M4.5 14.5v3.8a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3.8" />
  </>,
  link: <>
    <path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1" />
    <path d="M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1" />
  </>,
  olho: <>
    <path d="M2.4 12S6 5.4 12 5.4 21.6 12 21.6 12 18 18.6 12 18.6 2.4 12 2.4 12z" />
    <circle cx="12" cy="12" r="3" />
  </>,
  'olho-fechado': <>
    <path d="M3.5 3.5l17 17" />
    <path d="M9.9 5.6A9.4 9.4 0 0 1 12 5.4c6 0 9.6 6.6 9.6 6.6a16.7 16.7 0 0 1-2.9 3.7M6.3 7.7A16.4 16.4 0 0 0 2.4 12S6 18.6 12 18.6c1.4 0 2.7-.3 3.9-.8" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </>,
  qr: <>
    <rect x="3.6" y="3.6" width="6.8" height="6.8" rx="1.4" /><rect x="13.6" y="3.6" width="6.8" height="6.8" rx="1.4" />
    <rect x="3.6" y="13.6" width="6.8" height="6.8" rx="1.4" />
    <path d="M14 14h2.4v2.4H14zM18 18h2.4M14 20.4h.01M20.4 14h.01" />
  </>,

  /* -------- navegacao -------- */
  casa: <><path d="M3 10.4 12 3l9 7.4" /><path d="M5.2 9.3V20.8h13.6V9.3" /></>,
  pessoa: <><circle cx="12" cy="8" r="3.6" /><path d="M4.6 20.4c1.2-4 4-6 7.4-6s6.2 2 7.4 6" /></>,
  // duas pessoas: a aba Social
  pessoas: <>
    <circle cx="9" cy="8.2" r="3.3" /><path d="M2.8 20c.9-3.6 3.2-5.4 6.2-5.4s5.3 1.8 6.2 5.4" />
    <path d="M15.6 5.2a3.2 3.2 0 0 1 0 6.1M17.6 14.8c2 .5 3.2 2.3 3.8 5" />
  </>,
  'pessoa-mais': <>
    <circle cx="10" cy="8" r="3.6" /><path d="M3.4 20.4c1-3.8 3.6-5.8 6.6-5.8 1.2 0 2.3.3 3.2.8" />
    <path d="M18.5 14v6M15.5 17h6" />
  </>,
  // apito: o treinador
  apito: <>
    <circle cx="8.8" cy="14.8" r="4.8" /><path d="M12.6 11.8H20.8V8.4H11" /><path d="M8.8 14.8h.01" />
  </>,

  /* -------- conta, mensagens e avisos -------- */
  sino: <>
    <path d="M6 16.8V11a6 6 0 0 1 12 0v5.8l1.7 2.2H4.3z" /><path d="M10 21.4a2.2 2.2 0 0 0 4 0" />
  </>,
  balao: <path d="M20.5 11.6c0 4-3.8 7.1-8.5 7.1-1 0-2-.15-2.9-.4L4.2 20l1.3-3.7A6.7 6.7 0 0 1 3.5 11.6c0-4 3.8-7.1 8.5-7.1s8.5 3.1 8.5 7.1z" />,
  enviar: <><path d="M21 3.2 10.4 13.8" /><path d="M21 3.2l-6.6 17.6-4-7-7-4z" /></>,
  // contorno de 8 dentes + furo: gerado, nao desenhado a mao
  engrenagem: <>
    <path d="M10.61 4.83L10.85 2.67L13.15 2.67L13.39 4.83L16.08 5.95L17.79 4.59L19.41 6.21L18.05 7.92L19.17 10.61L21.33 10.85L21.33 13.15L19.17 13.39L18.05 16.08L19.41 17.79L17.79 19.41L16.08 18.05L13.39 19.17L13.15 21.33L10.85 21.33L10.61 19.17L7.92 18.05L6.21 19.41L4.59 17.79L5.95 16.08L4.83 13.39L2.67 13.15L2.67 10.85L4.83 10.61L5.95 7.92L4.59 6.21L6.21 4.59L7.92 5.95Z" />
    <circle cx="12" cy="12" r="3" />
  </>,
  sair: <>
    <path d="M9.5 4.2H6.2a1.7 1.7 0 0 0-1.7 1.7v12.2a1.7 1.7 0 0 0 1.7 1.7h3.3" />
    <path d="M15.5 8l4 4-4 4M19.5 12H9.5" />
  </>,
  camera: <>
    <path d="M3.5 8.6a2 2 0 0 1 2-2h2l1.4-2h6.2l1.4 2h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
    <circle cx="12" cy="13" r="3.6" />
  </>,
  imagem: <>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.4" /><circle cx="9" cy="10" r="1.7" />
    <path d="M20.5 16l-4.8-4.8L6 20" />
  </>,
  cadeado: <>
    <rect x="5" y="10.6" width="14" height="10" rx="2.4" /><path d="M8.2 10.6V8a3.8 3.8 0 0 1 7.6 0v2.6M12 14.6v2.4" />
  </>,
  celular: <><rect x="6.6" y="2.8" width="10.8" height="18.4" rx="2.6" /><path d="M10.6 18.2h2.8" /></>,
  coracao: <path d="M12 20.4S3.6 15.2 3.6 9.1A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8.4 2.5C20.4 15.2 12 20.4 12 20.4z" />,
  alvo: <><circle cx="12" cy="12" r="8.6" /><circle cx="12" cy="12" r="4.8" /><circle cx="12" cy="12" r="1.2" /></>,
  // estado da sincronizacao: a nuvem, e o que aconteceu com ela
  nuvem: <path d="M7.2 18.6a4.4 4.4 0 0 1-.6-8.76 5.6 5.6 0 0 1 10.7 1.2A3.8 3.8 0 0 1 16.8 18.6z" />,
  'nuvem-ok': <>
    <path d="M7.2 18.6a4.4 4.4 0 0 1-.6-8.76 5.6 5.6 0 0 1 10.7 1.2A3.8 3.8 0 0 1 16.8 18.6z" />
    <path d="M9.4 13.4l2 2 3.6-3.8" />
  </>,
  'nuvem-erro': <>
    <path d="M7.2 18.6a4.4 4.4 0 0 1-.6-8.76 5.6 5.6 0 0 1 10.7 1.2A3.8 3.8 0 0 1 16.8 18.6z" />
    <path d="M12 11.6v2.6M12 16.4h.01" />
  </>,
  'nuvem-off': <>
    <path d="M7.2 18.6a4.4 4.4 0 0 1-.6-8.76 5.6 5.6 0 0 1 3.9-3.3M17.3 11a3.8 3.8 0 0 1-.5 7.6H9.4" />
    <path d="M4 4l16 16" />
  </>,

  /* -------- treino, dieta e saúde -------- */
  halter: <path d="M4 9v6M7 6.5v11M17 6.5v11M20 9v6M7 12h10" />,
  gota: <path d="M12 2.8c0 0 6.2 6.7 6.2 10.7a6.2 6.2 0 1 1-12.4 0C5.8 9.5 12 2.8 12 2.8z" />,
  sangue: <>
    <path d="M12 2.8c0 0 6.2 6.7 6.2 10.7a6.2 6.2 0 1 1-12.4 0C5.8 9.5 12 2.8 12 2.8z" />
    <path d="M10.2 14.2h3.6M12 12.4v3.6" />
  </>,
  talheres: <>
    <path d="M7 3v7.4a2.2 2.2 0 0 0 4.4 0V3M9.2 10.4V21" />
    <path d="M17.6 3c-1.6 1.3-2.4 3.1-2.4 5.3 0 2 .9 3.1 2.4 3.1V21" />
  </>,
  prato: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.4" /></>,
  prancheta: <>
    <rect x="5" y="4.6" width="14" height="16" rx="2.2" />
    <path d="M9.2 4.6V3.4h5.6v1.2M9.2 11h5.6M9.2 15h3.8" />
  </>,
  faisca: <>
    <path d="M11.2 3 13 7.4 17.4 9.2 13 11 11.2 15.4 9.4 11 5 9.2 9.4 7.4z" />
    <path d="M18.2 14.6l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" />
  </>,

  /* -------- conquistas -------- */
  // o recorte na base e o que diferencia a chama da gota - sem ele viram o mesmo desenho
  chama: <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4.1 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z" />,
  medalha: <>
    <circle cx="12" cy="8.6" r="5.8" />
    <path d="M15.6 13.3 17.2 21.4 12 18.3 6.8 21.4l1.6-8.1" />
  </>,
  escudo: <path d="M12 2.9 19.1 5.8v5.4c0 4.4-2.9 7.4-7.1 8.9-4.2-1.5-7.1-4.5-7.1-8.9V5.8z" />,
  montanha: <path d="M2.4 19.2 9.6 6.8l3.6 6.2 2-3.2 6.4 9.4z" />,
  'grafico-linha': <><path d="M3.2 20.2h17.6" /><path d="M5.2 16.4 10.2 10.6l3 3 5.6-6.8" /></>,
  chip: <>
    <rect x="6.8" y="6.8" width="10.4" height="10.4" rx="2.2" />
    <rect x="10.2" y="10.2" width="3.6" height="3.6" rx="1" />
    <path d="M10 3.2v3.6M14 3.2v3.6M10 17.2v3.6M14 17.2v3.6M3.2 10h3.6M3.2 14h3.6M17.2 10h3.6M17.2 14h3.6" />
  </>,
  anilha: <>
    <circle cx="12" cy="12" r="8.6" /><circle cx="12" cy="12" r="5.6" /><circle cx="12" cy="12" r="2.2" />
  </>,
  predio: <>
    <path d="M5.2 20.8V6.6L12 3l6.8 3.6v14.2M3 20.8h18" />
    <path d="M9.4 10h.01M14.6 10h.01M9.4 14h.01M14.6 14h.01" />
  </>,
  planeta: <>
    <circle cx="12" cy="12" r="6.4" />
    <ellipse cx="12" cy="12" rx="10.4" ry="3.6" transform="rotate(-22 12 12)" />
  </>,
  calendario: <>
    <rect x="3.4" y="5" width="17.2" height="15.6" rx="2.4" />
    <path d="M8 3.2v3.6M16 3.2v3.6M3.4 10h17.2" />
  </>,
  lua: <path d="M20.4 14.1A8.6 8.6 0 0 1 9.9 3.6 8.6 8.6 0 1 0 20.4 14.1z" />,
  diamante: <>
    <path d="M6.2 3.8h11.6L21 9.2 12 20.6 3 9.2z" />
    <path d="M3 9.2h18M9 3.8 7.4 9.2 12 20.6l4.6-11.4L15 3.8" />
  </>,
  folha: <>
    <path d="M20.4 3.6C20.4 13 15 18.4 5.6 18.4 5.6 9 11 3.6 20.4 3.6z" />
    <path d="M4 20.4 11.6 12.8" />
  </>,
  chapeu: <>
    <path d="M7.6 20.6h8.8v-5.2H7.6z" />
    <path d="M7.6 15.4a3.8 3.8 0 0 1-1-7.5 3.8 3.8 0 0 1 7.1-1.9 3.8 3.8 0 0 1 6.1 3.1 3.8 3.8 0 0 1-3.4 6.3" />
  </>,
  foguete: <>
    <path d="M12 2.6c2.8 2.7 4.3 5.6 4.3 8.7 0 2.7-1.4 5-4.3 7-2.9-2-4.3-4.3-4.3-7 0-3.1 1.5-6 4.3-8.7z" />
    <circle cx="12" cy="9.6" r="1.7" />
    <path d="M8.2 15 5 19.2l4.3-1.3M15.8 15 19 19.2l-4.3-1.3" />
  </>,
  barras: <path d="M6 20.4V11M12 20.4V4.6M18 20.4v-6.6M3 20.4h18" />,
  bussola: <>
    <circle cx="12" cy="12" r="8.7" />
    <path d="M15.6 8.4 13.6 13.6 8.4 15.6 10.4 10.4z" />
  </>,
  balanca: <>
    <path d="M12 3.4v17M6.4 20.4h11.2M3.6 8h16.8" />
    <path d="M3.6 8 1.2 13.4a3.1 3.1 0 0 0 4.8 0z" />
    <path d="M20.4 8 18 13.4a3.1 3.1 0 0 0 4.8 0z" />
  </>,
  raio: <path d="M13.2 2.6 4.6 13.6h6.2l-1 7.8 8.6-11h-6.2z" />,
  estrela: <path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6-5.4-2.9-5.4 2.9 1-6L3.2 9.6l6.1-.9z" />,
  trofeu: <>
    <path d="M8 3.6h8v5.4a4 4 0 0 1-8 0z" />
    <path d="M8 5.2H5.4v1.5a3.2 3.2 0 0 0 3 3.2M16 5.2h2.6v1.5a3.2 3.2 0 0 1-3 3.2" />
    <path d="M10 13.2v3.4h4v-3.4M7.4 20.4h9.2" />
  </>,
  hexagono: <>
    <path d="M12 2.8 19.9 7.4v9.2L12 21.2 4.1 16.6V7.4z" />
    <path d="M12 8.2l3.5 2v3.6l-3.5 2-3.5-2v-3.6z" />
  </>,
  coroa: <path d="M3.4 18.6h17.2M3.4 18.6 1.9 7.8l5.6 3.8L12 4.4l4.5 7.2 5.6-3.8-1.5 10.8" />,
}

/**
 * Versao cheia dos icones das abas: a aba acesa troca o contorno pela forma
 * solida, que e o que os apps de verdade fazem. Os desenhos sao sempre em
 * `currentColor`, entao a cor da secao vale igual.
 */
const CHEIOS: Record<string, ReactNode> = {
  casa: <path d="M12 2.9 2.6 10.6a.8.8 0 0 0 .5 1.4H5v8a1.2 1.2 0 0 0 1.2 1.2h3.5v-6h4.6v6h3.5A1.2 1.2 0 0 0 19 20v-8h1.9a.8.8 0 0 0 .5-1.4z" />,
  halter: <>
    <rect x="2.8" y="8" width="3" height="8" rx="1" /><rect x="5.8" y="5.2" width="3" height="13.6" rx="1.2" />
    <rect x="9" y="10.9" width="6" height="2.2" rx=".6" />
    <rect x="15.2" y="5.2" width="3" height="13.6" rx="1.2" /><rect x="18.2" y="8" width="3" height="8" rx="1" />
  </>,
  prato: <path fillRule="evenodd" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5.4a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2z" />,
  barras: <>
    <rect x="4.2" y="10.4" width="3.8" height="10" rx="1.1" /><rect x="10.1" y="3.6" width="3.8" height="16.8" rx="1.1" />
    <rect x="16" y="13.2" width="3.8" height="7.2" rx="1.1" />
  </>,
  pessoas: <>
    <circle cx="9" cy="8.2" r="3.7" /><path d="M2.4 20.2c.7-3.6 3.2-5.6 6.6-5.6s5.9 2 6.6 5.6z" />
    <path d="M15.2 4.7a3.7 3.7 0 0 1 1.8 6.9c2.4.8 3.9 2.7 4.5 5.4.2.9-.2 1.9-1.4 1.9h-2.2c.2-.6.2-1.3 0-2.1-.3-1.7-1.2-3.1-2.6-4.1" />
  </>,
  pessoa: <><circle cx="12" cy="8" r="4" /><path d="M4.2 20.6c.9-4 3.8-6.2 7.8-6.2s6.9 2.2 7.8 6.2z" /></>,
}

export type NomeIcone = keyof typeof ICONES

export function Icone({ nome, tamanho = 20, className = '', preenchido, cheio, traco = 1.8 }: {
  nome: string
  tamanho?: number
  className?: string
  /** Preenche em vez de so contornar - usado na estrela de favorito. */
  preenchido?: boolean
  /** Forma solida da aba acesa (so existe pra casa, halter, prato, barras, pessoas e pessoa). */
  cheio?: boolean
  traco?: number
}) {
  const solido = cheio ? CHEIOS[nome] : undefined
  const d = solido ?? ICONES[nome]
  if (!d) return null
  return (
    <svg
      viewBox="0 0 24 24" width={tamanho} height={tamanho} className={className}
      fill={preenchido || solido ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth={solido ? 1.1 : traco}
      strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false"
    >
      {d}
    </svg>
  )
}

/** Botao de favoritar, usado em varias listas. */
export function BotaoFavorito({ ativo, onClick, className = '' }: {
  ativo?: boolean; onClick: () => void; className?: string
}) {
  return (
    <button
      onClick={onClick}
      aria-label={ativo ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
      aria-pressed={ativo}
      className={`shrink-0 flex items-center justify-center transition-colors ${
        ativo ? 'text-xp' : 'text-line'
      } ${className}`}
    >
      <Icone nome="estrela" preenchido={ativo} tamanho={19} />
    </button>
  )
}
