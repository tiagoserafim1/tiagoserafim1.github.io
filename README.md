# Portfólio de Tiago Serafim de Souza

Site pessoal com minhas experiências em programação, suporte e vendas. A abertura é um teclado gigante em 3D, e cada tecla leva a uma parte da minha trajetória.

**Ver o site: https://tiagoserafim1.github.io/**

![Teclado gigante em 3D com o nome Tiago nas teclas](img/previa.jpg)

| Abertura | Projeto | Certificações | Contato |
| --- | --- | --- | --- |
| ![Abertura do site no celular](capturas/inicio.jpg) | ![Simulação da irrigação automática](capturas/irrigacao.jpg) | ![Teclas com as logos da Cisco, FIAP e Fundação Bradesco](capturas/certificacoes.jpg) | ![Lista de contatos](capturas/contato.jpg) |

## O que tem no site

- **Projetos**, cada um com uma simulação que funciona na própria página:
  - **Sistema bancário em Java:** um caixa eletrônico com as mesmas regras e mensagens do programa original, que está em [banco-java](https://github.com/tiagoserafim1/banco-java). Dá para transferir, ver o extrato e errar a senha até bloquear a conta.
  - **Irrigação automática com ESP32** (TCC em grupo): quando a terra seca, a bomba liga e a planta reage.
  - **Monitor de temperatura e umidade com ESP32 e DHT22:** a tela e os LEDs respondem aos controles.
- **Habilidades**, ligadas aos lugares em que usei cada uma.
- **Trajetória:** formação na FIEB, certificações e experiência com vendas.
- **Contato:** um clique no e-mail já copia o endereço. Também há LinkedIn, GitHub e currículo em PDF.

Os limites usados na irrigação e no monitor são exemplos, e não medidas dos projetos reais.

## Como funciona

O site é feito com HTML, CSS e JavaScript, sem framework e sem etapa de compilação.

1. **O texto vem primeiro.** Todo o conteúdo está no HTML. A página abre com uma imagem do teclado e pode ser lida mesmo sem JavaScript.
2. **O 3D entra por cima.** Depois que a página carrega, `cena.js` desenha a cena com WebGL 2. As luzes e sombras já vêm calculadas do Blender, o que deixa o desenho leve.
3. **A rolagem move a câmera.** `teclado.js` usa GSAP e ScrollTrigger para aproximar a câmera, acender cada peça e energizar a linha laranja. A rolagem continua sendo a normal do navegador.
4. **As simulações respondem ao toque.** `banco.js` guarda as regras do banco, e `demos.js` liga os controles às peças em 3D.

Se o aparelho não tem WebGL 2 ou está economizando dados, ficam as imagens, e as simulações continuam funcionando. O site também tem tema claro e escuro, pode ser usado só pelo teclado e respeita a opção de reduzir movimento.

## Pastas

```
index.html   todo o conteúdo do site
css/         aparência
js/          motor 3D, câmera, simulações e contato
3d/          a cena do teclado, já compactada
img/         imagens para quando não há 3D
fontes/      fontes e a licença delas
modelo/      scripts que criam o teclado no Blender
testes/      conferências automáticas
capturas/    imagens deste README
```

## Rodar no computador

Com o Python instalado, na pasta do projeto:

```
python -m http.server 8123
```

Depois abra http://localhost:8123/ no navegador.

## Testes

O primeiro só precisa do Node. Os outros dois precisam do [Playwright](https://playwright.dev/) e do site rodando no endereço acima.

```
node testes/banco.test.cjs
node testes/contato.mjs http://localhost:8123/
node testes/abertura.mjs http://localhost:8123/
```

- `banco.test.cjs` compara a simulação com a saída do programa em Java, linha por linha.
- `contato.mjs` confere se o e-mail é copiado e se o currículo abre.
- `abertura.mjs` confere se o texto da abertura não fica em cima do teclado.

## Mudar alguma coisa

- **Textos, links e projetos:** `index.html`.
- **Currículo:** troque `curriculo-tiago-serafim-de-souza.pdf` por outro com o mesmo nome.
- **Cores e fontes:** começo de `css/site.css`.
- **Teclado em 3D:** só é preciso para mudar as peças. Os scripts de `modelo` usam Python com `bpy` (Blender), `numpy`, `pillow`, `fonttools` e `skia-pathops`:

```
cd modelo
python assar.py pasta-de-trabalho
python empacota.py pasta-de-trabalho ../3d
node imagens.mjs http://localhost:8123/ ../img
```

## Publicação

No GitHub, em **Settings > Pages**, a origem é **Deploy from a branch**, com a branch `main` e a pasta `/ (root)`. Cada envio para a `main` atualiza o site.

## Créditos

- [GSAP](https://gsap.com/) e ScrollTrigger, sob a [licença padrão da GSAP](https://gsap.com/standard-license).
- Fontes Atkinson Hyperlegible Next, JetBrains Mono e uma versão modificada da Routed Gothic, sob a SIL Open Font License. O texto está em `fontes/OFL.txt`.
- As logos da Cisco, da FIAP e da Fundação Bradesco pertencem às instituições e aparecem só para identificar as certificações.
