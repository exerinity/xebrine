import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const chunk_rules: [RegExp, string][] = [
  [/node_modules\/mespeak\//, 'mespeak'],
  [/node_modules\/mediainfo\.js\//, 'mediainfo'],
  [/node_modules\/music-metadata\//, 'music_metadata'],
  [/node_modules\/react\//, 'react'],
  [/node_modules\/react-dom\//, 'react_dom'],
  [/node_modules\/scheduler\//, 'scheduler'],
  [/node_modules\/react-router\//, 'react_router'],
  [/node_modules\/(?!(?:cookie|set-cookie-parser|react-router-dom)\/)((?:@[^/]+\/)?[^/]+)\//, 'vendor'],

  [/pages\/home\.[^/?]+(?:\?|$)/, 'page_home'],
  [/pages\/library\.[^/?]+(?:\?|$)/, 'page_library'],
  [/pages\/artists\.[^/?]+(?:\?|$)/, 'page_artists'],
  [/pages\/artist_detail\.[^/?]+(?:\?|$)/, 'page_artist_detail'],
  [/pages\/albums\.[^/?]+(?:\?|$)/, 'page_albums'],
  [/pages\/album_detail\.[^/?]+(?:\?|$)/, 'page_album_detail'],
  [/pages\/playlists\.[^/?]+(?:\?|$)/, 'page_playlists'],
  [/pages\/playlist_detail\.[^/?]+(?:\?|$)/, 'page_playlist_detail'],
  [/pages\/queue\.[^/?]+(?:\?|$)/, 'page_queue'],
  [/pages\/lyrics\.[^/?]+(?:\?|$)/, 'page_lyrics'],
  [/pages\/share_lyrics\.[^/?]+(?:\?|$)/, 'page_share_lyrics'],
  [/pages\/radio\.[^/?]+(?:\?|$)/, 'page_radio'],
  [/pages\/search\.[^/?]+(?:\?|$)/, 'page_search'],
  [/pages\/lastfm\.[^/?]+(?:\?|$)/, 'page_lastfm'],
  [/pages\/toys\.[^/?]+(?:\?|$)/, 'page_toys'],
  [/pages\/toys\/[^/?]+\.[^/?]+(?:\?|$)/, 'page_toys'],
  [/pages\/setup_flow\.[^/?]+(?:\?|$)/, 'page_setup_flow'],
  [/pages\/settings\.[^/?]+(?:\?|$)/, 'page_settings'],
  [/pages\/settings\/[^/?]+\.[^/?]+(?:\?|$)/, 'page_settings'],
  [/components\/scrobbling_settings\.[^/?]+(?:\?|$)/, 'scrobbling_settings'],
  [/pages\/about\.[^/?]+(?:\?|$)/, 'page_about'],
  [/pages\/about\/[^/?]+\.[^/?]+(?:\?|$)/, 'page_about'],
  [/pages\/release_notes\.[^/?]+(?:\?|$)/, 'page_release_notes'],
  [/pages\/remote\.[^/?]+(?:\?|$)/, 'page_remote'],
  [/components\/remote_host\.[^/?]+(?:\?|$)/, 'remote_host'],
  [/hooks\/remote_host\.[^/?]+(?:\?|$)/, 'hook_remote_host'],
  [/hooks\/remote_socket\.[^/?]+(?:\?|$)/, 'hook_remote_socket'],
  [/utils\/remote_protocol\.[^/?]+(?:\?|$)/, 'remote_protocol'],

  [/components\/fs_player\.[^/?]+(?:\?|$)/, 'fs_player'],
  [/components\/player_bar\.[^/?]+(?:\?|$)/, 'player_bar'],
  [/components\/scrubber\.[^/?]+(?:\?|$)/, 'scrubber'],
  [/components\/slider\.[^/?]+(?:\?|$)/, 'slider'],
  [/components\/equalizer\.[^/?]+(?:\?|$)/, 'equalizer'],
  [/components\/visualizer\.[^/?]+(?:\?|$)/, 'visualizer'],
  [/components\/auto_mix_drawer\.[^/?]+(?:\?|$)/, 'auto_mix_drawer'],
  [/components\/queue_list\.[^/?]+(?:\?|$)/, 'queue_list'],
  [/components\/sleep_timer\.[^/?]+(?:\?|$)/, 'sleep_timer'],
  [/components\/modal\.[^/?]+(?:\?|$)/, 'modal'],
  [/components\/cover_modal\.[^/?]+(?:\?|$)/, 'cover_modal'],
  [/components\/update_drawer\.[^/?]+(?:\?|$)/, 'update_drawer'],
  [/components\/scan_drawer\.[^/?]+(?:\?|$)/, 'scan_drawer'],
  [/components\/context_menu\.[^/?]+(?:\?|$)/, 'context_menu'],
  [/components\/track_list\.[^/?]+(?:\?|$)/, 'track_list'],
  [/components\/sort_select\.[^/?]+(?:\?|$)/, 'sort_select'],
  [/components\/explicit_badge\.[^/?]+(?:\?|$)/, 'explicit_badge'],
  [/components\/playlist_cover\.[^/?]+(?:\?|$)/, 'playlist_cover'],
  [/components\/lyrics\.[^/?]+(?:\?|$)/, 'lyrics'],
  [/components\/lrclib_search_modal\.[^/?]+(?:\?|$)/, 'lrclib_search_modal'],
  [/components\/sidebar\.[^/?]+(?:\?|$)/, 'sidebar'],
  [/components\/side_panel\.[^/?]+(?:\?|$)/, 'side_panel'],
  [/components\/trending_tracks\.[^/?]+(?:\?|$)/, 'trending_tracks'],
  [/components\/geo_trending_tracks\.[^/?]+(?:\?|$)/, 'geo_trending_tracks'],
  [/components\/top_tracks\.[^/?]+(?:\?|$)/, 'top_tracks'],
  [/components\/icons\.[^/?]+(?:\?|$)/, 'icons'],
  [/components\/toast_container\.[^/?]+(?:\?|$)/, 'toast_container'],
  [/components\/spinner\.[^/?]+(?:\?|$)/, 'spinner'],
  [/components\/scrolling_text\.[^/?]+(?:\?|$)/, 'scrolling_text'],

  [/hooks\/media_session\.[^/?]+(?:\?|$)/, 'hook_media_session'],
  [/hooks\/keyboard_shortcuts\.[^/?]+(?:\?|$)/, 'hook_keyboard_shortcuts'],
  [/hooks\/sound_effects\.[^/?]+(?:\?|$)/, 'hook_sound_effects'],
  [/hooks\/queue_finished_sound\.[^/?]+(?:\?|$)/, 'hook_queue_finished_sound'],
  [/hooks\/track_notifications\.[^/?]+(?:\?|$)/, 'hook_track_notifications'],
  [/hooks\/wheel\.[^/?]+(?:\?|$)/, 'hook_wheel'],
  [/hooks\/electron_bridge\.[^/?]+(?:\?|$)/, 'hook_electron_bridge'],
  [/hooks\/scrobbler\.[^/?]+(?:\?|$)/, 'hook_scrobbler'],
  [/hooks\/infinite_scroll\.[^/?]+(?:\?|$)/, 'hook_infinite_scroll'],
  [/hooks\/scroll_restoration\.[^/?]+(?:\?|$)/, 'hook_scroll_restoration'],
  [/hooks\/page_title\.[^/?]+(?:\?|$)/, 'hook_page_title'],
  [/hooks\/drag_reorder\.[^/?]+(?:\?|$)/, 'hook_drag_reorder'],
  [/hooks\/track_menu\.[^/?]+(?:\?|$)/, 'hook_track_menu'],
  [/hooks\/album_art\.[^/?]+(?:\?|$)/, 'hook_album_art'],
  [/hooks\/explicit\.[^/?]+(?:\?|$)/, 'hook_explicit'],
  [/hooks\/scan_eta\.[^/?]+(?:\?|$)/, 'hook_scan_eta'],
  [/hooks\/speech_announcements\.[^/?]+(?:\?|$)/, 'hook_speech_announcements'],
  [/hooks\/accent_color\.[^/?]+(?:\?|$)/, 'hook_accent_color'],
  [/hooks\/lastfm_session\.[^/?]+(?:\?|$)/, 'hook_lastfm_session'],
  [/hooks\/scrobble_status\.[^/?]+(?:\?|$)/, 'hook_scrobble_status'],
  [/hooks\/ken_burns\.[^/?]+(?:\?|$)/, 'hook_ken_burns'],
  [/hooks\/lyrics_prefetch\.[^/?]+(?:\?|$)/, 'hook_lyrics_prefetch'],

  [/context\/([^?]+?)\.[^/.?]+(?:\?|$)/, 'context'],
  [/utils\/settings_transfer\.[^/?]+(?:\?|$)/, 'settings_transfer'],

  [/management\/db\.[^/?]+(?:\?|$)/, 'management_database'],
  [/management\/scrobbles\.[^/?]+(?:\?|$)/, 'management_scrobbles'],
  [/management\/library\.[^/?]+(?:\?|$)/, 'management_library'],
  [/management\/metadata\.[^/?]+(?:\?|$)/, 'management_metadata'],
  [/management\/covers\.[^/?]+(?:\?|$)/, 'management_covers'],
  [/management\/playlists\.[^/?]+(?:\?|$)/, 'management_playlists'],
  [/management\/scan_pool\.[^/?]+(?:\?|$)/, 'management_scan_pool'],
  [/management\/lyrics_lookup\.[^/?]+(?:\?|$)/, 'management_lyrics_lookup'],

  [/audio\/track_analysis\.[^/?]+(?:\?|$)/, 'audio_track_analysis'],
  [/audio\/crossfade\.[^/?]+(?:\?|$)/, 'audio_crossfade'],
  [/audio\/eq_constants\.[^/?]+(?:\?|$)/, 'audio_eq_constants'],
  [/audio\/eq_normalization\.[^/?]+(?:\?|$)/, 'audio_eq_normalization'],
  [/audio\/eq_response\.[^/?]+(?:\?|$)/, 'audio_eq_response'],
  [/audio\/eq_format\.[^/?]+(?:\?|$)/, 'audio_eq_format'],

  [/queue\/history\.[^/?]+(?:\?|$)/, 'queue_history'],
  [/queue\/reducer\.[^/?]+(?:\?|$)/, 'queue_reducer'],
  [/queue\/shuffle\.[^/?]+(?:\?|$)/, 'queue_shuffle'],

  [/utils\/format\.[^/?]+(?:\?|$)/, 'utils_format'],
  [/utils\/groups\.[^/?]+(?:\?|$)/, 'utils_groups'],
  [/utils\/slug\.[^/?]+(?:\?|$)/, 'utils_slug'],
  [/utils\/ignore_rules\.[^/?]+(?:\?|$)/, 'utils_ignore_rules'],
  [/utils\/speech\.[^/?]+(?:\?|$)/, 'utils_speech'],
  [/utils\/mespeak\.[^/?]+(?:\?|$)/, 'utils_mespeak'],
  [/utils\/pronunciation\.[^/?]+(?:\?|$)/, 'utils_pronunciation'],
  [/utils\/profanity\.[^/?]+(?:\?|$)/, 'utils_profanity'],
  [/utils\/explicit_tracks\.[^/?]+(?:\?|$)/, 'utils_explicit_tracks'],
  [/utils\/accent_color\.[^/?]+(?:\?|$)/, 'utils_accent_color'],
  [/utils\/themes\.[^/?]+(?:\?|$)/, 'utils_themes'],
  [/utils\/sound_effects\.[^/?]+(?:\?|$)/, 'utils_sound_effects'],
  [/utils\/toast\.[^/?]+(?:\?|$)/, 'utils_toast'],
  [/utils\/share_card\.[^/?]+(?:\?|$)/, 'utils_share_card'],
  [/utils\/lyrics\.[^/?]+(?:\?|$)/, 'utils_lyrics'],
  [/utils\/playlists\.[^/?]+(?:\?|$)/, 'utils_playlists'],
  [/utils\/electron\.[^/?]+(?:\?|$)/, 'utils_electron'],
  [/utils\/scrobble_rules\.[^/?]+(?:\?|$)/, 'utils_scrobble_rules'],
  [/utils\/lastfm_session\.[^/?]+(?:\?|$)/, 'utils_lastfm_session'],
  [/utils\/scrobble_status\.[^/?]+(?:\?|$)/, 'utils_scrobble_status'],

  [/api\/([^?]+?)\.[^/.?]+(?:\?|$)/, 'api']
];

/** Rollup-only chunk ids that are not already readable snake_case names. */
const chunk_aliases: Record<string, string> = {
  _commonjsHelpers: 'commonjs_helpers',
  'preload-helper': 'preload_helper',
  react: 'react_jsx_runtime'
};

const scriptFileName = (name: string, prefix = '') =>
  `i/xebrine/scripts/${prefix}${name}_[hash].js`;

const chunkFileName = ({ name, moduleIds }: { name: string; moduleIds: string[] }) => {
  const chunk_name = chunk_aliases[name] ?? name;
  return moduleIds.some((id) => id.includes('/node_modules/'))
    ? `i/xebrine/modules/xe_${chunk_name}_[hash].js`
    : scriptFileName(chunk_name, 'xe_');
};

export default defineConfig(({ mode }) => ({
  define: {
    __XEBRINE_BUILD_ID__: JSON.stringify(mode === 'stage' ? `stage-${Date.now()}` : 'production')
  },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: '.',
      filename: 'sw.ts',
      manifestFilename: 'xebrine.webmanifest',
      registerType: 'prompt',
      includeAssets: [
        'i/xebrine/icon/xebrine_192_transparent.png',
        'i/xebrine/icon/xebrine_512_transparent.png'
      ],
      manifest: {
        name: 'Xebrine',
        id: 'com.exerinity.xebrine',
        short_name: 'Xebrine',
        description: 'Music Player',
        theme_color: '#4a29c2',
        background_color: '#000000',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'i/xebrine/icon/xebrine_192_transparent.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'i/xebrine/icon/xebrine_512_transparent.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'i/xebrine/icon/xebrine_512_transparent.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ],
        shortcuts: [
          { name: 'Search', url: '/search' },
          { name: 'Playlists', url: '/playlists' },
          { name: 'Artists', url: '/artists' },
          { name: 'Albums', url: '/albums' },
          { name: 'Radio', url: '/radio' },
          { name: 'Shuffle all music', url: '/intent/shuffleall' },
          { name: 'Play all music', url: '/intent/playall' }
        ]
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,png,woff2,json,wasm}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        manifestTransforms: [
          async (entries) => ({
            manifest: entries.map((entry) =>
              entry.url === 'index.html' ? { ...entry, url: '/' } : entry
            ),
            warnings: []
          })
        ],
        rollupFormat: 'iife'
      }
    })
  ],
  server: {
    proxy: {
      '/i/services': { target: 'http://127.0.0.1:8787', changeOrigin: false, ws: true }
    }
  },
  build: {
    cssCodeSplit: false,
    cssMinify: false,
    rollupOptions: {
      output: {
        hashCharacters: 'hex',
        entryFileNames: ({ name }) => scriptFileName(name),
        chunkFileNames: chunkFileName,
        assetFileNames(assetInfo) {
          const name = assetInfo.names?.[0] ?? '';
          if (name.endsWith('.css')) return 'i/xebrine/css/xebrine_[hash][extname]';
          const stem = name.replace(/\.[^./]+$/, '') || 'asset';
          return `assets/${stem}_[hash][extname]`;
        },
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          for (const [pattern, name] of chunk_rules) {
            const match = id.match(pattern);
            if (match) {
              const chunk_name = match[1] ? `${name}_${match[1].replace(/[^a-zA-Z0-9_]/g, '_')}` : name;
              return chunk_aliases[chunk_name] ?? chunk_name;
            }
          }
        }
      }
    }
  },
  worker: {
    format: 'es',
    rollupOptions: {
      output: {
        hashCharacters: 'hex',
        entryFileNames: ({ name }) => scriptFileName(name),
        chunkFileNames: chunkFileName
      }
    }
  }
}));
