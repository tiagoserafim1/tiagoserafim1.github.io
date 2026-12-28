/* Tocar no e-mail copia o endereço e avisa; sem JavaScript, ele continua um link; e o currículo abre.
   Uso, com o site no ar: node testes/contato.mjs http://localhost:8123/ */
import assert from 'node:assert';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const url = process.argv[2], EMAIL = 'tiagosouza336@outlook.com', b = await chromium.launch();

for (const largura of [320, 390, 1440]) {
  const c = await b.newContext({ viewport: { width: largura, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage();
  await p.goto(url);
  const botao = p.getByRole('button', { name: EMAIL });
  await botao.click();
  await p.getByText('Copiado', { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), EMAIL);
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sobra para o lado em ' + largura);
  await p.getByText('Clique para copiar').waitFor();
  const pdf = await p.request.get(await p.locator('.canais a[href$=".pdf"]').evaluate(a => a.href));
  assert(pdf.ok() && (await pdf.body()).subarray(0, 5).toString() === '%PDF-');
  await c.close();
}
const p = await (await b.newContext({ javaScriptEnabled: false })).newPage();
await p.goto(url);
assert.equal(await p.locator('.canais a').first().getAttribute('href'), 'mailto:' + EMAIL);
await b.close();
console.log('ok: o e-mail copia com um toque e o currículo abre');
