import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const docsMeta = {
  title: 'Docs · Pusaka',
  description: 'How Reactive runs a Pusaka inheritance plan: five event loops across Base, Lasna and Unichain, with every contract and receipt.',
  url: 'https://docs.pusaka.space/',
  image: 'https://pusaka.space/social/og-docs.png',
  imageAlt: 'Pusaka Docs: how Reactive runs an inheritance plan across Base, Lasna and Unichain.',
};

/**
 * Link previews come from the HTML, before any script runs, so docs.pusaka.space needs its own copy of index.html
 * with the docs title, description and banner. middleware.js serves it at "/" on the docs host.
 */
function docsHtml(): Plugin {
  return {
    name: 'pusaka-docs-html',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const index = bundle['index.html'];
      if (!index || index.type !== 'asset') return;
      let html = String(index.source);
      const swap = (pattern: RegExp, value: string) => {
        if (!pattern.test(html)) throw new Error(`docs.html: ${pattern} not found in index.html`);
        html = html.replace(pattern, (_, start: string) => `${start}${value}"`);
      };
      for (const attr of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
        swap(new RegExp(`(<meta ${attr} content=")[^"]*"`), docsMeta.description);
      }
      for (const attr of ['property="og:title"', 'name="twitter:title"']) {
        swap(new RegExp(`(<meta ${attr} content=")[^"]*"`), docsMeta.title);
      }
      for (const attr of ['property="og:image"', 'name="twitter:image"']) {
        swap(new RegExp(`(<meta ${attr} content=")[^"]*"`), docsMeta.image);
      }
      swap(/(<meta property="og:image:alt" content=")[^"]*"/, docsMeta.imageAlt);
      swap(/(<meta property="og:url" content=")[^"]*"/, docsMeta.url);
      html = html.replace(/<title>[^<]*<\/title>/, `<title>${docsMeta.title}</title>`);
      this.emitFile({ type: 'asset', fileName: 'docs.html', source: html });
    },
  };
}

export default defineConfig({ plugins: [react(), docsHtml()] });
