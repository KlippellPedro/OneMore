import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// a mesma porta do `npm run servidor:local`. So vale no desenvolvimento:
// em producao o servidor.js serve site e API juntos, sem proxy nenhum.
//
// API_PORT e nao PORT: PORT aqui e a porta DESTE processo (o dev server), e
// quem roda o vite costuma definir ela - o proxy acabava apontando pra si
// mesmo e dava EADDRINUSE em toda chamada.
const PORTA_API = process.env.API_PORT ?? '8099'

export default defineConfig({
  // quando esta copia do app foi montada: aparece em Configuracoes > Sobre,
  // pra quem relata um problema dizer qual versao esta usando
  define: { __COMPILADO_EM__: JSON.stringify(new Date().toISOString()) },
  // host: true expoe o dev server na rede local, pra abrir no celular
  server: {
    host: true,
    port: 5173,
    // no dev o site roda aqui e a API no `npm run servidor:local`.
    // o proxy faz o navegador ver os dois na mesma origem, igual em producao -
    // sem isso o cookie de sessao nao gruda e /api cairia no index.html
    // 127.0.0.1 e nao "localhost": no Windows o localhost resolve pra ::1
    // (IPv6) primeiro, e o servidor escuta em 0.0.0.0 (IPv4) - o proxy tomava
    // 502 sem nunca chegar na API.
    proxy: { '/api': { target: `http://127.0.0.1:${PORTA_API}`, changeOrigin: false } },
  },
  preview: { host: true, port: 4173 },
  /**
   * "site" e nao "dist": a Discloud ignora o conteudo de uma pasta chamada
   * dist/ no upload (ela assume que e artefato de build descartavel). O app
   * subia com a pasta vazia e respondia 500 em tudo. Com outro nome, os
   * arquivos compilados chegam ao servidor.
   */
  build: {
    outDir: 'site',
    rolldownOptions: {
      output: {
        /**
         * Bibliotecas num pedaco proprio cada. Elas quase nunca mudam e o app muda
         * toda semana: separadas, uma versao nova do app so rebaixa o pedaco do app
         * (o service worker compara arquivo por arquivo). Juntas, qualquer mudanca
         * invalidava as ~450 kB de React + roteador + Dexie junto.
         */
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/, priority: 20 },
            { name: 'vendor-dexie', test: /node_modules[\\/](dexie|dexie-react-hooks)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'OneMore - Treino & Dieta',
        short_name: 'OneMore',
        description: 'Monte treinos, controle a dieta e suba de nível.',
        lang: 'pt-BR',
        categories: ['health', 'fitness', 'lifestyle'],
        theme_color: '#0a0714',
        background_color: '#0a0714',
        display: 'standalone',
        orientation: 'portrait',
        // relativo de proposito: resolve contra a pasta do manifest, entao
        // funciona tanto na raiz quanto publicado num subcaminho
        // (usuario.github.io/onemore/) sem precisar mexer aqui
        start_url: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // segurar o dedo no icone do app instalado (Android) mostra estes atalhos.
        // ?beber=250 e o mesmo caminho do botao da notificacao de agua (Home.tsx)
        shortcuts: [
          {
            name: 'Beber água (+250 ml)', short_name: 'Beber água', url: './#/?beber=250',
            icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Treinos', short_name: 'Treinos', url: './#/treinos',
            icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            // ?outra=1 abre a Dieta ja no "Comi outra coisa" (Dieta.tsx). Fica no lugar
            // do atalho da Dieta de hoje: o Android mostra no maximo 4 atalhos e a Dieta
            // e o que esse atalho abre de qualquer jeito
            name: 'Comi outra coisa', short_name: 'Comi outra coisa', url: './#/dieta?outra=1',
            icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Social: amigos e conversas', short_name: 'Social', url: './#/social',
            icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: [
          // so o crawler de pre-visualizacao do link le isto: o app nunca precisa dele offline
          'og-image.png',
          // as 318 ilustracoes eram metade do pre-cache (1,4 MB de 2,9 MB) e disputavam banda com
          // o app abrir. Vao pelo cache de execucao abaixo e o app aquece o que falta em segundo
          // plano (lib/treino/aquecerIlustracoes.ts)
          'exercicios/**',
        ],
        runtimeCaching: [
          {
            urlPattern: /\/exercicios\/[^/]+\.svg$/,
            // guarda na primeira vez e serve do cache; busca a versao nova por baixo dos panos,
            // entao um desenho revisado chega sozinho (o nome do arquivo nao leva hash)
            handler: 'StaleWhileRevalidate',
            options: {
              // o mesmo nome de NOME_CACHE_ILUSTRACOES em src/lib/treino/ilustracoes.ts
              cacheName: 'ilustracoes',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 700 },
            },
          },
        ],
        navigateFallback: 'index.html',
        // /api/ NUNCA cai no index.html. O "Continuar com o Google" navega a
        // pagina inteira pra /api/google/entrar (e o Google volta em
        // /api/google/retorno): sem isto o service worker instalado respondia
        // com o proprio app e o login nem chegava ao servidor.
        navigateFallbackDenylist: [/^\/api\//],
        // o sw.js gerado nao sabe nada de lembrete: esse arquivo e quem mostra
        // a notificacao com o app fechado - push do servidor ou Periodic Sync
        importScripts: ['lembretes-sw.js'],
      },
    }),
  ],
})
