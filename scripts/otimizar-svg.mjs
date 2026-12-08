// Enxuga as ilustrações de exercício (traço branco do Everkinetic, 512×512).
//
// Uso:  node scripts/otimizar-svg.mjs <entrada.svg> <saida.svg>
//
// O original vem com 3 casas decimais e ~15–100 KB. Aqui as coordenadas viram
// inteiros (precisão 0, como `svgo --precision=0`), o caminho passa a ser relativo,
// curvas que na prática são retas viram retas, cúbicas que cabem numa quadrática
// viram quadráticas e as manchinhas de poucos px — que a 512 px quase nem aparecem — somem.
// Fica em ~4–25 KB (os quadros com máquina de cabo são os maiores) sem diferença
// visível. Só entende o formato dessas figuras: um <path fill="#fff"
// fill-rule="evenodd"> dentro do <svg>; qualquer outra coisa dá erro.

import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const PARAMS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }

/** Lê o `d` do path em comandos absolutos: M L C Q A Z. */
export function lerCaminho(d) {
  let i = 0
  const n = d.length
  const pular = () => { while (i < n && /[\s,]/.test(d[i])) i++ }
  const numero = () => {
    pular()
    const m = /^-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i.exec(d.slice(i))
    if (!m) throw new Error(`número esperado na posição ${i}`)
    i += m[0].length
    return Number(m[0])
  }
  // Nos arcos os dois flags podem vir colados ("a1 1 0 011 1 2"): lê um dígito só.
  const flag = () => {
    pular()
    const c = d[i++]
    if (c !== '0' && c !== '1') throw new Error(`flag de arco inválido na posição ${i - 1}`)
    return Number(c)
  }
  const segs = []
  let x = 0, y = 0, sx = 0, sy = 0
  let ultimoC = null // segundo ponto de controle do C/S anterior, pra reflexão do S
  let cmd = ''
  while (true) {
    pular()
    if (i >= n) break
    if (/[a-z]/i.test(d[i])) cmd = d[i++]
    else if (!cmd) throw new Error('caminho começa sem comando')
    const rel = cmd === cmd.toLowerCase()
    const C = cmd.toUpperCase()
    if (!(C in PARAMS)) throw new Error(`comando não suportado: ${cmd}`)
    if (C === 'T') throw new Error('comando T não suportado')
    if (C === 'Z') {
      segs.push({ t: 'Z' })
      x = sx; y = sy; ultimoC = null
      continue
    }
    const a = []
    for (let k = 0; k < PARAMS[C]; k++) a.push(C === 'A' && (k === 3 || k === 4) ? flag() : numero())
    const ox = rel ? x : 0
    const oy = rel ? y : 0
    switch (C) {
      case 'M':
        x = a[0] + ox; y = a[1] + oy; sx = x; sy = y
        segs.push({ t: 'M', p: [x, y] })
        cmd = rel ? 'l' : 'L' // pares seguintes viram linhas
        ultimoC = null
        break
      case 'L': x = a[0] + ox; y = a[1] + oy; segs.push({ t: 'L', p: [x, y] }); ultimoC = null; break
      case 'H': x = a[0] + ox; segs.push({ t: 'L', p: [x, y] }); ultimoC = null; break
      case 'V': y = a[0] + oy; segs.push({ t: 'L', p: [x, y] }); ultimoC = null; break
      case 'C': {
        const p = [a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy, a[4] + ox, a[5] + oy]
        segs.push({ t: 'C', p }); ultimoC = [p[2], p[3]]; x = p[4]; y = p[5]
        break
      }
      case 'S': {
        const r = ultimoC ? [2 * x - ultimoC[0], 2 * y - ultimoC[1]] : [x, y]
        const p = [r[0], r[1], a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy]
        segs.push({ t: 'C', p }); ultimoC = [p[2], p[3]]; x = p[4]; y = p[5]
        break
      }
      case 'Q': {
        const p = [a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy]
        segs.push({ t: 'Q', p }); x = p[2]; y = p[3]; ultimoC = null
        break
      }
      case 'A': {
        x = a[5] + ox; y = a[6] + oy
        segs.push({ t: 'A', r: [a[0], a[1], a[2]], f: [a[3], a[4]], p: [x, y] })
        ultimoC = null
        break
      }
    }
  }
  return segs
}

/** Quebra a lista em subcaminhos (cada um começa num M). */
function subcaminhos(segs) {
  const out = []
  for (const s of segs) {
    if (s.t === 'M') out.push([s])
    else if (out.length) out[out.length - 1].push(s)
  }
  return out
}

function tamanho(sub) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const s of sub) {
    const p = s.p ?? []
    for (let k = 0; k < p.length; k += 2) {
      x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k])
      y0 = Math.min(y0, p[k + 1]); y1 = Math.max(y1, p[k + 1])
    }
    // o raio do arco também conta: uma bolinha tem o corpo no raio, não nos pontos
    if (s.t === 'A') {
      x0 -= s.r[0]; x1 += s.r[0]; y0 -= s.r[1]; y1 += s.r[1]
    }
  }
  return Math.max(x1 - x0, y1 - y0)
}

const arredonda = (v, casas = 0) => {
  const f = 10 ** casas
  const r = Math.round(v * f) / f
  return r === 0 ? 0 : r // evita -0
}

/** Distância do ponto (px,py) à reta que passa por (ax,ay)-(bx,by). */
function distanciaReta(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay
  const c = Math.hypot(dx, dy)
  if (c === 0) return Math.hypot(px - ax, py - ay)
  return Math.abs((px - ax) * dy - (py - ay) * dx) / c
}

const TOLERANCIA = 1 // px — desvio aceito ao trocar curva por reta/quadrática
const MINIMO = 3 // px — subcaminhos menores que isso somem (hachuras mínimas)

/**
 * Arredonda um subcaminho pra inteiros e o simplifica: cúbica quase reta vira reta,
 * cúbica que cabe numa quadrática vira quadrática, e retas seguidas na mesma
 * direção viram uma só.
 */
function simplificar(sub, tol = TOLERANCIA) {
  const out = []
  let x = 0, y = 0
  const empurra = (s) => {
    const ant = out[out.length - 1]
    if (s.t === 'L' && ant?.t === 'L') {
      // ant vai de (ax,ay) até p; se s continua na mesma direção, estica ant
      const [ax, ay] = ant.de
      const [bx, by] = ant.p
      const [cx, cy] = s.p
      const cruz = (bx - ax) * (cy - by) - (by - ay) * (cx - bx)
      const ponto = (bx - ax) * (cx - bx) + (by - ay) * (cy - by)
      if (cruz === 0 && ponto > 0) { ant.p = s.p; return }
    }
    out.push(s)
  }
  for (const s of sub) {
    if (s.t === 'M') {
      x = arredonda(s.p[0]); y = arredonda(s.p[1])
      out.push({ t: 'M', p: [x, y] })
    } else if (s.t === 'L') {
      const px = arredonda(s.p[0]), py = arredonda(s.p[1])
      if (px === x && py === y) continue
      empurra({ t: 'L', p: [px, py], de: [x, y] })
      x = px; y = py
    } else if (s.t === 'C') {
      const [c1x, c1y, c2x, c2y, px, py] = s.p.map((v) => arredonda(v))
      if (c1x === x && c1y === y && c2x === x && c2y === y && px === x && py === y) continue
      const reta = distanciaReta(c1x, c1y, x, y, px, py) <= tol
        && distanciaReta(c2x, c2y, x, y, px, py) <= tol
      if (reta) {
        if (px !== x || py !== y) empurra({ t: 'L', p: [px, py], de: [x, y] })
      } else {
        // Uma cúbica vinda de uma quadrática tem c1 = p0 + 2/3(q−p0) e c2 = p + 2/3(q−p)
        const qx = (3 * (c1x + c2x) - x - px) / 4
        const qy = (3 * (c1y + c2y) - y - py) / 4
        const erro = Math.max(
          Math.hypot(c1x - (x + (2 / 3) * (qx - x)), c1y - (y + (2 / 3) * (qy - y))),
          Math.hypot(c2x - (px + (2 / 3) * (qx - px)), c2y - (py + (2 / 3) * (qy - py))),
        )
        const rqx = arredonda(qx), rqy = arredonda(qy)
        if (erro <= tol) out.push({ t: 'Q', p: [rqx, rqy, px, py] })
        else out.push({ t: 'C', p: [c1x, c1y, c2x, c2y, px, py] })
      }
      x = px; y = py
    } else if (s.t === 'Q') {
      const [qx, qy, px, py] = s.p.map((v) => arredonda(v))
      if (qx === x && qy === y && px === x && py === y) continue
      if (distanciaReta(qx, qy, x, y, px, py) <= tol) {
        if (px !== x || py !== y) empurra({ t: 'L', p: [px, py], de: [x, y] })
      } else out.push({ t: 'Q', p: [qx, qy, px, py] })
      x = px; y = py
    } else if (s.t === 'A') {
      const px = arredonda(s.p[0]), py = arredonda(s.p[1])
      if (px === x && py === y) continue
      const rx = arredonda(s.r[0], 1), ry = arredonda(s.r[1], 1)
      if (rx === 0 || ry === 0) empurra({ t: 'L', p: [px, py], de: [x, y] })
      else out.push({ t: 'A', r: [rx, ry, arredonda(s.r[2])], f: s.f, p: [px, py] })
      x = px; y = py
    } else if (s.t === 'Z') {
      out.push({ t: 'Z' })
      const ini = out.find((o) => o.t === 'M')
      x = ini.p[0]; y = ini.p[1]
    }
  }
  return out
}

/** Número no menor texto possível: sem zero à esquerda do ponto (0.5 → .5). */
function fmt(v) {
  return String(v).replace(/^(-?)0\./, '$1.')
}

/** Junta números separando só quando precisa (um negativo já separa sozinho). */
function juntar(nums, haNumeroAntes = false) {
  let s = ''
  let tem = haNumeroAntes
  for (const v of nums) {
    const t = fmt(v)
    if (tem && !t.startsWith('-')) s += ' '
    s += t
    tem = true
  }
  return s
}

/** Reescreve o caminho com inteiros e comandos relativos. */
export function otimizarCaminho(d, { minimo = MINIMO, tolerancia = TOLERANCIA } = {}) {
  const subs = subcaminhos(lerCaminho(d))
    .filter((sub) => tamanho(sub) >= minimo)
    .map((sub) => simplificar(sub, tolerancia))
  let saida = ''
  let ultimaLetra = ''
  let x = 0, y = 0 // ponto atual
  const emite = (letra, nums) => {
    // m e z sempre levam a letra: um 'm' repetido viraria linha implícita
    const repete = letra === ultimaLetra && letra !== 'm' && letra !== 'z'
    saida += repete ? juntar(nums, true) : letra + juntar(nums)
    ultimaLetra = letra
  }
  let primeiro = true
  for (const sub of subs) {
    let sx = 0, sy = 0
    for (const s of sub) {
      if (s.t === 'M') {
        const [px, py] = s.p
        if (primeiro) { saida += 'M' + juntar([px, py]); ultimaLetra = 'M'; primeiro = false }
        else emite('m', [px - x, py - y])
        x = px; y = py; sx = px; sy = py
      } else if (s.t === 'L') {
        const dx = s.p[0] - x, dy = s.p[1] - y
        if (dy === 0) emite('h', [dx])
        else if (dx === 0) emite('v', [dy])
        else emite('l', [dx, dy])
        x = s.p[0]; y = s.p[1]
      } else if (s.t === 'C') {
        const p = s.p
        emite('c', [p[0] - x, p[1] - y, p[2] - x, p[3] - y, p[4] - x, p[5] - y])
        x = p[4]; y = p[5]
      } else if (s.t === 'Q') {
        const p = s.p
        emite('q', [p[0] - x, p[1] - y, p[2] - x, p[3] - y])
        x = p[2]; y = p[3]
      } else if (s.t === 'A') {
        emite('a', [s.r[0], s.r[1], s.r[2], s.f[0], s.f[1], s.p[0] - x, s.p[1] - y])
        x = s.p[0]; y = s.p[1]
      } else if (s.t === 'Z') {
        emite('z', [])
        x = sx; y = sy
      }
    }
  }
  return saida
}

const MOLDE = /^<svg [^>]*>\s*<path fill="#fff" fill-rule="evenodd" d="([^"]+)"\s*\/>\s*<\/svg>\s*$/

export function otimizarSvg(texto, opcoes) {
  const m = MOLDE.exec(texto)
  if (!m) throw new Error('SVG fora do formato esperado (um único <path fill="#fff" fill-rule="evenodd">)')
  const d = otimizarCaminho(m[1], opcoes)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><path fill="#fff" fill-rule="evenodd" d="${d}"/></svg>\n`
}

// Roda como script (não quando importado pelos testes).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , entrada, saida] = process.argv
  if (!entrada || !saida) {
    console.error('uso: node scripts/otimizar-svg.mjs <entrada.svg> <saida.svg>')
    process.exit(1)
  }
  const original = readFileSync(entrada, 'utf8')
  const novo = otimizarSvg(original)
  writeFileSync(saida, novo)
  console.log(`${original.length} B → ${novo.length} B  ${saida}`)
}
