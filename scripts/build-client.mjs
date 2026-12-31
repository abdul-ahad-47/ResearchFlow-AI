import { build } from 'esbuild';
import { prepareShader } from '@vgpu/wgsl/prepare';
import { resolveShader } from '@vgpu/wgsl/runtime';

const wgslPlugin = {
  name: 'prepare-wgsl',
  setup(esbuild) {
    esbuild.onLoad({ filter: /\.wgsl$/ }, async ({ path }) => {
      const resolved = await resolveShader({ entry: path, validate: false });
      const prepared = prepareShader(resolved, path);
      return {
        contents: `export default ${JSON.stringify(prepared)};`,
        loader: 'js',
      };
    });
  },
};

await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  outfile: 'dist/assets/main.js',
  loader: { '.tsx': 'tsx', '.jpg': 'file' },
  assetNames: 'assets/[name]',
  plugins: [wgslPlugin],
});
