import { defineConfig } from 'astro/config'; import preact from '@astrojs/preact';
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '/').split('/');
export default defineConfig({ site: owner ? `https://${owner}.github.io` : 'http://localhost:4330', base: owner ? `/${repo}` : '/', server: { port: 4330 }, integrations: [preact()], vite: { worker: { format: 'es' }, build: { target: 'es2022' } } });
