/* Tema, habilidades, contato e o cabo que percorre a página e liga cada tecla. */
(function () {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const raiz = document.documentElement, main = $('main'), calmo = Teclado.calmo;
  gsap.registerPlugin(ScrollTrigger);

  /* ---------- Tema: a luminária da mesa ---------- */
  const botao = $('.tema');
  function pintaTema(t, jaFoi) {
    raiz.dataset.tema = t;
    botao.setAttribute('aria-pressed', t === 'escuro');
    $('meta[name="theme-color"]').content = getComputedStyle(raiz).getPropertyValue('--manta').trim();
    temaDaCapa();
    Teclado.tema(t === 'escuro', jaFoi);
  }
  botao.hidden = false;
  pintaTema(raiz.dataset.tema, true);
  botao.addEventListener('click', () => {
    const t = raiz.dataset.tema === 'escuro' ? 'claro' : 'escuro';
    pintaTema(t);
    try { localStorage.setItem('tema', t); } catch (e) {}
  });
  /* O menu rola embora junto com a abertura e volta, já com fundo, quando o texto da página começa. */
  const topo = $('.topo'), abertura = $('.abertura');
  function rolou() {
    raiz.classList.toggle('rolou', scrollY > 8);
    raiz.classList.toggle('solto', scrollY > topo.offsetHeight);
    raiz.classList.toggle('leitura', scrollY > abertura.offsetHeight * .9);
  }
  addEventListener('scroll', rolou, { passive: true });
  rolou();

  /* ---------- Cabo ----------
     Cada fio sai de uma tecla e chega na próxima. Os pontos vêm da posição real dos elementos: em tela larga
     o fio passa pelos vãos entre os blocos; no celular, desce pela margem esquerda. No tablet vale o caminho
     do celular, a não ser que exista um `medio`. */
  const NS = 'http://www.w3.org/2000/svg';
  const caixa = s => { const r = $(s).getBoundingClientRect(), m = main.getBoundingClientRect(); return { e: r.left - m.left, t: r.top - m.top, l: r.width, a: r.height, d: r.right - m.left, b: r.bottom - m.top }; };
  // ponto da cena 3D (em cm) na janela de uma peça
  const em = (peca, ...p) => { const c = caixa(`[data-peca="${peca}"] canvas`), [x, y] = Teclado.onde(peca, p); return [c.e + c.l * x, c.t + c.a * y]; };
  const esq = () => { const x = caixa('#irrigacao .detalhe').e; return x - Math.min(x / 2, 48); };
  const dir = () => main.offsetWidth - esq();
  const vao = () => caixa('.palco--headset').d - 4; // entre o headset e o texto
  // sai de `a`, desce pela margem esquerda e entra em `b`
  const pelaMargem = (a, b) => [a, [esq(), a[1]], [esq(), b[1]], b];
  // onde o cabo entra e sai de cada tecla
  const BANCO = ['banco', -11.6, 7.4, .2], IRRIGA = ['irrigacao', 5.4, 8.4, .2], IRRIGA_D = ['irrigacao', 16, 8.4, .2], MONITOR = ['monitor', 5.4, .2, .2], MONITOR_D = ['monitor', 16, .2, .2],
    FIEB = ['formatura', -9.4, 5, .2], FIEB_E = ['formatura', -16, -.6, .2], CURSOS = ['certificados', -16, -4.4, .2], CURSOS_D = ['certificados_fim', 7.6, -4.4, .2], FONE = ['headset', -18.2, -11.6, -.6], FONE_E = ['headset', -28.6, -14.6, -1.6];

  const FIOS = [
    { liga: 'irrigacao',
      largo() { const a = em(...BANCO), b = em(...IRRIGA), y = caixa('.menores').t; return [a, [a[0], y], [esq(), y], [esq(), b[1]], b]; },
      medio() { const a = em(...BANCO), b = em(...IRRIGA), y = caixa('#demo-banco').t - 26; return [a, [a[0], y], [esq(), y], [esq(), b[1]], b]; },
      estreito: () => pelaMargem(em(...BANCO), em(...IRRIGA)) },
    { liga: 'monitor', medio: () => FIOS[1].largo(),
      largo() { const a = em(...IRRIGA_D), b = em(...MONITOR), y = (a[1] + b[1]) / 2; return [[a[0], y], [b[0], y]]; },
      estreito: () => pelaMargem(em(...IRRIGA), em(...MONITOR)) },
    { liga: 'teclado', aberto: 1, medio: () => FIOS[2].largo(),
      largo() { const a = em(...MONITOR_D); return [a, [dir(), a[1]], [dir(), caixa('#habilidades').t]]; },
      estreito: () => pelaMargem(em(...MONITOR), [esq(), caixa('#habilidades').t]) },
    { liga: 'formatura', medio: () => FIOS[3].largo(),
      largo() { const b = em(...FIEB); return [[b[0], caixa('#habilidades').b], b]; },
      estreito() { const b = em(...FIEB_E); return [[esq(), caixa('#habilidades').b], [esq(), b[1]], b]; } },
    { liga: 'certificados', medio: () => FIOS[4].largo(),
      largo() { const a = em(...FIEB_E), b = em(...CURSOS), y = caixa('#certificacoes').t; return [a, [a[0], y], [esq(), y], [esq(), b[1]], b]; },
      estreito: () => pelaMargem(em(...FIEB_E), em(...CURSOS)) },
    { liga: 'headset',
      largo() { const a = em(...CURSOS_D), b = em(...FONE), y = caixa('#vendas').t, x = vao(); return [a, [dir(), a[1]], [dir(), y], [x, y], [x, b[1]], b]; },
      estreito: () => pelaMargem(em(...CURSOS), em(...FONE_E)) },
    { liga: 'contato', aberto: 1,
      largo() { const a = em(...FONE); return [a, [vao(), a[1]], [vao(), caixa('#contato').t]]; },
      estreito: () => pelaMargem(em(...FONE_E), [esq(), caixa('#contato').t]) }
  ];

  // cabo não faz quina: cada canto vira uma curva de raio r
  function arredonda(p, r) {
    const s = [p[0]];
    for (let i = 1; i < p.length - 1; i++) {
      const [a, b, d] = [p[i - 1], p[i], p[i + 1]], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(d[0] - b[0], d[1] - b[1]) || 1, k = Math.min(r, l1 / 2, l2 / 2);
      for (let t = 0; t <= 1; t += .125) s.push([0, 1].map(j => b[j] + (a[j] - b[j]) / l1 * k * (1 - t) ** 2 + (d[j] - b[j]) / l2 * k * t ** 2));
    }
    s.push(p[p.length - 1]);
    return s;
  }
  const cria = (tag, attrs, pai) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (pai) pai.append(e); return e; };

  function desenha(f) {
    if (f.svg) f.svg.remove();
    if (f.gatilho) f.gatilho.kill();
    const largo = innerWidth >= 1200, p = arredonda((largo ? f.largo : innerWidth >= 720 && f.medio || f.estreito)(), largo ? 40 : 20);
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
    const l = p.map((q, i) => i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), total = l.reduce((a, b) => a + b, 0);
    const d = 'M' + p.map(q => (q[0] - x0).toFixed(1) + ' ' + (q[1] - y0).toFixed(1)).join('L');
    f.svg = cria('svg', { class: 'fio', 'aria-hidden': 'true', width: Math.max(1, Math.max(...xs) - x0), height: Math.max(1, Math.max(...ys) - y0) });
    f.svg.style.cssText = `left:${x0}px;top:${y0}px;--l:${total}`;
    cria('path', { class: 'cabo', d }, f.svg);
    const linha = cria('path', { class: 'corrente', d }, f.svg);
    main.prepend(f.svg);
    if (f.ligado || calmo) { linha.style.strokeDashoffset = 0; if (!f.ligado) { f.ligado = true; Teclado.liga(f.liga); } return; }

    // a ponta da corrente acompanha a leitura; trechos deitados ganham um pouco de rolagem para não pular
    linha.style.strokeDashoffset = total;
    const peso = p.map((q, i) => i ? Math.abs(q[1] - p[i - 1][1]) + Math.abs(q[0] - p[i - 1][0]) * .22 : 0), soma = peso.reduce((a, b) => a + b, 0);
    const tl = gsap.timeline({ paused: true, onComplete() { f.ligado = true; Teclado.liga(f.liga); } });
    let anda = 0;
    p.forEach((q, i) => { if (i) { anda += l[i]; tl.to(linha, { strokeDashoffset: total - anda, duration: peso[i], ease: 'none', autoRound: false }); } });
    let max = 0;
    const ate = (y, k) => y + main.getBoundingClientRect().top + scrollY - innerHeight * k;
    // chega quando a peça já está na tela, sem depender de ela alcançar o meio
    const chega = f.aberto === 1 ? 1e9 : ate(caixa(`[data-peca="${f.liga}"]`).t, .5);
    f.gatilho = ScrollTrigger.create({
      start: () => ate(p[0][1], .74), end: () => Math.max(ate(p[0][1], .74) + 60, Math.min(ate(p[p.length - 1][1], .74), chega)), invalidateOnRefresh: true,
      onUpdate(s) {
        if (s.progress <= max) return; // o que ligou continua ligado
        max = s.progress;
        gsap.to(tl, { progress: max, duration: .3, ease: 'power2.out', overwrite: true });
      }
    });
  }
  const monta = () => FIOS.forEach(desenha);
  monta();
  // fontes e largura mudam a altura das seções: os fios são refeitos no lugar certo
  let espera, tamanho = main.offsetWidth + 'x' + main.offsetHeight;
  new ResizeObserver(() => {
    const t = main.offsetWidth + 'x' + main.offsetHeight;
    if (t === tamanho) return;
    tamanho = t; clearTimeout(espera);
    espera = setTimeout(() => { monta(); ScrollTrigger.refresh(); }, 120);
  }).observe(main);

  /* ---------- Habilidades: cada uma aperta a sua tecla e acende os lugares em que foi usada ---------- */
  const botoes = $$('.lista button');
  function escolhe(b) {
    botoes.forEach(q => q.setAttribute('aria-pressed', q === b));
    Teclado.mostra(b && { nome: b.dataset.nome, usos: b.dataset.usos.split(' ') });
  }
  for (const b of botoes) {
    b.setAttribute('aria-pressed', false);
    // em tela pequena a rolagem já pode ter escolhido esta: um toque nela não pode desfazer a escolha
    b.addEventListener('click', () => escolhe(innerWidth >= 1080 && b.getAttribute('aria-pressed') === 'true' ? null : b));
    // o teclado fica preso no topo e a lista passa: a habilidade no meio da tela se acende
    ScrollTrigger.create({ trigger: b.parentNode, start: 'top 62%', end: 'bottom 62%', onToggle: s => { if (s.isActive && innerWidth < 1080) escolhe(b); } });
  }

  /* ---------- Vendas: o headset vira para o lado de que o texto fala ---------- */
  for (const d of $$('.aprendi > div')) {
    const vira = on => Teclado.quando(() => { const p = Teclado.palcos.headset; p.solta = true; p.giro = on ? (d.dataset.parte === 'ouvir' ? 22 : -26) : 0; Cena.no('led_mic').emite = on && d.dataset.parte === 'explicar' ? [.6, 3, .9] : [.2, 1, .3]; Cena.pede(p); });
    d.addEventListener('pointerenter', () => vira(true)); d.addEventListener('pointerleave', () => vira(false));
  }

  /* ---------- Contato: tocar no e-mail já copia; sem JavaScript, ele continua um link comum ---------- */
  const email = $('.canais a[href^="mailto:"]'), aviso = $('#aviso'), copia = document.createElement('button');
  copia.type = 'button'; copia.className = 'simples'; copia.innerHTML = email.innerHTML;
  copia.setAttribute('aria-describedby', 'aviso');
  email.replaceWith(copia);
  const DICA = aviso.textContent = 'Clique para copiar';
  let volta;
  copia.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(copia.textContent); aviso.textContent = 'Copiado'; }
    catch (e) { getSelection().selectAllChildren(copia); aviso.textContent = 'Selecionado, agora é só copiar'; } // sem permissão, deixa pronto para copiar à mão
    clearTimeout(volta); volta = setTimeout(() => { aviso.textContent = DICA; }, 2500);
  });
})();
