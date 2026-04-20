import { context, build } from 'esbuild'

const watch = process.argv.includes('--watch')

const options = {
  entryPoints: ['src/extension.ts'],
  bundle: true,
  outfile: 'dist/extension.js',
  external: ['vscode'],
  format: 'cjs',
  platform: 'node',
  target: 'node18',
  sourcemap: true,
  minify: !watch,
  define: {
    'process.env.NODE_ENV': watch ? '"development"' : '"production"',
  },
}

if (watch) {
  const ctx = await context({
    ...options,
    plugins: [
      {
        name: 'rebuild-notify',
        setup(b) {
          b.onEnd(result => {
            if (result.errors.length > 0) {
              console.error('Extension rebuild failed:', result.errors)
            } else {
              console.log('Extension rebuilt.')
            }
          })
        },
      },
    ],
  })
  await ctx.watch()
  console.log('Watching for extension changes...')
} else {
  await build(options)
  console.log('Extension built.')
}
