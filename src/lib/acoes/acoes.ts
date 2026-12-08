/**
 * As acoes do app (o que grava no banco e mexe em mais de uma tabela): treino, dieta,
 * rotinas e semanas, glicemia. Cada assunto mora no proprio arquivo; este so junta,
 * pra o resto do app continuar importando tudo de './lib/acoes/acoes'.
 */
export * from './acoesTreino'
export * from './acoesDieta'
export * from './acoesRotinas'
export * from './acoesGlicemia'
