import { defineConfig } from 'vite';
import { PVP_MOVEMENT_CONFIG } from './src/pvp/movementConfig.js';
import { REALTIME_CONFIG } from './src/realtime/config.js';
import { combatBalancePlugin } from './scripts/combat-balance-vite.mjs';
import { combatSkillCatalogPlugin } from './scripts/combat-skill-catalog-vite.mjs';
import { swampSpawnsPlugin } from './scripts/swamp-spawns-vite.mjs';
import { localJsonPlugin } from './scripts/local-json-vite.mjs';
import { PREVIEW_ROUTE, PREVIEW_TOKEN } from './src/vfx/lab/previewRoute.js';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

export default defineConfig({
  plugins: [combatBalancePlugin(),combatSkillCatalogPlugin(),swampSpawnsPlugin(),
    localJsonPlugin({name:'local-vfx-preview',route:PREVIEW_ROUTE,tokenHeader:PREVIEW_TOKEN,
      file:['src','vfx','lab','previewSettings.json'],
      async validate(data,root){
        // Loading the catalog at request time keeps editable balance files out of Vite's config watcher.
        const schema=pathToFileURL(join(root,'src','vfx','lab','previewSettings.js'));
        const {validatePreviewSettings}=await import(schema.href);
        return validatePreviewSettings(data);
      }})],
  build: {
    rollupOptions: {
      input: {
        game: 'index.html',terminal: 'prototype-ui/computer-ui-preview.html',
        yassinTest: 'yassin-skin-test.html',yassinAnimation: 'yassin-animation-preview.html',
      },
    },
  },
  server: {
    port: 6300,
    // Temporary Quick Tunnel testing; opt in only in the Vite terminal.
    allowedHosts: process.env.VITE_QUICK_TUNNEL === 'true' ? ['.trycloudflare.com'] : [],
    // In Quick Tunnel mode, share the Vite hostname for both the UI and Convex.
    // Convex uses /api for HTTP calls and its realtime WebSocket.
    proxy: {
      [PVP_MOVEMENT_CONFIG.proxyPath]: {
        target: `http://${REALTIME_CONFIG.host}:${REALTIME_CONFIG.port}`,
        ws: true,
      },
      ...(process.env.VITE_QUICK_TUNNEL === 'true' ? {
          '/api': {
            target: 'http://127.0.0.1:3210',
            changeOrigin: true,
            ws: true,
          },
        } : {}),
    },
    watch: {
      // Tiled locks this file while the editor is open. Watching it can crash
      // Vite on Windows with EBUSY, even though it is not part of the game.
      ignored: ['**/*.tiled-session', '**/*.tiled-session.lock'],
    },
  },
});
