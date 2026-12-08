/**
 * Ilustracao de execucao de cada exercicio: id do OneMore -> nome do arquivo em
 * public/exercicios/<slug>-1.svg e -2.svg (inicio e fim do movimento).
 *
 * Todos os SVGs sao obra de Bryl Lim (workout-guide), derivados do Everkinetic,
 * sob CC BY-SA 4.0 - um estilo so em todo o app (traco branco, figura realista).
 * Variacoes com o mesmo padrao compartilham o arquivo; onde a fonte nao tem o
 * movimento exato, o id so herda o desenho de OUTRO equipamento quando o corpo faz o
 * mesmo movimento (rosca de punho no cabo usa a de punho com halter). Se o desenho
 * mostraria um movimento diferente, o exercicio fica SEM ilustracao - e melhor nenhuma
 * do que uma que ensina o movimento errado (pullover, snatch, pronacao/supinacao,
 * rotacao externa no cabo e flexora em pe estao nesse caso). Pra importar um novo:
 * scripts/otimizar-svg.mjs.
 */
const SLUGS: Record<string, string> = {
  // peito
  'ex_supino-reto-com-barra': 'bench-press',
  'ex_supino-inclinado-com-barra': 'incline-bench-press',
  'ex_supino-declinado-com-barra': 'decline-bench-press',
  'ex_supino-reto-com-halteres': 'dumbbell-bench-press',
  'ex_supino-inclinado-com-halteres': 'incline-dumbbell-press',
  'ex_crucifixo-reto-com-halteres': 'dumbbell-fly',
  'ex_crucifixo-inclinado-com-halteres': 'dumbbell-fly',
  'ex_crossover-polia-alta': 'cable-fly',
  'ex_crossover-polia-baixa': 'incline-cable-fly',
  'ex_voador-peck-deck': 'pec-deck',
  'ex_supino-na-maquina': 'machine-chest-press',
  'ex_supino-inclinado-no-smith': 'incline-bench-press',
  'ex_flexao-de-braco': 'push-up',
  'ex_flexao-com-pes-elevados': 'decline-push-up',
  'ex_mergulho-nas-paralelas': 'chest-dip',
  'ex_supino-reto-no-smith': 'bench-press',
  'ex_supino-inclinado-na-maquina': 'machine-chest-press',
  'ex_supino-declinado-com-halteres': 'decline-dumbbell-press',
  'ex_crossover-polia-media': 'cable-fly',
  'ex_flexao-inclinada-maos-no-banco': 'incline-push-up',
  'ex_mergulho-assistido-na-maquina': 'assisted-dip',
  // costas
  'ex_barra-fixa-assistida-na-maquina': 'pull-up',
  'ex_puxada-articulada-na-maquina': 'lat-pulldown',
  'ex_remada-curvada-com-halteres': 'dumbbell-bent-over-row',
  'ex_remada-unilateral-no-cabo': 'single-arm-cable-row',
  'ex_encolhimento-com-barra': 'shrug',
  'ex_barra-fixa-pronada': 'pull-up',
  'ex_barra-fixa-supinada': 'chin-up',
  'ex_encolhimento-com-halteres': 'dumbbell-shrug',
  'ex_levantamento-terra': 'deadlift',
  'ex_pulldown-com-bracos-estendidos': 'straight-arm-pulldown',
  'ex_pull-around-na-polia': 'straight-arm-pulldown',
  'ex_puxada-com-triangulo': 'close-grip-lat-pulldown',
  'ex_puxada-frontal-na-polia': 'wide-grip-lat-pulldown',
  'ex_puxada-supinada-na-polia': 'lat-pulldown',
  'ex_remada-baixa-no-cabo': 'seated-row',
  'ex_remada-baixa-no-cabo-com-barra-reta': 'seated-row',
  'ex_remada-cavalinho-t-bar': 't-bar-row',
  'ex_remada-curvada-com-barra': 'barbell-row',
  'ex_remada-curvada-supinada': 'pendlay-row',
  'ex_remada-invertida': 'inverted-row',
  'ex_remada-na-maquina': 'machine-row',
  'ex_remada-apoiada-no-banco-inclinado': 'chest-supported-row',
  'ex_remada-unilateral-com-halter': 'one-arm-dumbbell-row',
  // ombro
  'ex_desenvolvimento-militar-com-barra': 'overhead-press',
  'ex_desenvolvimento-com-halteres': 'seated-dumbbell-press',
  'ex_desenvolvimento-arnold': 'arnold-press',
  'ex_desenvolvimento-na-maquina': 'machine-shoulder-press',
  'ex_desenvolvimento-no-smith': 'overhead-press',
  'ex_elevacao-lateral-com-halteres': 'lateral-raise',
  'ex_elevacao-lateral-no-cabo': 'cable-lateral-raise',
  'ex_elevacao-frontal-com-halteres': 'front-raise',
  'ex_elevacao-frontal-com-anilha': 'plate-front-raise',
  'ex_crucifixo-inverso-com-halteres': 'rear-delt-fly',
  'ex_voador-inverso-na-maquina': 'reverse-pec-deck',
  'ex_face-pull-no-cabo': 'face-pull',
  'ex_remada-alta': 'upright-row',
  'ex_elevacao-lateral-na-maquina': 'lateral-raise',
  'ex_elevacao-lateral-com-elastico': 'lateral-raise',
  'ex_elevacao-frontal-no-cabo': 'front-raise',
  'ex_crucifixo-inverso-no-cabo': 'reverse-pec-deck',
  'ex_remada-alta-no-cabo': 'upright-row',
  'ex_flexao-pike': 'pike-push-up',
  // biceps
  'ex_rosca-direta-com-barra': 'ez-bar-curl',
  'ex_rosca-direta-com-barra-w': 'ez-bar-curl',
  'ex_rosca-direta-com-halteres': 'bicep-curl',
  'ex_rosca-21': 'ez-bar-curl',
  'ex_rosca-alternada-com-halteres': 'bicep-curl',
  'ex_rosca-martelo': 'hammer-curl',
  'ex_rosca-concentrada': 'concentration-curl',
  'ex_rosca-scott': 'preacher-curl',
  'ex_rosca-no-cabo': 'cable-curl',
  'ex_rosca-inversa': 'reverse-curl',
  'ex_rosca-inversa-com-halteres': 'reverse-curl',
  'ex_rosca-scott-na-maquina': 'preacher-curl',
  'ex_rosca-martelo-na-corda': 'hammer-curl',
  'ex_rosca-inclinada-com-halteres': 'incline-dumbbell-curl',
  // triceps
  'ex_triceps-pulley-com-barra': 'tricep-pushdown',
  'ex_triceps-pulley-com-corda': 'rope-tricep-pushdown',
  'ex_triceps-testa-com-barra-w': 'skull-crusher',
  'ex_triceps-frances-com-halter': 'dumbbell-overhead-tricep-extension',
  'ex_triceps-coice': 'tricep-kickback',
  'ex_triceps-na-maquina': 'tricep-pushdown',
  'ex_supino-fechado': 'close-grip-bench-press',
  'ex_mergulho-no-banco': 'bench-dip',
  'ex_flexao-diamante': 'diamond-push-up',
  'ex_triceps-frances-na-polia': 'overhead-tricep-extension',
  'ex_triceps-coice-na-polia': 'tricep-kickback',
  'ex_triceps-testa-com-halteres': 'dumbbell-skull-crusher',
  // antebraco
  'ex_rosca-de-punho': 'wrist-curl',
  'ex_rosca-de-punho-com-halteres': 'wrist-curl',
  'ex_rosca-de-punho-na-polia': 'wrist-curl',
  'ex_rosca-de-punho-inversa': 'wrist-extension',
  'ex_extensao-de-punho-com-halteres': 'wrist-extension',
  'ex_extensao-de-punho-na-polia': 'wrist-extension',
  'ex_caminhada-do-fazendeiro': 'farmer-carry',
  // quadriceps
  'ex_agachamento-livre': 'squat',
  'ex_agachamento-frontal': 'front-squat',
  'ex_agachamento-no-smith': 'smith-machine-squat',
  'ex_agachamento-goblet': 'goblet-squat',
  'ex_agachamento-peso-corporal': 'bodyweight-squat',
  'ex_agachamento-com-salto': 'jump-squat',
  'ex_agachamento-bulgaro': 'bulgarian-split-squat',
  'ex_hack-squat': 'hack-squat',
  'ex_leg-press-45': 'leg-press',
  'ex_cadeira-extensora': 'leg-extension',
  'ex_afundo-com-halteres': 'walking-lunge',
  'ex_afundo-sem-peso': 'forward-lunge',
  'ex_passada-walking-lunge': 'walking-lunge',
  'ex_leg-press-horizontal': 'leg-press',
  'ex_afundo-no-smith': 'reverse-lunge',
  'ex_afundo-reverso-com-halteres': 'reverse-lunge',
  'ex_afundo-lateral': 'lateral-lunge',
  // posterior
  'ex_stiff-com-barra': 'romanian-deadlift',
  'ex_terra-romeno-com-halteres': 'dumbbell-romanian-deadlift',
  'ex_mesa-flexora': 'lying-leg-curl',
  'ex_cadeira-flexora-sentada': 'seated-leg-curl',
  'ex_bom-dia': 'good-morning',
  'ex_nordic-curl': 'nordic-hamstring-curl',
  // gluteo
  'ex_elevacao-pelvica-hip-thrust': 'hip-thrust',
  'ex_ponte-de-gluteo': 'glute-bridge',
  'ex_abducao-na-maquina': 'hip-abduction-machine',
  'ex_abducao-com-elastico': 'banded-standing-hip-abduction',
  'ex_coice-na-polia': 'cable-kickback',
  'ex_step-up-no-banco': 'step-up',
  'ex_terra-sumo': 'sumo-deadlift',
  'ex_pull-through-no-cabo': 'cable-pull-through',
  'ex_gluteo-quatro-apoios': 'donkey-kick',
  'ex_cadeira-adutora': 'hip-adduction-machine',
  'ex_aducao-no-cabo': 'cable-standing-hip-adduction',
  'ex_agachamento-sumo-com-halter': 'dumbbell-sumo-squat',
  'ex_elevacao-pelvica-na-maquina': 'hip-thrust',
  'ex_elevacao-pelvica-no-smith': 'smith-machine-hip-thrust',
  'ex_coice-na-maquina': 'machine-glute-kickback',
  'ex_abducao-no-cabo': 'cable-standing-hip-abduction',
  // panturrilha
  'ex_panturrilha-em-pe-na-maquina': 'standing-calf-raise',
  'ex_panturrilha-sentado': 'seated-calf-raise',
  'ex_panturrilha-no-leg-press': 'leg-press-calf-raise',
  'ex_panturrilha-em-pe-sem-peso': 'calf-raise',
  'ex_panturrilha-unilateral-com-halter': 'single-leg-calf-raise',
  'ex_panturrilha-no-smith': 'standing-calf-raise',
  // abdomen
  'ex_abdominal-supra-crunch': 'crunch',
  'ex_abdominal-bicicleta': 'bicycle-crunch',
  'ex_abdominal-na-polia-ajoelhado': 'cable-crunch',
  'ex_abdominal-na-maquina': 'cable-crunch',
  'ex_abdominal-infra-reverse-crunch': 'reverse-crunch',
  'ex_prancha': 'plank',
  'ex_prancha-lateral': 'side-plank',
  'ex_prancha-com-toque-no-ombro': 'plank-shoulder-tap',
  'ex_elevacao-de-pernas-deitado': 'lying-leg-raise',
  'ex_elevacao-de-pernas-na-barra': 'hanging-leg-raise',
  'ex_elevacao-de-joelhos-na-paralela': 'captains-chair-knee-raise',
  'ex_russian-twist': 'weighted-russian-twist',
  'ex_ab-wheel': 'ab-wheel',
  'ex_mountain-climber': 'mountain-climber',
  'ex_lenhador-no-cabo': 'cable-woodchop',
  'ex_pallof-press': 'pallof-press',
  'ex_dead-bug': 'dead-bug',
  // lombar
  'ex_hiperextensao-lombar': 'back-extension',
  'ex_superman': 'superman',
  'ex_bird-dog': 'bird-dog',
  // cardio
  'ex_corrida-na-esteira': 'running',
  'ex_corrida-ao-ar-livre': 'running',
  'ex_caminhada-rapida': 'walking',
  'ex_caminhada-inclinada-na-esteira': 'treadmill-incline-walk',
  'ex_bicicleta-ergometrica': 'cycling',
  'ex_eliptico': 'elliptical',
  'ex_remo-ergometro': 'rowing',
  'ex_escada-stair': 'stair-climber',
  'ex_pular-corda': 'jump-rope',
  'ex_burpee': 'burpee',
  'ex_polichinelo': 'jumping-jack',
  'ex_elevacao-de-joelhos-no-lugar': 'high-knees',
  // corpo inteiro
  'ex_clean-and-press': 'push-press',
  'ex_thruster': 'push-press',
  'ex_mobilidade-e-alongamento': 'worlds-greatest-stretch',
  'ex_kettlebell-swing': 'kettlebell-swing',
}

/**
 * Caminho do SVG do quadro pedido, ou null se o exercicio nao tem ilustracao.
 * Usa BASE_URL (e nao "/") pra continuar funcionando quando o app e publicado
 * num subcaminho, tipo usuario.github.io/onemore/.
 */
export function imagemExercicio(exercicioId: string, quadro: 1 | 2 = 1): string | null {
  const slug = SLUGS[exercicioId]
  // "exercicios" SEM acento: e o nome da pasta em public/. Uma troca em massa
  // de acento ja deixou isto como "exercícios" - todo desenho dava 404 e sumia
  // calado (ImagemExercicio esconde o que falha). O esquema.test.mjs confere.
  return slug ? `${import.meta.env.BASE_URL}exercicios/${slug}-${quadro}.svg` : null
}

/** Quantos exercicios do catalogo tem ilustracao. */
export const TOTAL_COM_IMAGEM = Object.keys(SLUGS).length

export const CREDITO_IMAGENS = {
  autor: 'Bryl Lim',
  autorUrl: 'https://bryllim.com',
  fonte: 'Everkinetic',
  fonteUrl: 'https://github.com/everkinetic/data',
  licenca: 'CC BY-SA 4.0',
  licencaUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
}

/** Todos os exercicios que tem ilustracao: a lista que o aquecimento do cache percorre (lib/treino/aquecerIlustracoes.ts). */
export const IDS_COM_ILUSTRACAO: string[] = Object.keys(SLUGS)
