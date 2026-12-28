/* Câmeras e luzes: que pedaço do teclado cada janela da página mostra, o mergulho da abertura
   até o caixa eletrônico e a hora em que cada tecla liga. O desenho em si fica em cena.js. */
(function (global) {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const raiz = document.documentElement, vista = $('.vista'), pousa = $('.palco--banco');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const limita = x => Math.min(1, Math.max(0, x));
  const suave = (a, b, x) => { x = limita((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const entre = (a, b, t) => a + (b - a) * t, entreLog = (a, b, t) => Math.exp(entre(Math.log(a), Math.log(b), t));

  /* ---------- Câmeras ----------
     r é a proporção do quadro para o qual a vista foi ajustada. Na abertura, os quadros são os das imagens img/capa*,
     e topo é em que altura da imagem o teclado começa. */
  const MESA = { ax: 1, ay: 0, az: -24, el: 42, dist: 96, alvo: [-11.5, -.6, 0] };
  const CAPAS = [
    ['(max-width: 479px)', { r: 390 / 844, topo: .492, ax: .5, ay: 0, az: -14, el: 56, dist: 130, alvo: [0, -1, 0], abre: .314, dx: 0, dy: -.44 }],
    ['(max-aspect-ratio: 1/1), (max-width: 559px)', { r: 768 / 1024, topo: .382, ax: .5, ay: 0, az: -18, el: 50, dist: 120, alvo: [-1.5, -1, 0], abre: .27, dx: .03, dy: -.345 }],
    ['(max-aspect-ratio: 3/2)', { ...MESA, r: 1.4, abre: .27, dx: .07, dy: -.13 }],
    ['(min-aspect-ratio: 9/5)', { ...MESA, ax: .5, r: 2.1, abre: .226, dx: .12, dy: -.15 }],
    ['all', { ...MESA, r: 1.6, abre: .226, dx: .085, dy: -.14 }]
  ];
  const VISTAS = {
    banco: { so: 'banco', r: 520 / 660, az: -12, el: 22, dist: 60, alvo: [-8.3, 10.2, 5.2], abre: .121, balanco: 22 },
    irrigacao: { so: 'irrigacao', r: 640 / 520, az: -14, el: 22, dist: 60, alvo: [10.8, 10.2, 4.7], abre: .12, balanco: 26 },
    monitor: { so: 'monitor', r: 640 / 520, az: -14, el: 26, dist: 60, alvo: [10.7, 2, 3], abre: .105, balanco: 26 },
    teclado: { r: 1440 / 860, az: 14, el: 56, dist: 120, alvo: [0, -.5, 0], abre: .18, dx: -.34, dy: 0, balanco: 10 },
    formatura: { so: 'formatura', r: 760 / 480, az: -16, el: 34, dist: 50, alvo: [-12.6, 2, 1.4], abre: .095, balanco: 26 },
    // as duas metades de uma fileira só: o meio dela fica na borda direita da primeira e na esquerda da segunda
    certificados: { so: 'certificados', r: 2.5, az: 0, el: 44, dist: 60, alvo: [-4.25, -4.2, .6], abre: .0417, dx: 1, balanco: 0, reforco: 0 },
    certificados_fim: { so: 'certificados', r: 2.5, az: 0, el: 44, dist: 60, alvo: [-4.25, -4.2, .6], abre: .0417, dx: -1, balanco: 0, reforco: 0 },
    headset: { so: 'headset', r: 700 / 530, az: 8, el: 38, dist: 50, alvo: [-24, -13.6, 0], abre: .122, balanco: 30, reforco: 2 },
    contato: { r: 1440 / 760, az: -10, el: 38, dist: 70, alvo: [24, -8, 0], abre: .155, dx: 0, dy: 0, balanco: 8 }
  };
  // o que muda até cada largura de tela, da maior para a menor
  const MENOR = [
    [1439, { teclado: { abre: .19, dx: -.375 } }], [1299, { teclado: { abre: .202, dx: -.41 } }], // a lista das habilidades chega mais perto
    [1199, { teclado: { abre: .215, dx: -.44 }, contato: { alvo: [26, -8, 0], abre: .134, dy: .05 } }],
    [1079, { teclado: { r: 390 / 330, az: 0, el: 64, dist: 120, alvo: [0, -1, 0], abre: .175, dx: 0, dy: .12 },
      contato: { r: 390 / 560, az: -28, el: 42, dist: 60, alvo: [12, -8, 0], abre: .215, dx: -.1, dy: -.31 } }],
    [719, { certificados: { dist: 200, abre: .0125 }, certificados_fim: { dist: 200, abre: .0125 } }] // uma embaixo da outra, vistas de longe para não entortarem
  ];
  const quadroDe = nome => Object.assign({}, VISTAS[nome], ...MENOR.map(([ate, q]) => innerWidth <= ate && q[nome]));

  // object-fit: cover com object-position ax, ay
  function cobre(v, A) {
    const fw = Math.min(1, A / v.r), fh = Math.min(1, v.r / A);
    return { ...v, abre: v.abre * fh, dx: (v.dx - (v.ax * 2 - 1) * (1 - fw)) / fw, dy: (v.dy - (1 - v.ay * 2) * (1 - fh)) / fh };
  }
  // object-fit: contain
  const cabe = (v, A) => ({ ...v, abre: A < v.r ? v.abre * v.r / A : v.abre });

  /* ---------- Cores acesas ---------- */
  // `reforco` é a luz extra das peças sozinhas no escuro: o headset, sem luz própria, pede mais, e a logo acesa se lê melhor em tecla escura
  const DIA = { lamp: [1, .95, .87], ceu: [.44, .485, .55], reforco: [0, 0, 0], legenda: [0] }, NOITE = { lamp: [.02, .025, .035], ceu: [.052, .072, .115], reforco: [.1, .115, .15], legenda: [.95] };
  const ENERGIA = [1, .16, .012], CLARAO = [.4, .1, .012], ZERO = [0, 0, 0]; // a faixa de luz e o que ela joga em volta
  Object.assign(Cena.luzes, {
    banco: [[.35, .55, 1.3], CLARAO, ZERO], irrigacao: [ZERO, CLARAO, [.1, 1, .3]], monitor: [[.5, .7, 1.1], [.04, .4, .1], ZERO],
    formatura: [ZERO, CLARAO, ZERO], certificados: [ZERO, CLARAO, ZERO], nome: [ZERO, CLARAO, ZERO], contato: [ZERO, CLARAO, ZERO], headset: [ZERO, [.04, .24, .08], ZERO]
  });
  // certificados e letras do nome, na ordem em que estão no teclado
  const CERTIFICADOS = ['ccna', 'cyberops', 'hardware', 'essentials', 'java', 'python'], LETRAS = [0, 1, 2, 3, 4], TECLA = 4.25, BORDA = -17; // largura de uma tecla e lado esquerdo, em cm
  const EMITE = { tela_banco: [1.2, 1.2, 1.2], letreiro: [.9, .95, 1], led_cartao: [.4, .7, 1.2], tela_oled: [1.3, 1.3, 1.3], led_clima: [.05, 1.1, .25], led_solo: [.1, 1.2, .3], led_mic: [.2, 1, .3] };
  for (const n in EMITE) Cena.no(n).emite = EMITE[n];
  for (const n of ['banco', 'irrigacao', 'formatura', 'contato', ...CERTIFICADOS.map(c => 'cert_' + c), ...LETRAS.map(i => 'nome_' + i)]) Cena.no('luz_' + n).emite = ENERGIA;
  Cena.no('luz_monitor').emite = EMITE.led_clima;

  const aceso = () => Array(3).fill(raiz.dataset.tema === 'escuro' ? .55 : .24); // brilho próprio do Enter, a última tecla
  function tema(escuro, jaFoi) {
    const c = escuro ? NOITE : DIA, k = Cena.clima;
    const cor = el => getComputedStyle(el).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(v => v / 255);
    k.pag = cor(document.body); k.manta = cor($('.habilidades'));
    for (const i of LETRAS) Cena.no('nome_' + i).emite = escuro ? [.38, .38, .38] : ZERO;
    if (ligadas.has('contato')) Cena.no('enter').emite = aceso();
    if (jaFoi || calmo || !Cena.pronta) { for (const l in c) k[l] = [...c[l]]; return Cena.pede(); }
    // a luminária falha uma vez antes de firmar; ao apagar, cai de uma vez
    const vars = { duration: escuro ? .35 : .6, ease: escuro ? 'power2.out' : 'bounce.out', overwrite: true, onUpdate: () => Cena.pede() };
    for (const l in c) gsap.to(k[l], { ...vars, endArray: c[l] });
  }

  /* ---------- Janelas da página ---------- */
  const palcos = {}, mouse = { x: 0, y: 0 }, METADES = ['certificados', 'certificados_fim'];
  const movel = calmo ? 0 : 1;

  // a peça gira um pouco com a rolagem, com o mouse e com o arraste
  function olha(p) {
    const r = p.canvas.getBoundingClientRect();
    if (!r.height) return false;
    const q = quadroDe(p.nome), v = cabe(q, r.width / r.height);
    const quer = { az: p.giro - movel * q.balanco * limita((r.top + r.height / 2) / innerHeight * .8 + .1) + movel * q.balanco / 2 + mouse.x * 3, el: -mouse.y * 2 };
    const falta = Math.abs(quer.az - p.az) + Math.abs(quer.el - p.el), passo = p.solta ? .12 : .35;
    p.az += (quer.az - p.az) * passo; p.el += (quer.el - p.el) * passo;
    p.vista = { ...v, az: v.az + p.az, el: v.el + p.el };
    if (METADES.includes(p.nome)) p.janela = innerWidth < 720 ? null : [q.dx > 0 ? 0 : -r.width, 0, r.width * 2, r.height]; // lado a lado, a sombra passa de uma para a outra
    return falta > .02;
  }

  function arrasta(p) {
    const c = p.canvas;
    let x0 = null, de = 0;
    c.addEventListener('pointerdown', e => { if (e.button) return; x0 = e.clientX; de = p.giro; p.andou = false; p.solta = false; });
    addEventListener('pointermove', e => {
      if (x0 === null) return;
      const d = e.clientX - x0;
      if (Math.abs(d) > 6) p.andou = true;
      p.giro = Math.max(-38, Math.min(38, de - d * .22));
      Cena.pede(p);
    });
    const larga = () => { if (x0 === null) return; x0 = null; p.solta = true; p.giro = 0; Cena.pede(p); };
    addEventListener('pointerup', larga); addEventListener('pointercancel', larga);
  }

  function abrePalcos() {
    for (const el of $$('.palco')) {
      const nome = el.dataset.peca, q = VISTAS[nome];
      const p = palcos[nome] = Cena.palco($('canvas', el), {
        nome, so: q.so || null, reforco: q.reforco ?? 1, giro: 0, az: 0, el: 0, antes: olha, vista: q, depois: () => el.classList.add('pronto')
      });
      if (METADES.includes(nome)) Object.assign(p, { energia: palcos.certificados.energia, faixa: palcos.certificados.faixa });
      energiza(p, calmo || nome === 'banco' ? 1 : 0); // o caixa já chega ligado do mergulho
      if (nome === 'teclado') p.energia.contato = 0; // a última tecla fica para o fim da página
      if (!METADES.includes(nome)) arrasta(p);
    }
    palcos.capa = Cena.palco($('canvas', vista), { nome: 'capa', so: 'banco', solo: 0, az: 0, el: 0, antes: voa, vista: capa(), depois: () => vista.classList.add('pronto') });
  }

  /* ---------- Do quadro inteiro até o caixa ---------- */
  const quadro = () => CAPAS.find(([m]) => matchMedia(m).matches)[1];
  // com a tela em pé ou estreita, quanto o teclado desce para começar embaixo dos botões, por mais linhas que o texto ocupe
  const desce = ({ topo, r }) => topo ? Math.max(0, $('.acoes').getBoundingClientRect().bottom + scrollY + 12 - topo * Math.max(vista.clientHeight, vista.clientWidth / r)) : 0;
  const capa = () => {
    const q = quadro(), H = vista.clientHeight, v = cobre(q, vista.clientWidth / H);
    return { ...v, dy: v.dy - desce(q) * 2 / H };
  };
  const mergulha = () => raiz.classList.contains('voo');

  // onde o caixa pousa na tela e quanta rolagem falta até lá
  function pouso() {
    const r = pousa.getBoundingClientRect(), H = vista.clientHeight, topo = Math.max(72, (H - r.height) / 2);
    return { r, topo, fim: r.top + scrollY - topo, H, W: vista.clientWidth };
  }

  function voa(p) {
    const base = capa(), { r, topo, fim, H, W } = pouso(), t = mergulha() ? limita(scrollY / fim) : 0,
      sai = ($('.acoes').getBoundingClientRect().bottom + scrollY) / fim, k = suave(0, sai + .2, t); // chega quando a bancada some e espera o texto subir ao lado
    const quer = { az: mouse.x * 2.2 * (1 - k), el: -mouse.y * 1.4 * (1 - k) }, falta = Math.abs(quer.az - p.az) + Math.abs(quer.el - p.el);
    p.az += (quer.az - p.az) * .12; p.el += (quer.el - p.el) * .12;
    if (!t) { p.solo = 0; p.vista = { ...base, az: base.az + p.az, el: base.el + p.el }; return falta > .01; }
    const b = palcos.banco;
    olha(b);
    const f = b.vista;
    p.solo = suave(sai - .05, sai + .2, t); // a bancada some quando o texto claro da abertura já saiu, e antes do texto dos projetos
    p.janela = [entre(0, r.left, k), entre(0, topo, k), entre(W, r.width, k), entre(H, r.height, k)]; // na troca de janela a sombra tem que ser a mesma
    p.vista = {
      az: entre(base.az, f.az, k) + p.az, el: entre(base.el, f.el, k) + p.el, dist: entreLog(base.dist, f.dist, k),
      alvo: base.alvo.map((v, i) => entre(v, f.alvo[i], k)), abre: entreLog(base.abre, f.abre * H / r.height, k),
      dx: entre(base.dx, (r.left + r.width / 2) / W * 2 - 1, k), dy: entre(base.dy, 1 - (topo + r.height / 2) / H * 2, k)
    };
    return falta > .01;
  }

  // quem desenha o caixa agora: a janela fixa, durante o mergulho, ou a janela que rola com a página
  function troca() {
    if (!palcos.capa) return;
    const chegou = !mergulha() || scrollY >= pouso().fim;
    palcos.banco.parado = !chegou;
    palcos.banco.canvas.style.visibility = chegou ? '' : 'hidden';
    if (mergulha()) { palcos.capa.parado = chegou; vista.classList.toggle('saiu', chegou); }
    Cena.pede();
  }

  /* ---------- Liga e desliga ---------- */
  const PECAS = ['banco', 'irrigacao', 'monitor', 'formatura', 'headset'];
  const zonasDe = p => p.solo ? [p.so] : [...PECAS, 'certificados', 'nome', 'contato'];
  function energiza(p, v) { for (const z of zonasDe(p)) p.energia[z] = v; }

  // pisca como lâmpada que firma: rápido, uma vez só
  function acende(p, zonas) {
    const vars = v => Object.fromEntries(zonas.map(z => [z, v]));
    return gsap.timeline({ onUpdate: () => Cena.pede(p) })
      .to(p.energia, { ...vars(1), duration: .05 }).to(p.energia, { ...vars(.15), duration: .07 }).to(p.energia, { ...vars(1), duration: .28, ease: 'power2.out' });
  }
  /* Aperta as teclas de uma fileira, uma depois da outra, e a luz acompanha. */
  function digita(p, zona, nos, larga, passo) {
    const faixa = p.faixa[zona] = [-1e3, BORDA], tl = gsap.timeline({ onUpdate: () => Cena.pede() });
    p.energia[zona] = 1;
    nos.forEach((n, i) => {
      const t = Cena.no(n);
      tl.to(t.move, { 2: -.55, duration: .07, ease: 'power2.in' }, i * passo).to(faixa, { 1: BORDA + larga * (i + 1), duration: .06 }, i * passo + .05).to(t.move, { 2: 0, duration: .22, ease: 'back.out(2.5)' }, i * passo + .1);
    });
    return tl.add(() => { faixa[1] = 1e3; });
  }
  const teclasDosCursos = p => digita(p, 'certificados', CERTIFICADOS.map(c => 'cert_' + c), TECLA, .13);

  const ligadas = new Set();
  /* A energia chegou na peça: acende o palco dela uma vez. */
  function liga(nome) {
    if (ligadas.has(nome)) return;
    ligadas.add(nome);
    quando(() => {
      const p = palcos[nome], enter = Cena.no('enter');
      if (nome === 'contato') Object.assign(enter, { emite: aceso() }), enter.move[2] = -.3;
      if (calmo) return Cena.pede();
      if (nome === 'teclado') return mostra(escolha);
      if (nome === 'certificados') return teclasDosCursos(p);
      if (nome === 'formatura') { // o capelo cai na tecla e a luz acende com a batida
        const n = Cena.no('formatura');
        n.move[2] = 2.1; n.gira = [-12, 8, -30]; // mais alto que isso, sairia do quadro
        gsap.to(n.gira, { endArray: [0, 0, 0], duration: .62, ease: 'power1.in' });
        return gsap.to(n.move, { 2: 0, duration: .62, ease: 'bounce.out', onUpdate: () => Cena.pede(p) }).then(() => acende(p, ['formatura']));
      }
      if (nome === 'contato') { // o Enter é a última tecla: desce e fica aceso
        energiza(p, 1); p.energia.contato = 0; enter.emite = [0, 0, 0]; enter.move[2] = 0;
        gsap.to(enter.emite, { endArray: aceso(), duration: .3, delay: .45 });
        return gsap.to(enter.move, { 2: -.3, duration: .22, delay: .3, ease: 'power3.in', onUpdate: () => Cena.pede(p) }).then(() => acende(p, ['contato']));
      }
      acende(p, zonasDe(p));
    });
  }

  /* Habilidades: aperta a tecla escolhida e acende só os lugares em que ela foi usada. Sem escolha, acende tudo. */
  let escolha = null;
  function mostra(b) {
    escolha = b;
    if (!ligadas.has('teclado')) return;
    quando(() => {
      const p = palcos.teclado, usos = b ? b.usos : [...PECAS, 'nome', ...CERTIFICADOS], cursos = CERTIFICADOS.map((c, i) => usos.includes(c) ? i : -1).filter(i => i >= 0);
      const vars = { duration: calmo ? 0 : .45, ease: 'power2.out', overwrite: true, onUpdate: () => Cena.pede(p) };
      gsap.to(p.energia, { ...Object.fromEntries([...PECAS, 'nome'].map(z => [z, usos.includes(z) ? 1 : 0])), certificados: cursos.length ? 1 : 0, ...vars });
      p.faixa.certificados = p.faixa.certificados || [-1e3, 1e3];
      if (cursos.length) gsap.to(p.faixa.certificados, { endArray: [BORDA + TECLA * cursos[0], BORDA + TECLA * (cursos[cursos.length - 1] + 1)], ...vars });
      for (const nome of HABILIDADES) {
        const n = Cena.no('skill_' + nome), on = b && b.nome === nome;
        gsap.to(n.move, { 2: on ? -.4 : 0, ...vars, duration: calmo ? 0 : .16 }); gsap.to(n.emite, { endArray: on ? [1.3, 1.3, 1.3] : [0, 0, 0], ...vars });
      }
    });
  }
  const HABILIDADES = ['java', 'python', 'mysql', 'hardware', 'sistemas', 'ingles'];

  /* ---------- Abertura: o cabo encaixa, as teclas acendem e o nome é digitado ---------- */
  function abre() {
    const p = palcos.capa;
    energiza(p, calmo ? 1 : 0);
    p.energia.contato = p.energia.habilidades = 0;
    if (calmo) return;
    const plugue = Cena.no('plugue');
    plugue.move = [2.6, 0, 0];
    Cena.pede();
    const tl = gsap.timeline({ delay: .35, onUpdate: () => Cena.pede() });
    tl.to(plugue.move, { endArray: [0, 0, 0], duration: .42, ease: 'power3.in' });
    PECAS.forEach((z, i) => tl.add(acende(p, [z]), .5 + i * .1));
    tl.add(teclasDosCursos(p).timeScale(2), .85).add(digita(p, 'nome', LETRAS.map(i => 'nome_' + i), TECLA * 1.4, .17), 1.3);
  }

  /* ---------- Peças clicáveis na abertura: onde a linha de cada nome encosta ---------- */
  const PONTOS = { banco: [-8.5, 11.4, 10.6], irrigacao: [15.4, 10.6, 5.4], monitor: [15.4, 2.2, 4.2], habilidades: [-2.1, 5.6, 1.5], formatura: [-16.6, 1, 1.2], certificados: [-16.7, -4.2, 1.2], vendas: [-26.4, -10.6, .8], contato: [12.8, -4, 1.5] };
  // em tela pequena o toque é no meio da peça, e não no lado em que o nome fica
  const TOQUES = { banco: [-8.5, 9, 6], irrigacao: [12, 10, 4], monitor: [10.6, 1.4, 3], formatura: [-12.75, 2.6, 2.4], certificados: [-4.25, -4.2, 1.4] };
  function pontos() {
    vista.style.setProperty('--desce', desce(quadro()) + 'px'); // a imagem desce junto
    const falso = { vista: capa(), canvas: vista };
    for (const a of $$('.pontos a')) {
      const z = a.dataset.zona, [x, y] = Cena.projeta(falso, innerWidth < 1080 && TOQUES[z] || PONTOS[z]);
      a.style.left = (x * 100).toFixed(2) + '%'; a.style.top = (y * vista.clientHeight).toFixed(1) + 'px';
      a.hidden = x < .03 || x > .97;
    }
  }

  // onde um ponto do teclado aparece na janela de uma peça, de 0 a 1 (é só conta de lente, vale mesmo sem 3D)
  function onde(nome, ponto) {
    const canvas = $(`[data-peca="${nome}"] canvas`);
    return Cena.projeta({ vista: cabe(quadroDe(nome), canvas.clientWidth / canvas.clientHeight), canvas }, ponto);
  }

  /* ---------- Carga ---------- */
  const espera = [];
  const quando = f => palcos.capa ? f() : espera.push(f);

  function imagens() { // com o 3D pronto, as imagens que ainda não baixaram deixam de ser necessárias
    for (const i of $$('.palco img')) if (!i.complete) i.removeAttribute('src');
  }

  async function comeca() {
    try {
      if (navigator.connection && navigator.connection.saveData) throw new Error('economia de dados');
      tema(raiz.dataset.tema === 'escuro', true);
      await Cena.carrega('3d/cena.js');
    } catch (e) { // sem 3D, as imagens ficam e o mergulho sai do caminho
      raiz.classList.remove('voo');
      raiz.classList.add('sem3d');
      return console.info('3D desligado: ' + e.message);
    }
    abrePalcos(); imagens();
    raiz.classList.add('tem3d');
    abre(); troca();
    addEventListener('scroll', troca, { passive: true });
    addEventListener('resize', troca);
    if (movel && matchMedia('(pointer: fine)').matches) addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = e.clientY / innerHeight * 2 - 1; Cena.pede(); }, { passive: true });
    espera.splice(0).forEach(f => f());
  }

  $('.pontos').hidden = false;
  pontos();
  addEventListener('resize', pontos);
  document.fonts.ready.then(pontos);
  const ocioso = global.requestIdleCallback || (f => setTimeout(f, 200));
  if (document.readyState === 'complete') ocioso(comeca); else addEventListener('load', () => ocioso(comeca));

  global.Teclado = { palcos, liga, mostra, tema, quando, onde, calmo };
})(window);
