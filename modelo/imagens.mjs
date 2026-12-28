/* Fotografa a própria página para gerar as imagens que aparecem antes do 3D (ou no lugar dele).
   Uso, com o site no ar: node imagens.mjs http://localhost:8123/ ../img */
import { createRequire } from 'module';
import { writeFileSync } from 'fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const [,, url, destino] = process.argv;
// uma capa para cada formato de tela; a proporção é o `r` da câmera em teclado.js
const CAPAS = [['capa', 1440, 900, 1], ['capa-larga', 1470, 700, 1], ['capa-media', 1120, 800, 1], ['capa-tablet', 768, 1024, 1], ['capa-celular', 390, 844, 2]];
const nav = await chromium.launch();

async function pagina(largura, altura, escala, tema) {
  const p = await nav.newPage({ viewport: { width: largura, height: altura }, deviceScaleFactor: escala, colorScheme: tema });
  // numa máquina sem placa de vídeo, aceita o WebGL por software (o site recusa) e mantém a resolução cheia
  await p.addInitScript(() => {
    const g = WebGL2RenderingContext.prototype, le = g.getParameter, r = requestAnimationFrame.bind(window);
    g.getParameter = function (n) { return n === 37446 ? 'placa de teste' : le.call(this, n); }; // 37446 é o nome da placa
    window.requestAnimationFrame = f => r(() => f(0));
  });
  await p.goto(url);
  await p.waitForFunction(() => window.Teclado && Teclado.palcos.capa, null, { timeout: 40000 });
  return p;
}
async function grava(p, nome, palco, qualidade) {
  const b64 = await p.evaluate(([palco, q]) => new Promise(ok => {
    const pa = Teclado.palcos[palco]; pa.visivel = true; pa.parado = false;
    pa.depois = () => { pa.depois = null; pa.canvas.toBlob(b => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); }, 'image/webp', q); };
    Cena.pede(pa);
  }), [palco, qualidade]);
  writeFileSync(`${destino}/${nome}.webp`, Buffer.from(b64, 'base64'));
  console.log(nome, (b64.length * .75 / 1024).toFixed(0) + ' KB');
}

await Promise.all([
  ...CAPAS.flatMap(([nome, w, h, e]) => ['light', 'dark'].map(async tema => {
    const p = await pagina(w, h, e, tema);
    await p.evaluate(() => { // teclado ainda apagado, com o cabo fora: o primeiro quadro da abertura
      gsap.globalTimeline.clear();
      const c = Teclado.palcos.capa;
      for (const k in c.energia) c.energia[k] = 0;
      Cena.no('plugue').move = [2.6, 0, 0];
    });
    await grava(p, nome + (tema === 'dark' ? '-escuro' : ''), 'capa', .74);
    await p.close();
  })),
  // as duas menores em 1,5x, para não ficarem borradas no celular; o teclado, na tela em que a lista chega mais perto dele
  ...[[1440, 900, 1.5, ['irrigacao', 'monitor']], [1440, 900, 1, ['banco', 'formatura', 'certificados', 'certificados_fim', 'headset', 'contato']], [1280, 800, 1.125, ['teclado']]].map(async ([w, h, escala, nomes]) => {
    const p = await pagina(w, h, escala, 'light');
    await p.evaluate(() => {
      gsap.globalTimeline.clear(); document.documentElement.classList.remove('voo');
      for (const q of Object.values(Teclado.palcos)) { for (const k in q.energia) q.energia[k] = 1; q.canvas.style.visibility = ''; }
      Teclado.palcos.teclado.energia.contato = 0;
    });
    for (const n of nomes) await grava(p, n === 'teclado' ? 'habilidades' : n, n, .8);
    await p.close();
  }),
  (async () => { // cartão que aparece quando o link é colado no WhatsApp ou no LinkedIn, e ícone para a tela inicial do celular
    const p = await pagina(1200, 630, 1, 'light');
    await p.addStyleTag({ content: '.topo, .pontos, .acoes { display: none !important } .abertura { padding: 60px 56px } .abertura__texto { max-width: 460px } .abertura h1 { font-size: 88px; line-height: 1 } .abertura p { max-width: 330px; margin-top: 24px; font-size: 31px; line-height: 1.3 }' });
    await p.evaluate(() => {
      document.querySelector('.abertura h1').innerHTML = 'Tiago<br>Serafim<br>de Souza';
      document.querySelector('.abertura p').textContent = 'Programação, suporte e vendas';
      gsap.globalTimeline.clear();
      const c = Teclado.palcos.capa;
      for (const k in c.energia) c.energia[k] = k === 'contato' ? 0 : 1;
      c.faixa = {};
      Cena.no('plugue').move = [0, 0, 0];
      return new Promise(ok => { c.depois = ok; Cena.pede(c); });
    });
    await p.screenshot({ path: `${destino}/previa.jpg`, type: 'jpeg', quality: 86 });
    await p.setViewportSize({ width: 180, height: 180 });
    await p.goto(url + 'img/icone.svg');
    await p.evaluate(() => document.querySelector('rect').removeAttribute('rx')); // o celular já arredonda os cantos
    await p.screenshot({ path: `${destino}/icone-180.png` });
    await p.close();
  })()
]);
await nav.close();
