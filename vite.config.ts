import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import {VitePWA} from 'vite-plugin-pwa'
export default defineConfig({plugins:[react(),tailwindcss(),VitePWA({
 registerType:'autoUpdate',
 manifest:{name:'BioRural · ACARO',short_name:'BioRural',lang:'es-PA',description:'Evaluación y seguimiento de café robusta',start_url:'/',display:'standalone',background_color:'#F3F6F4',theme_color:'#143628',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png'},{src:'/icon-512.png',sizes:'512x512',type:'image/png',purpose:'any maskable'}]},
 workbox:{globPatterns:['**/*.{js,css,html,svg,png,woff2}'],navigateFallback:'/index.html',cleanupOutdatedCaches:true,maximumFileSizeToCacheInBytes:3500000},
})]})
