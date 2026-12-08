/**
 * Relato de erro do app, vindo do navegador de quem usa.
 *
 * Ate aqui, um erro de tela (ou uma promessa rejeitada sem tratamento) so
 * aparecia no console do aparelho de quem tomou - ou seja, so o dono daquele
 * celular sabia, e quem mantem o app nunca. Isto fecha essa lacuna sem servico
 * de telemetria nenhum e sem guardar nada: o relato vira UMA linha de log
 * (`[erro-app] {...}`), que o painel da Discloud ja mostra e deixa filtrar.
 *
 * O que chega aqui e entrada nao confiavel de qualquer um na internet (a rota
 * nao exige login: o erro pode ser justamente o de quem nao conseguiu entrar).
 * Por isso tudo e cortado em tamanho, restrito a texto simples e sem nenhum
 * dado da pessoa: nada de e-mail, nome, treino, query string. A pilha e do
 * NOSSO codigo (arquivos do build), nao do conteudo de quem usa.
 */

/** Teto de cada campo, em caracteres. O corpo todo cabe de sobra em LIMITE_CORPO_ERRO. */
export const MAX_MENSAGEM = 300
export const MAX_PILHA = 1500
const MAX_ROTA = 120
const MAX_VERSAO = 40

/** De onde o erro veio: so estes valores passam, o resto vira "outro". */
export const ORIGENS = ['janela', 'promessa', 'tela']

/** Relatos aceitos por IP por hora, e no servidor todo: o log nao vira alvo de enchente. */
export const MAX_RELATOS_POR_IP = 20
export const MAX_RELATOS_GLOBAL = 300

// local e dominio com teto de tamanho: sem ele, uma string longa SEM arroba fazia o regex
// recomecar a cada letra e ler tudo de novo (quadratico) - 50 mil letras levavam 2 segundos
const EMAIL = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){1,5}/g
// segredos que costumam aparecer em URL de erro: token de link e codigo de convite/equipe
const SEGREDO_NA_URL = /([?&#](?:token|codigo|code|senha|password|key)=)[^&#\s)]+/gi

/** Texto simples, sem quebra de controle, com e-mail e segredo de URL mascarados e teto de tamanho. */
export function limparTexto(valor, max) {
  if (typeof valor !== 'string') return ''
  // corta ANTES de mascarar (o regex nao le o que sobra), com folga pro que a mascara encolhe
  return valor
    .slice(0, max * 2)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(EMAIL, '[e-mail]')
    .replace(SEGREDO_NA_URL, '$1[x]')
    .slice(0, max)
    .trim()
}

/** So o caminho da tela (`#/treinos`): sem query, sem o que vier depois de `?`. */
export function limparRota(valor) {
  const texto = limparTexto(valor, MAX_ROTA * 2)
  return texto.split('?')[0].slice(0, MAX_ROTA)
}

/**
 * Valida e encolhe o relato. Devolve null se nao e um relato util (sem
 * mensagem) - o chamador responde 400.
 */
export function limparRelato(corpo) {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return null
  const mensagem = limparTexto(corpo.mensagem, MAX_MENSAGEM)
  if (!mensagem) return null
  return {
    mensagem,
    pilha: limparTexto(corpo.pilha, MAX_PILHA),
    origem: ORIGENS.includes(corpo.origem) ? corpo.origem : 'outro',
    rota: limparRota(corpo.rota),
    versao: limparTexto(corpo.versao, MAX_VERSAO),
  }
}

/** A linha que vai pro log: uma so, JSON, pra dar pra filtrar por `[erro-app]` e ler com qualquer ferramenta. */
export function linhaDoRelato(relato) {
  return `[erro-app] ${JSON.stringify(relato)}`
}
