/* Demonstrações dos projetos. Nada aqui fala com servidor: são simulações.
   Cada uma funciona só com o HTML; quando o 3D está ligado, a peça acompanha. */
(function () {
  'use strict';
  const $ = (s, c = document) => c.querySelector(s);
  const calmo = Teclado.calmo, no = Cena.no, pede = () => Cena.pede();
  const reais = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const tela2d = (w, h, opcoes) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', opcoes)]; };
  const quebra = (texto, n) => texto.split('\n').flatMap(l => { // quebra a linha em até n letras, sem cortar palavra
    const r = []; let a = '';
    for (const p of l.split(' ')) { if (a && (a + ' ' + p).length > n) { r.push(a); a = p; } else a = a ? a + ' ' + p : p; }
    return [...r, a];
  });

  /* ---------- Banco ---------- */
  (function banco() {
    const demo = $('#demo-banco'), rolo = $('.terminal', demo), saida = $('pre', demo);
    const form = $('.entrada', demo), campo = $('input', form), rotulo = $('label', form);
    const teclado = $('.respostas', demo), linhas = [...demo.querySelectorAll('.contas tbody tr')];
    let contas, programa, passo, ultima, recado, bloqueou, SENHAS;

    const INTEIRO = /^-?\d{1,9}$/, NUMERO = /^-?\d{1,12}([.,]\d{1,2})?$/;
    const VALORES = ['saldo', 'saque', 'deposito', 'transferencia'];
    const OPCOES = ['Criar conta', 'Sair', 'Informações', 'Sacar', 'Depositar', 'Transferir', 'Extrato'];

    // O que oferecer em cada pergunta do programa: [valor digitado, texto da tecla]
    const respostas = {
      opcao: () => [6, 7, 3, 4, 5, 1, 2].map(n => [n, OPCOES[n - 1]]),
      numero: () => contas.map(c => [c.numeroConta, c.nome]),
      senha: ({ conta }) => [[SENHAS[conta.numeroConta], 'senha certa'], ['0000', 'senha errada']],
      destino: ({ conta }) => [...contas.filter(c => c !== conta).map(c => [c.numeroConta, c.nome]), [9999, 'não existe']],
      transferencia: ({ conta }) => [[150], [conta.verSaldo() + 1, 'mais que o saldo']],
      saque: ({ conta }) => [[50], [conta.verSaldo() + 1, 'mais que o saldo']],
      deposito: () => [[100], [0, 'inválido']],
      nome: () => [['Carla']], saldo: () => [[300]], numeroNovo: () => [[3003], [1001, 'já existe']], senhaNova: () => [['1111']]
    };

    function escreve(texto) {
      if (!texto.startsWith('╔')) { if (texto === 'Conta bloqueada!') bloqueou = true; recado = ultima; ultima = texto; }
      saida.append(texto + '\n');
    }

    const resultado = () => bloqueou ? 'Conta bloqueada!' : ultima;

    /* A tela do caixa mostra só a pergunta da vez, em letra grande. O histórico fica no terminal. */
    const [tela, t] = tela2d(640, 404);
    function pinta() {
      const pedido = passo.done ? null : passo.value, menu = pedido && pedido.pede === 'opcao';
      t.fillStyle = bloqueou ? '#7a1018' : '#0b2a63';
      t.fillRect(0, 0, 640, 404);
      t.textBaseline = 'alphabetic';
      const texto = (s, x, y, px, cor, peso = 400) => { t.font = `${peso} ${px}px Atkinson, sans-serif`; t.fillStyle = cor; t.fillText(s, x, y); };
      if (!pedido) { texto('Programa encerrado', 32, 190, 46, '#fff', 700); texto('Use “Recomeçar”.', 32, 246, 34, '#bcd0f5'); return Cena.tela('tela_banco', tela); }
      if (menu) {
        const l = ultima ? quebra(resultado(), 34).slice(-2) : ['Banco digital'];
        l.forEach((s, i) => texto(s, 32, (l.length > 1 ? 46 : 64) + i * 36, l.length > 1 ? 32 : 38, ultima ? '#ffc04d' : '#fff', 700));
        OPCOES.forEach((s, i) => { const x = i < 4 ? 32 : 336, y = 142 + (i % 4) * 60; texto(i + 1, x, y, 40, '#ffc04d', 700); texto(s, x + 38, y, 34, '#fff'); });
        texto(campo.value ? campo.value + '_' : 'Escolha uma opção: _', 32, 384, 30, '#bcd0f5');
        return Cena.tela('tela_banco', tela);
      }
      const antes = recado && !/^Digite/.test(recado) ? quebra(recado, 36) : [];
      antes.forEach((s, i) => texto(s, 32, 56 + i * 36, 30, '#ffc04d'));
      quebra(rotulo.textContent, 26).forEach((s, i) => texto(s, 32, 172 + i * 50, 42, '#fff', 700));
      t.fillStyle = bloqueou ? '#4d0a10' : '#071c45'; t.fillRect(32, 296, 576, 76);
      texto((pedido.pede === 'senha' ? '•'.repeat(campo.value.length) : campo.value) + '_', 50, 350, 48, '#fff', 700);
      if (pedido.pede === 'senha') for (let i = 0; i < 3; i++) { t.beginPath(); t.arc(500 + i * 38, 334, 12, 0, 7); t.fillStyle = i < pedido.tentativas ? '#ffc04d' : '#33507f'; t.fill(); }
      Cena.tela('tela_banco', tela);
    }

    /* O extrato sai impresso do caixa. */
    const [papel, k] = tela2d(256, 1024);
    function imprime(texto) {
      k.fillStyle = '#fbfbf8'; k.fillRect(0, 0, 256, 1024);
      k.fillStyle = '#23262b';
      let y = 1024 - 24;
      for (const s of [...quebra(texto, 24), '', 'BANCO DIGITAL'].reverse()) { k.font = (s === 'BANCO DIGITAL' ? '600 24px' : '19px') + ' "JetBrains Mono", monospace'; k.fillText(s, 10, y); y -= 27; }
      Cena.tela('extrato', papel);
      const e = no('extrato');
      if (calmo) { e.fluxo = 1; return pede(); }
      gsap.fromTo(e, { fluxo: 0 }, { fluxo: 1, duration: 1.7, ease: 'steps(24)', overwrite: true, onUpdate: pede });
    }

    /* As teclas 3D afundam, tanto no toque quanto no teclado do computador. */
    function afunda(nome) {
      const n = no('tecla_' + nome);
      if (calmo) return;
      gsap.timeline({ onUpdate: pede }).to(n.move, { 2: -.1, duration: .06 }).to(n.move, { 2: 0, duration: .14 });
    }

    function mostraContas() {
      [contas[0], contas[contas.length > 2 ? contas.length - 1 : 1]].forEach((c, i) => {
        const [nome, num, senha, saldo] = linhas[i].children;
        nome.textContent = c.nome; num.textContent = c.numeroConta; senha.textContent = SENHAS[c.numeroConta];
        if (saldo.textContent !== reais(c.verSaldo())) {
          const mudou = saldo.dataset.ok;
          saldo.textContent = reais(c.verSaldo()); saldo.dataset.ok = 1;
          if (mudou && !calmo) gsap.fromTo(saldo, { x: 8, opacity: .3 }, { x: 0, opacity: 1, duration: .35, clearProps: 'all' });
        }
      });
    }

    function atualiza() {
      const pedido = passo.done ? null : passo.value, naTecla = teclado.contains(document.activeElement);
      teclado.replaceChildren(...(pedido ? respostas[pedido.pede](pedido) : []).map(([valor, texto]) => {
        const b = document.createElement('button'), v = String(valor).replace('.', ',');
        b.type = 'button'; b.append(v);
        if (texto) { const p = document.createElement('small'); p.textContent = ' ' + texto; b.append(p); }
        b.addEventListener('click', () => envia(v));
        return b;
      }));
      rotulo.textContent = !pedido ? 'Programa encerrado.' : pedido.pede === 'opcao' ? 'Escolha uma opção:' : ultima;
      if (pedido && pedido.pede === 'opcao' && ultima) { // o menu impresso empurra o resultado para cima no terminal; aqui ele continua à vista
        const r = document.createElement('span');
        r.className = 'resultado'; r.textContent = resultado(); rotulo.prepend(r);
      }
      demo.classList.toggle('bloqueada', bloqueou);
      campo.disabled = !pedido;
      campo.inputMode = pedido && pedido.pede === 'nome' ? 'text' : 'decimal';
      rolo.scrollTop = rolo.scrollHeight;
      if (naTecla) (teclado.firstChild || $('.reinicia', demo)).focus({ preventScroll: true });
      no('led_cartao').emite = bloqueou ? [1.4, .06, .04] : [.4, .7, 1.2];
      Cena.luzes.banco[0] = bloqueou ? [1.2, .16, .14] : [.35, .55, 1.3];
      pinta();
    }

    function envia(texto) {
      if (passo.done) return;
      const { pede: pedido } = passo.value, limpo = texto.trim();
      const eco = document.createElement('b');
      eco.textContent = limpo;
      saida.append(eco, '\n');
      campo.value = ''; bloqueou = false;
      if (pedido !== 'nome' && !(VALORES.includes(pedido) ? NUMERO : INTEIRO).test(limpo) || !limpo) {
        // O programa em Java para com erro aqui; na demonstração, só pergunta de novo.
        recado = pedido === 'nome' ? 'Digite um nome.' : 'Digite só números.';
        saida.append(recado + '\n');
        return atualiza();
      }
      if (pedido === 'opcao') ultima = recado = '';
      const inicio = saida.textContent.length;
      if (pedido === 'senhaNova') SENHAS.nova = limpo;
      passo = programa.next(pedido === 'nome' ? limpo : Number(limpo.replace(',', '.')));
      if (pedido === 'senhaNova') SENHAS[contas[contas.length - 1].numeroConta] = limpo;
      const novo = saida.textContent.slice(inicio), extrato = novo.match(/Bem-vindo, .*\n([\s\S]*Saldo atual: .*)/);
      if (extrato) imprime(extrato[1]);
      mostraContas();
      atualiza();
    }

    function comeca() {
      contas = [new Banco.Conta('Ana', 500, 1001, 1234), new Banco.Conta('Bruno', 200, 2002, 4321)];
      SENHAS = { 1001: '1234', 2002: '4321' };
      saida.replaceChildren();
      bloqueou = false; ultima = recado = campo.value = '';
      programa = Banco.menuBanco(contas, escreve);
      passo = programa.next();
      no('extrato').fluxo = 0;
      mostraContas();
      atualiza();
    }

    const TECLAS = [...'0123456789', 'cancela', 'corrige', 'entra'];
    function digita(t) {
      afunda(t);
      if (passo.done) return;
      if (t === 'entra') return campo.value ? envia(campo.value) : undefined;
      campo.value = t === 'cancela' ? '' : t === 'corrige' ? campo.value.slice(0, -1) : campo.value.slice(0, 12) + t;
      pinta();
    }
    Teclado.quando(() => {
      const p = Teclado.palcos.banco;
      const qual = e => { // tecla mais perto do toque
        const r = p.canvas.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        let perto = null, d = .055;
        for (const t of TECLAS) { const [a, b] = Cena.projeta(p, Cena.lugar('tecla_' + t)), q = Math.hypot(a - x, (b - y) * r.height / r.width); if (q < d) { d = q; perto = t; } }
        return perto;
      };
      p.canvas.addEventListener('pointerup', e => { const t = !p.andou && qual(e); if (t) digita(t); });
      p.canvas.addEventListener('pointermove', e => { p.canvas.style.cursor = qual(e) ? 'pointer' : ''; });
    });
    campo.addEventListener('input', () => pinta());
    campo.addEventListener('keydown', e => { const t = /^\d$/.test(e.key) ? e.key : { Backspace: 'corrige', Enter: 'entra' }[e.key]; if (t) afunda(t); });
    form.addEventListener('submit', e => { e.preventDefault(); if (campo.value.trim()) envia(campo.value); });
    $('.reinicia', demo).addEventListener('click', comeca);
    form.hidden = teclado.hidden = $('.reinicia', demo).hidden = false;
    comeca();
    document.fonts.ready.then(pinta);
  })();

  /* ---------- Irrigação ---------- */
  (function irrigacao() {
    const demo = $('#demo-irrigacao'), solo = $('#solo'), mostra = $('output', demo), estado = $('.estado', demo);
    const LIGA = 35, DESLIGA = 60;
    const vaso = { umidade: +solo.value, sede: 0, agua: 1, bomba: false };
    let rega;
    const quanto = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

    function pinta() {
      const u = vaso.umidade, seco = 1 - quanto(10, 60, u);
      solo.value = Math.round(u);
      solo.style.setProperty('--v', u + '%');
      mostra.textContent = Math.round(u) + '%';
      no('terra').tinge = [.62 + seco * .95, .56 + seco * .84, .52 + seco * .66];
      for (let i = 0; i < 10; i++) { // cada folha cai num ritmo um pouco diferente
        const f = no('folha_' + i), s = Math.min(1, vaso.sede * (1.05 - (i % 3) * .12));
        f.gira[1] = s * (34 + (i * 7) % 5 * 4); f.escala = [1 - s * .05, 1 - s * .3, 1];
        f.tinge = [1 + s * 1.5, 1 + s * .22, 1 - s * .2];
      }
      no('agua').escala[2] = vaso.agua;
      no('jato').visivel = vaso.bomba; no('mangueira').fluxo = vaso.bomba ? 1 : 0;
      no('led_solo').emite = u < LIGA ? [1.4, .05, .03] : [.1, 1.2, .3];
      pede();
    }
    function diz(texto) { if (estado.textContent !== texto) estado.textContent = texto; }

    function bomba(on) {
      vaso.bomba = on;
      demo.classList.toggle('regando', on);
      if (rega) rega.kill();
      if (!on) { diz(vaso.umidade < LIGA ? 'Solo seco. A bomba vai ligar.' : 'Solo úmido. Bomba desligada.'); return pinta(); }
      diz('Bomba ligada até o solo chegar a ' + DESLIGA + '%.');
      // regar leva alguns segundos; a planta demora um pouco mais para se levantar
      const falta = (DESLIGA - vaso.umidade) / 9;
      rega = gsap.to(vaso, { umidade: DESLIGA, agua: Math.max(.35, vaso.agua - falta * .055), duration: calmo ? 0 : falta, ease: 'none', onUpdate: pinta, onComplete: () => bomba(false) });
      gsap.to(vaso, { sede: 0, duration: calmo ? 0 : falta + 1.2, delay: calmo ? 0 : .8, ease: 'power2.inOut', overwrite: 'auto', onUpdate: pinta });
    }

    // o programa compara a medida com o limite; a bomba espera um instante para dar tempo de ver a planta cair
    let espera;
    function mede() {
      vaso.umidade = +solo.value;
      clearTimeout(espera);
      if (vaso.bomba) bomba(false);
      if (vaso.agua < 1) gsap.to(vaso, { agua: 1, duration: .5 });
      gsap.to(vaso, { sede: 1 - quanto(8, 40, vaso.umidade), duration: calmo ? 0 : .7, ease: 'power2.out', overwrite: 'auto', onUpdate: pinta });
      if (vaso.umidade < LIGA) { diz('Solo seco. A bomba vai ligar.'); espera = setTimeout(() => bomba(true), calmo ? 0 : 1100); }
      else diz('Solo úmido. Bomba desligada.');
      pinta();
    }
    solo.addEventListener('input', () => { Teclado.liga('irrigacao'); mede(); });
    $('.seca', demo).addEventListener('click', () => {
      Teclado.liga('irrigacao');
      if (vaso.bomba) bomba(false);
      clearTimeout(espera);
      gsap.to(solo, { value: 12, duration: calmo ? 0 : .9, ease: 'power1.inOut', onUpdate: mede, onComplete: mede });
    });
    $('.seca', demo).hidden = false;
    // a mangueira e o jato se mexem enquanto a bomba está ligada
    Teclado.quando(() => { const p = Teclado.palcos.irrigacao, antes = p.antes; p.antes = q => antes(q) || vaso.bomba && !calmo; });
    pinta();
  })();

  /* ---------- Monitor ---------- */
  (function monitor() {
    const demo = $('#demo-monitor'), temp = $('#temperatura'), umid = $('#umidade'), estado = $('.estado', demo);
    const FAIXA = { t: [18, 28], u: [40, 70] };
    const [pequena, q] = tela2d(128, 64, { willReadFrequently: true }), [grande, g] = tela2d(768, 384);

    // o display tem 128 x 64 pontos: o texto é desenhado nesse tamanho e ampliado ponto a ponto
    function oled(linhas) {
      q.fillStyle = '#000'; q.fillRect(0, 0, 128, 64);
      q.fillStyle = '#fff'; q.textBaseline = 'alphabetic';
      for (const [s, x, y, px] of linhas) { q.font = `600 ${px}px "JetBrains Mono", monospace`; q.fillText(s, x, y); }
      const d = q.getImageData(0, 0, 128, 64).data;
      g.fillStyle = '#02050a'; g.fillRect(0, 0, 768, 384);
      g.fillStyle = '#9fe4ff';
      for (let i = 0; i < 128 * 64; i++) if (d[i * 4] > 118) g.fillRect(i % 128 * 6, (i / 128 | 0) * 6, 5.2, 5.2);
      Cena.tela('tela_oled', grande);
    }

    function mede() {
      const t = +temp.value, u = +umid.value, avisos = [];
      if (t < FAIXA.t[0]) avisos.push('frio demais'); if (t > FAIXA.t[1]) avisos.push('quente demais');
      if (u < FAIXA.u[0]) avisos.push('seco demais'); if (u > FAIXA.u[1]) avisos.push('úmido demais');
      const ok = !avisos.length;
      for (const [c, s, max] of [[temp, t + ' °C', 50], [umid, u + '%', 100]]) { c.style.setProperty('--v', c.value / max * 100 + '%'); $(`output[for="${c.id}"]`, demo).textContent = s; }
      const texto = ok ? 'Tudo na faixa. Luz verde acesa.' : 'Ambiente ' + avisos.join(' e ') + '. Luz vermelha acesa.';
      if (estado.textContent !== texto) estado.textContent = texto;
      demo.classList.toggle('alerta', !ok);
      oled([[t + '°C', 4, 26, 26], [u + '%', 4, 52, 26], [ok ? 'NORMAL' : 'ALERTA', 78, 62, 13]]);
      no('led_clima').emite = no('luz_monitor').emite = ok ? [.05, 1.1, .25] : [1.4, .05, .03]; // a luz em volta da tecla muda junto
      Cena.luzes.monitor[1] = ok ? [.04, .4, .1] : [.5, .03, .02];
      pede();
    }
    for (const c of [temp, umid]) c.addEventListener('input', () => { Teclado.liga('monitor'); mede(); });
    mede();
    document.fonts.ready.then(mede);
  })();
})();
