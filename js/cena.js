/* Motor 3D da página: WebGL puro, um sombreador só e luz assada no Blender (fontes em /modelo).
   A cena existe uma vez na memória; cada <canvas> da página é uma janela para ela.
   Só desenha quando algo muda. Sem WebGL 2, as imagens do HTML continuam no lugar. */
(function (global) {
  'use strict';

  const VERTICE = `#version 300 es
  layout(location=0) in vec3 aPos; layout(location=1) in vec2 aNor; layout(location=2) in vec4 aCor;
  layout(location=3) in vec2 aUv; layout(location=4) in vec2 aFlu;
  uniform mat4 uVP, uM; uniform float uPasso;
  out vec3 vPos, vNor, vCor; out vec2 vUv, vFlu; flat out float vAcab;
  void main() {
    vec3 n = vec3(aNor, 1. - abs(aNor.x) - abs(aNor.y));
    if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.);
    vec4 p = uM * vec4(aPos * uPasso, 1.);
    vPos = p.xyz; vNor = mat3(uM) * n; vUv = aUv; vFlu = aFlu * .001;
    vCor = pow(aCor.rgb, vec3(2.2)); vAcab = floor(aCor.a * 255. + .5);
    gl_Position = uVP * p;
  }`;

  const PIXEL = `#version 300 es
  precision highp float;
  in vec3 vPos, vNor, vCor; in vec2 vUv, vFlu; flat in float vAcab;
  uniform sampler2D uLuz, uAmb, uLed, uTela;
  uniform vec3 uTeto, uLamp, uCeu, uL0, uL1, uL2, uOlho, uPag, uEmite, uTinge, uFoco;
  uniform vec3 uLivre[2]; uniform vec2 uFaixa; uniform vec4 uRecorte, uJanela;
  uniform float uFluxo, uTempo, uVale, uLegenda; uniform int uTipo; uniform bool uSome;
  out vec4 saida;

  // retângulo de luz visto no reflexo, borrado pela aspereza sem ganhar energia
  float caixa(vec3 r, vec3 d, vec2 t, float b) {
    vec3 u = normalize(cross(vec3(0., 0., 1.), d)), v = cross(d, u);
    float f = dot(r, d);
    if (f < .05) return 0.;
    vec2 p = abs(vec2(dot(r, u), dot(r, v)) / f);
    vec2 e = smoothstep(t + b, max(t - b, 0.), p);
    return e.x * e.y * (t.x * t.y) / ((t.x + b * .5) * (t.y + b * .5));
  }
  vec3 paraTela(vec3 c) {
    c = mix(c, .8 + .2 * (1. - exp((.8 - c) * 5.)), step(.8, c));
    return mix(c * 12.92, 1.055 * pow(max(c, .0031), vec3(1. / 2.4)) - .055, step(.0031, c));
  }

  void main() {
    if (uTipo == 4 && vFlu.y > uFluxo) discard;
    float metal = floor(vAcab / 100.), brilho = fract(vAcab / 100.) * 1.01;
    bool legenda = metal > 1.5;
    if (legenda) metal = 0.;
    vec3 a = vCor * uTinge, N = normalize(vNor), V = normalize(uOlho - vPos);
    if (!gl_FrontFacing) N = -N;
    vec3 luz = texture(uLuz, vUv).rgb, amb = texture(uAmb, vUv).rgb, led = texture(uLed, vUv).rgb;
    luz *= luz * uTeto.x; amb *= amb * uTeto.y; led *= led * uTeto.z;
    if (uTipo >= 6 && uTipo < 9) { luz = vec3(.7); amb = vec3(.9); led *= 0.; }
    // a tecla de uma peça foi assada sem as vizinhas; no teclado, entre uma e outra entra menos luz
    float vale = mix(1., mix(.3, 1., smoothstep(0., 1.3, vPos.z)), uVale);
    luz *= vale; amb *= vale;
    float faixa = smoothstep(uFaixa.x - .8, uFaixa.x + .8, vPos.x) * (1. - smoothstep(uFaixa.y - .8, uFaixa.y + .8, vPos.x));
    vec3 acesos = (led.r * uL0 + led.g * uL1 + led.b * uL2) * faixa, L = luz * uLamp + amb * uCeu;

    // o chão da peça sozinha é a própria página: só a sombra e a luz da tecla aparecem, e onde nada muda fica transparente
    if (uTipo == 9) {
      vec3 pag = mix(uPag / 12.92, pow((uPag + .055) / 1.055, vec3(2.4)), step(.0405, uPag));
      vec2 q = vPos.xy - uFoco.xy;
      float livre = dot(uLivre[0], vec3(1., q)) + dot(uLivre[1], vec3(q.x * q.x, q.x * q.y, q.y * q.y)); // a luz que haveria aqui sem a peça
      vec3 c = pag * min(L / (livre * uLamp + uCeu), vec3(1.04)) + acesos;
      vec3 s = paraTela(c / max(1., max(c.r, max(c.g, c.b))));
      vec3 k = max((uPag - s) / max(uPag, .001), (s - uPag) / max(1. - uPag, .001));
      float alfa = clamp(max(k.r, max(k.g, k.b)), 0., 1.);
      vec2 beira = max(max(uRecorte.xz - vPos.xy, vPos.xy - uRecorte.yw) + 3., 0.);
      vec2 margem = min(gl_FragCoord.xy - uJanela.xy, uJanela.zw - gl_FragCoord.xy) / (uJanela.w - uJanela.y); // a sombra some antes da borda da janela
      saida = vec4(max(s - uPag * (1. - alfa), 0.), alfa) * (1. - smoothstep(0., 3., length(beira))) * smoothstep(0., .14, min(margem.x, margem.y));
      return;
    }
    L += acesos;
    float ao = clamp(dot(amb, vec3(.33)) * 1.25, 0., 1.);

    // papel do extrato: o texto anda junto com o papel
    if (uTipo == 4) a *= texture(uTela, vec2(vFlu.x, 1. - (uFluxo - vFlu.y))).rgb;
    // água passando na mangueira
    if (uTipo == 5) { float q = fract(vFlu.x * 5. - uTempo * 1.4); a = mix(a, vec3(.03, .22, .62), uFluxo * smoothstep(.0, .25, q) * smoothstep(1., .75, q)); }

    vec3 R = reflect(-V, N); float asp = 1. - brilho, b = mix(.03, 1.1, asp * asp);
    vec3 dLamp = vec3(-.508, .385, .77);
    float sombra = smoothstep(0., .3, dot(luz, vec3(.33)) / max(dot(N, dLamp), .25));
    // a sala no reflexo: teclado claro embaixo, parede escura, teto claro e duas janelas estreitas
    vec3 ambiente = mix(vec3(.6, .62, .64) * (uLamp * .75 + uCeu * .5), uCeu * mix(.35, 1.9, smoothstep(.3, 1., R.z)), smoothstep(-.1 - b * .5, .1 + b * .5, R.z));
    ambiente += uCeu * 4. * (caixa(R, vec3(.53, .62, .57), vec2(.05, .8), b) + .7 * caixa(R, vec3(.05, .81, .58), vec2(.025, .8), b));
    vec3 F0 = mix(vec3(.04), a, metal);
    vec3 F = F0 + (max(vec3(brilho), F0) - F0) * pow(1. - max(dot(N, V), 0.), 5.);
    vec3 reflexo = F * (ambiente * mix(ao, 1., .15 + metal * .35) + acesos * .6 + uLamp * sombra * 30. * caixa(R, dLamp, vec2(.2, .138), b));
    vec3 c = a * L * (1. - metal * .86) + reflexo;

    if (uTipo == 0) c += a * uEmite * faixa;
    if (legenda) { // no escuro as legendas acendem por dentro, como em teclado retroiluminado; o vermelho puro clareia, senão some
      vec3 cor = a / max(a.r, max(a.g, a.b));
      c += mix(cor, vec3(1.), max(.03, .2 - .4 * dot(cor, vec3(.21, .72, .07)))) * uLegenda;
    }
    if (uTipo == 1) { vec3 t = texture(uTela, vFlu).rgb; c = pow(t, vec3(2.2)) * uEmite + vec3(.004, .006, .01) * L + reflexo * .8; }
    if (uTipo == 2) { vec3 e = uEmite * faixa; c = c * mix(1., .12, min(1., dot(e, vec3(1.)))) + e * (.75 + .5 * max(dot(N, V), 0.)); }

    float alfa = 1.;
    if (uTipo >= 6) {
      alfa = uTipo == 6 ? .10 : .62;
      float beira = pow(1. - abs(dot(N, V)), 3.);
      c = a * L * alfa + reflexo + a * uCeu * beira * .35;
      alfa = clamp(alfa + beira * .4, 0., 1.);
      if (uTipo == 8) alfa *= .5 + .5 * sin(vPos.z * 9. + uTempo * 26.);
    }

    // o resto da bancada some de fora para dentro, em volta da peça
    if (uSome) alfa *= 1. - smoothstep(uFoco.z, uFoco.z + 14., length(vPos.xy - uFoco.xy));
    saida = vec4(uTipo >= 6 ? min(paraTela(c), 1.) : paraTela(c), 1.) * alfa;
  }`;

  /* ---------- Matrizes (colunas primeiro, como o WebGL quer) ---------- */
  const RAD = Math.PI / 180;
  const vezes = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) o[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k]; return o; };
  const NADA = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  function local({ move: [x, y, z], gira: [rx, ry, rz], escala: [ex, ey, ez] }) {
    const [a, b, c, d, e, f] = [Math.cos(rx * RAD), Math.sin(rx * RAD), Math.cos(ry * RAD), Math.sin(ry * RAD), Math.cos(rz * RAD), Math.sin(rz * RAD)];
    return new Float32Array([c * e * ex, c * f * ex, -d * ex, 0, (b * d * e - a * f) * ey, (b * d * f + a * e) * ey, b * c * ey, 0, (a * d * e + b * f) * ez, (a * d * f - b * e) * ez, a * c * ez, 0, x, y, z, 1]);
  }
  const olhoDe = v => [v.alvo[0] + v.dist * Math.sin(v.az * RAD) * Math.cos(v.el * RAD), v.alvo[1] - v.dist * Math.cos(v.az * RAD) * Math.cos(v.el * RAD), v.alvo[2] + v.dist * Math.sin(v.el * RAD)];
  /* v: az, el (graus), dist, alvo, abre (tangente da meia altura), dx e dy (desvio da lente, em meias telas) */
  function camera(v, aspecto) {
    const o = olhoDe(v), n = v.dist, z = o.map((q, i) => (q - v.alvo[i]) / n);
    const m = Math.hypot(z[0], z[1]) || 1, x = [-z[1] / m, z[0] / m, 0], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const p = e => -(e[0] * o[0] + e[1] * o[1] + e[2] * o[2]);
    const vista = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, p(x), p(y), p(z), 1]);
    const perto = Math.max(1, n * .25), longe = n * 4 + 120, f = 1 / v.abre;
    const lente = new Float32Array([f / aspecto, 0, 0, 0, 0, f, 0, 0, -(v.dx || 0), -(v.dy || 0), (longe + perto) / (perto - longe), -1, 0, 0, 2 * longe * perto / (perto - longe), 0]);
    return { olho: o, vp: vezes(lente, vista) };
  }

  /* ---------- Estado ---------- */
  const nos = {}, malhas = [], palcos = [], luzes = {}, telas = new Map();
  const clima = { lamp: [1, .95, .87], ceu: [.44, .485, .55], pag: [.93, .94, .945], manta: [.16, .36, .57], reforco: [0, 0, 0], legenda: [0] };
  let gl, prog, u = {}, info, texturas, quadro = 0, pronta = false;
  const tela = document.createElement('canvas');

  const TIPOS = { tela_banco: 1, tela_oled: 1, letreiro: 2, extrato: 4, mangueira: 5, vidro: 6, agua: 7, jato: 8, solo: 9 };
  const tipoDe = n => TIPOS[n] || (/^(led|luz)_/.test(n) ? 2 : 0);
  const no = n => nos[n] || (nos[n] = { nome: n, visivel: true, move: [0, 0, 0], gira: [0, 0, 0], escala: [1, 1, 1], emite: [0, 0, 0], tinge: [1, 1, 1], fluxo: 0 });

  /* ---------- Carga ---------- */
  const pausa = () => new Promise(r => setTimeout(r));

  async function carrega(arquivo) {
    if (!gl) { // o celular pode tomar a placa de vídeo de uma aba em segundo plano: a última imagem fica na tela e a cena é refeita quando ele devolve
      tela.addEventListener('webglcontextlost', e => { e.preventDefault(); pronta = false; });
      tela.addEventListener('webglcontextrestored', () => { malhas.length = 0; telas.forEach(t => { t.gl = null; }); carrega(arquivo).then(() => pede(), () => {}); });
    }
    gl = tela.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' });
    if (!gl || !global.DecompressionStream || !global.createImageBitmap) throw new Error('sem WebGL 2');
    // sem placa de vídeo o navegador desenha no processador, aos trancos: aí é melhor ficar com as imagens
    let placa = gl.getParameter(gl.RENDERER);
    const nome = /^webkit/i.test(placa) && gl.getExtension('WEBGL_debug_renderer_info'); // o Firefox já responde direto
    if (nome) placa = gl.getParameter(nome.UNMASKED_RENDERER_WEBGL);
    if (/swiftshader|llvmpipe|software|basic render/i.test(placa)) throw new Error('sem placa de vídeo');
    await new Promise((ok, erro) => { const s = document.createElement('script'); s.src = arquivo; s.onload = ok; s.onerror = () => erro(new Error('não carregou ' + arquivo)); document.head.append(s); });
    const blob = async (n, tipo) => {
      await pausa();
      const s = atob(global.CENA_DADOS[n]), b = new Uint8Array(s.length);
      for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i);
      return new Blob([b], { type: tipo });
    };
    const imagens = [];
    for (const n of ['luz', 'ambiente', 'leds']) imagens.push(createImageBitmap(await blob(n, 'image/webp'), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    const bin = await new Response((await blob('malhas')).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    global.CENA_DADOS = null;
    await compila();
    texturas = [];
    for await (const im of imagens) { texturas.push(textura(im, true)); im.close(); await pausa(); }

    const tam = new DataView(bin).getUint32(0, true);
    info = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, tam)));
    const bytes = new Uint8Array(bin, 4 + tam);
    let t = performance.now();
    for (const m of info.malhas) {
      malhas.push(monta(m, bytes));
      if (performance.now() - t > 6) { await pausa(); t = performance.now(); }
    }
    pronta = true;
  }

  // As colunas vêm em diferenças de um vértice para o outro, em zigue-zague, com os bytes separados.
  function coluna(bytes, o, n, larg, destino, pos, salto) {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const z = larg === 2 ? bytes[o + i] | bytes[o + n + i] << 8 : bytes[o + i];
      v += (z >>> 1) ^ -(z & 1);
      destino[pos + i * salto] = v;
    }
    return o + n * larg;
  }

  function monta(m, bytes) {
    const n = m.v, salto = m.f ? 20 : 16, dados = new ArrayBuffer(n * salto);
    const i16 = new Int16Array(dados), i8 = new Int8Array(dados), u8 = new Uint8Array(dados), u16 = new Uint16Array(dados);
    let o = m.o;
    for (let c = 0; c < 3; c++) o = coluna(bytes, o, n, 2, i16, c, salto / 2);
    for (let c = 0; c < 2; c++) o = coluna(bytes, o, n, 1, i8, 6 + c, salto);
    for (let c = 0; c < 4; c++) o = coluna(bytes, o, n, 1, u8, 8 + c, salto);
    for (let c = 0; c < 2; c++) o = coluna(bytes, o, n, 2, u16, 6 + c, salto / 2);
    if (m.f) for (let c = 0; c < 2; c++) o = coluna(bytes, o, n, 2, i16, 8 + c, salto / 2);
    const indice = new Uint16Array(m.i);
    for (let i = 0, alto = 0; i < m.i; i++) { const k = bytes[o + i] | bytes[o + m.i + i] << 8; indice[i] = alto - k; if (!k) alto++; }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, dados, gl.STATIC_DRAW);
    const campo = (l, q, tipo, norma, onde) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, q, tipo, norma, salto, onde); };
    campo(0, 3, gl.SHORT, false, 0); campo(1, 2, gl.BYTE, true, 6); campo(2, 4, gl.UNSIGNED_BYTE, true, 8); campo(3, 2, gl.UNSIGNED_SHORT, true, 12);
    if (m.f) campo(4, 2, gl.SHORT, false, 16);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indice, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { zona: m.z, no: m.n ? no(m.n) : null, tipo: tipoDe(m.n), base: m.m ? new Float32Array(m.m) : NADA, passo: m.p, vao, n: m.i };
  }

  async function compila() {
    const junto = gl.getExtension('KHR_parallel_shader_compile');
    prog = gl.createProgram();
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, PIXEL]]) {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, fonte); gl.compileShader(s); gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    // espera compilar sem travar a página
    if (junto) while (!gl.getProgramParameter(prog, junto.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 30));
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(prog).map(s => gl.getShaderInfoLog(s)).join('\n'));
    gl.useProgram(prog);
    for (let i = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(prog, i).name; u[n] = gl.getUniformLocation(prog, n); }
    ['uLuz', 'uAmb', 'uLed', 'uTela'].forEach((n, i) => gl.uniform1i(u[n], i));
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  function textura(fonte, mapa) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !mapa);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fonte);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mapa) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); // ilhas do atlas vazariam nos mipmaps
    else gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }

  /* ---------- Desenho ---------- */
  function desenha(p) {
    const w = p.canvas.width, h = p.canvas.height;
    if (!w || !h) return;
    if (tela.width < w || tela.height < h) { tela.width = Math.max(tela.width, w); tela.height = Math.max(tela.height, h); }
    const { olho, vp } = camera(p.vista, w / h);
    p.vp = vp;
    gl.viewport(0, 0, w, h);
    // a cor da manta por baixo tapa as frestas de um pixel entre os triângulos; sozinha, a peça fica sobre a página
    const so = p.so, solo = p.solo, resta = 1 - Math.max(0, solo - .7) / .3;
    gl.clearColor(...clima.manta.map((c, i) => (c + (clima.pag[i] - c) * Math.min(1, solo * 6)) * resta), resta);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog);
    texturas.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.activeTexture(gl.TEXTURE3);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uOlho, olho);
    gl.uniform3f(u.uTeto, info.teto.luz, info.teto.ambiente, info.teto.leds);
    gl.uniform3fv(u.uLamp, clima.lamp); gl.uniform3fv(u.uCeu, clima.ceu.map((c, i) => c + clima.reforco[i] * p.solo * p.reforco)); gl.uniform3fv(u.uPag, clima.pag);
    gl.uniform1f(u.uTempo, performance.now() / 1000 % 1000); gl.uniform1f(u.uLegenda, clima.legenda[0]);
    if (so) {
      const [x0, x1, y0, y1] = info.solos[so];
      gl.uniform4f(u.uRecorte, x0, x1, y0, y1); gl.uniform3fv(u['uLivre[0]'], info.livre[so]);
      gl.uniform3f(u.uFoco, (x0 + x1) / 2, (y0 + y1) / 2, 60 * (1 - solo) ** 1.6 - 14);
      const k = w / p.canvas.clientWidth, [e, c, l, a] = p.janela || [0, 0, w / k, h / k];
      gl.uniform4f(u.uJanela, e * k, h - (c + a) * k, (e + l) * k, h - c * k);
    }
    const dela = m => !so || m.zona === so && m.no !== nos.fundo;
    // o chão da peça sozinha, a peça, o resto da bancada (que vai sumindo por cima do chão) e por fim o que é transparente
    [m => m.tipo === 9 && solo > 0 && m.zona === so, m => m.tipo < 6 && dela(m), m => m.tipo < 6 && !dela(m) && solo < 1, m => m.tipo >= 6 && m.tipo < 9 && (solo < 1 || dela(m))].forEach((vez, i) => {
      gl[i === 1 || i === 2 && !solo ? 'disable' : 'enable'](gl.BLEND); gl.depthMask(i === 1 || i === 2);
      for (const m of malhas) {
        const n = m.no;
        if (!vez(m) || n && !n.visivel) continue;
        const e = (p.energia[m.zona] ?? 1) * (m.zona === so ? 1 : 1 - solo), l = luzes[m.zona] || SEM_LUZ;
        gl.uniform3fv(u.uL0, l[0].map(q => q * e)); gl.uniform3fv(u.uL1, l[1].map(q => q * e)); gl.uniform3fv(u.uL2, l[2].map(q => q * e));
        gl.uniform2fv(u.uFaixa, p.faixa[m.zona] || TODA);
        gl.uniform1i(u.uSome, solo > 0 && !dela(m));
        gl.uniform1f(u.uVale, n !== nos.fundo && m.zona in info.solos && m.zona !== 'headset' ? 1 - (m.zona === so ? solo : 0) : 0);
        gl.uniform1f(u.uPasso, m.passo);
        gl.uniform1i(u.uTipo, m.tipo);
        gl.uniform3fv(u.uTinge, n ? n.tinge : UM);
        gl.uniform3fv(u.uEmite, n ? n.emite.map(q => q * e) : ZERO);
        if (n) {
          gl.uniform1f(u.uFluxo, n.fluxo);
          const t = telas.get(n.nome);
          if (t) {
            if (!t.gl || t.suja) { if (t.gl) gl.deleteTexture(t.gl); t.gl = textura(t.canvas); t.suja = false; }
            gl.bindTexture(gl.TEXTURE_2D, t.gl);
          }
        }
        gl.uniformMatrix4fv(u.uM, false, n ? vezes(m.base, local(n)) : m.base);
        gl.bindVertexArray(m.vao);
        gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
      }
    });
    gl.disable(gl.BLEND); gl.depthMask(true);
    p.ctx.clearRect(0, 0, w, h);
    p.ctx.drawImage(tela, 0, tela.height - h, w, h, 0, 0, w, h);
  }
  const UM = [1, 1, 1], ZERO = [0, 0, 0], SEM_LUZ = [ZERO, ZERO, ZERO], TODA = [-1e3, 1e3];

  function pede(p) {
    if (p) p.suja = true; else palcos.forEach(q => { q.suja = true; });
    if (!quadro && pronta) quadro = requestAnimationFrame(roda);
  }

  let pixels = 1, antes = 0, lentos = 0;
  function roda(agora) {
    quadro = 0;
    if (!pronta) return;
    let mais = false;
    // celular fraco: depois de 20 quadros abaixo de 35 por segundo, desenha com menos pixels
    lentos = agora - antes > 28 && agora - antes < 300 ? lentos + 1 : Math.max(0, lentos - 1); antes = agora;
    if (lentos > 20 && pixels > .5) { pixels *= .75; lentos = 0; palcos.forEach(p => p.ajusta()); }
    for (const p of palcos) {
      if (!p.visivel || p.parado) continue;
      if (p.antes) p.suja = p.antes(p) || p.suja;
      if (p.suja) { p.suja = false; desenha(p); if (p.depois) p.depois(p); mais = true; }
    }
    if (mais) quadro = requestAnimationFrame(roda);
  }

  /* Registra um canvas. `so` mostra uma peça sozinha, com o fundo da página aparecendo.
     `energia` (por zona, 0 a 1) e `faixa` (por zona, de que x até que x a luz está acesa) valem só para este canvas.
     `janela` (esquerda, topo, largura e altura) é o pedaço do canvas em que cabe a sombra da peça; sem ela, vale o canvas todo.
     `reforco` é quanto da luz extra das peças sozinhas (clima.reforco) este canvas recebe. */
  function palco(canvas, opcoes) {
    const p = { canvas, ctx: canvas.getContext('2d'), so: null, solo: opcoes.so ? 1 : 0, visivel: false, suja: true, energia: {}, faixa: {}, reforco: 1, ...opcoes };
    const mede = () => {
      // no máximo 3 milhões de pixels: a tela cheia em monitor denso continua fluida
      const d = Math.min(global.devicePixelRatio || 1, 2, Math.sqrt(3e6 / (canvas.clientWidth * canvas.clientHeight || 1))) * pixels, w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
      if (w === canvas.width && h === canvas.height) return;
      canvas.width = w; canvas.height = h;
      pede(p);
    };
    p.ajusta = mede;
    new ResizeObserver(mede).observe(canvas);
    new IntersectionObserver(([e]) => { p.visivel = e.isIntersecting; if (p.visivel) pede(p); }, { rootMargin: '80px 0px' }).observe(canvas);
    palcos.push(p);
    return p;
  }

  /* Onde um ponto da cena cai no canvas, de 0 a 1. */
  function projeta(p, [x, y, z]) {
    const m = camera(p.vista, p.canvas.clientWidth / p.canvas.clientHeight).vp;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2, (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2];
  }

  global.Cena = {
    carrega, palco, pede, projeta, no, luzes, clima,
    get info() { return info; }, get pronta() { return pronta; },
    /* Liga um canvas comum a uma tela 3D; chamar de novo avisa que o desenho mudou. */
    tela(nome, canvas) { const t = telas.get(nome); if (t && t.canvas === canvas) t.suja = true; else telas.set(nome, { canvas, suja: true }); pede(); },
    /* Onde está um nó que tem lugar próprio (teclas, folhas). */
    lugar(nome) { const m = malhas.find(q => q.no && q.no.nome === nome); return m && [m.base[12], m.base[13], m.base[14]]; }
  };
})(window);
