import { defineNuxtModule } from '@nuxt/kit'
import { name, version, configKey, compatibility } from '../package.json'
import type { Plugin } from 'rollup'
import { parse } from 'node:path'
import scanFolder from './utils/scan-folder'
import { build as esbuild } from 'esbuild'

// Module options TypeScript interface definition
export interface ModuleOptions {
  /**
   * The folder containing the worker files
   * Scans for {ts,js,mjs}
   * @default 'scripts'
   */
  scripts: string
}

export default defineNuxtModule<ModuleOptions>({
  meta: {
    name,
    version,
    compatibility,
    configKey,
  },
  // Default configuration options of the Nuxt module
  defaults: {
    scripts: 'scripts',
  },
  async setup(_options, nuxt) {
    function createScriptsRollupPlugin(): Plugin {
      return {
        name: 'nuxt-executables-scripts',
        async buildStart() {
          const scriptFiles = await scanFolder(_options.scripts)
          if (scriptFiles.length === 0) return
          for (const id of scriptFiles) {
            this.addWatchFile(id)
            const { name } = parse(id)
            const outFileName = `scripts/${name}.mjs`
            const result = await esbuild({
              entryPoints: [id],
              bundle: true,
              platform: 'node',
              format: 'esm',
              target: 'node18',
              sourcemap: false,
              write: false,
              packages: 'external',
            })
            const code = result.outputFiles?.[0]?.text || ''
            this.emitFile({ type: 'asset', fileName: outFileName, source: code })
          }
        },
      }
    }

    // Inject our Rollup plugin into Nitro so it emits scripts preserving filenames
    nuxt.hooks.hook('nitro:config', (nitroConfig) => {
      nitroConfig.rollupConfig = nitroConfig.rollupConfig ?? {}
      const plugin = createScriptsRollupPlugin()
      const current = nitroConfig.rollupConfig.plugins
      if (Array.isArray(current)) {
        nitroConfig.rollupConfig.plugins = [...current, plugin]
      }
      else if (current) {
        nitroConfig.rollupConfig.plugins = [current, plugin]
      }
      else {
        nitroConfig.rollupConfig.plugins = [plugin]
      }
    })
  },
})
