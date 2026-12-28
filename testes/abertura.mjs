/* Em nenhum celular o texto da abertura pode ficar em cima do teclado, nem com a letra do aparelho aumentada ou a página ampliada.
   Uso, com o site no ar: node testes/abertura.mjs http://localhost:8123/ */
import { createRequire } from 'module';
import assert from 'assert';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const nav = await chromium.launch();
for (const [largura, altura, letra] of [[320, 568, 100], [360, 640, 100], [360, 640, 130], [375, 553, 100], [390, 664, 100], [360, 640, 200], [412, 732, 130], [480, 800, 100], [768, 1024, 100], [320, 256, 100]]) {
  const p = await nav.newPage({ viewport: { width: largura, height: altura } });
  await p.goto(process.argv[2]);
  const botoes = await p.evaluate(async letra => {
    document.documentElement.style.fontSize = letra + '%';
    dispatchEvent(new Event('resize'));
    await document.querySelector('.capa').decode();
    const fim = document.querySelector('.acoes').getBoundingClientRect().bottom;
    document.querySelectorAll('.topo, .abertura').forEach(e => { e.style.visibility = 'hidden'; });
    return fim;
  }, letra);
  // o teclado começa na primeira linha da foto com algo que não seja o azul da mesa
  const teclado = await p.evaluate(async png => {
    const i = new Image(); i.src = 'data:image/png;base64,' + png; await i.decode();
    const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }), x = c.getContext('2d'); x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, i.width, i.height).data;
    for (let n = 0, y = 0, k = 0; k < d.length; k += 4) {
      if (y !== (y = Math.floor(k / 4 / i.width))) n = 0;
      if (!(d[k + 2] > d[k] + 45 && d[k + 2] > d[k + 1] + 20) && ++n > 3) return y;
    }
    return Infinity; // ficou para baixo da tela
  }, (await p.screenshot()).toString('base64'));
  assert(teclado >= botoes, `em ${largura}x${altura} com letra a ${letra}%, os botões acabam em ${botoes} e o teclado começa em ${teclado}`);
  await p.close();
}
await nav.close();
console.log('ok: o texto fica livre do teclado');
